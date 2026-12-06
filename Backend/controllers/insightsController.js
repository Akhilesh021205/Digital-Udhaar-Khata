const Transaction = require('../models/Transaction');
const Customer = require('../models/Customer');
const Dispute = require('../models/Dispute');

// @desc    Get Shopkeeper Financial Health Score & AI Business Advisor insights
// @route   GET /api/insights/financial-health
const getFinancialHealthAndAdvisor = async (req, res, next) => {
  try {
    const ownerId = req.shopOwnerId || req.user._id;
    const now = new Date();
    const thisMonthStart = new Date(now.getFullYear(), now.getMonth(), 1);
    const lastMonthStart = new Date(now.getFullYear(), now.getMonth() - 1, 1);

    const [customers, monthTxns, openDisputesCount, flaggedCount] = await Promise.all([
      Customer.find({ owner: ownerId, isDeleted: { $ne: true } })
        .select('name balance riskLevel duePrediction paymentDueDate lastPaymentDate loyaltyPoints loyaltyTier')
        .lean(),
      Transaction.find({
        owner: ownerId,
        date: { $gte: lastMonthStart },
        paymentStatus: { $nin: ['Cancelled', 'CANCELLED', 'FAILED'] },
      })
        .select('type amount date')
        .lean(),
      Dispute.countDocuments({ owner: ownerId, status: { $in: ['open', 'under_review'] } }),
      Transaction.countDocuments({
        owner: ownerId,
        verificationStatus: { $in: ['flagged_suspicious', 'duplicate_claim', 'pending_review'] },
      }),
    ]);

    let monthlyCredit = 0;
    let monthlyCollected = 0;
    let prevMonthCredit = 0;
    let prevMonthCollected = 0;

    for (const tx of monthTxns) {
      const txDate = new Date(tx.date);
      if (txDate >= thisMonthStart) {
        if (tx.type === 'credit') monthlyCredit += tx.amount;
        else if (tx.type === 'debit') monthlyCollected += tx.amount;
      } else {
        if (tx.type === 'credit') prevMonthCredit += tx.amount;
        else if (tx.type === 'debit') prevMonthCollected += tx.amount;
      }
    }

    let totalPending = 0;
    let overdueAmount = 0;
    let overdueCount = 0;
    let riskyCount = 0;
    let topDebtor = null;
    const overdueCustomers = [];

    for (const c of customers) {
      const bal = Number(c.balance) || 0;
      if (bal > 0) {
        totalPending += bal;
        if (!topDebtor || bal > topDebtor.balance) {
          topDebtor = { _id: c._id, name: c.name, balance: bal };
        }
        const isOverdue = c.paymentDueDate && new Date(c.paymentDueDate) < now;
        if (isOverdue || c.riskLevel === 'high' || c.duePrediction === 'risky') {
          overdueAmount += bal;
          overdueCount += 1;
          overdueCustomers.push({ _id: c._id, name: c.name, balance: bal });
        }
        if (c.riskLevel === 'high') riskyCount += 1;
      }
    }

    // Collection Ratio (Monthly Collected / Monthly Credit)
    const collectionRatio = monthlyCredit > 0
      ? Math.min(100, Math.round((monthlyCollected / monthlyCredit) * 100))
      : (monthlyCollected > 0 ? 100 : 75);

    // Overdue Ratio (Overdue / Total Pending)
    const overdueShare = totalPending > 0 ? overdueAmount / totalPending : 0;

    // Health Score (0 - 100)
    let rawScore = 82;
    rawScore += Math.min(18, Math.round((collectionRatio - 60) * 0.35));
    rawScore -= Math.round(overdueShare * 40);
    rawScore -= Math.min(15, riskyCount * 3);
    rawScore -= Math.min(10, flaggedCount * 4);
    const healthScore = Math.max(25, Math.min(100, rawScore));

    const healthGrade =
      healthScore >= 85 ? 'Excellent' :
      healthScore >= 70 ? 'Healthy' :
      healthScore >= 50 ? 'Needs Attention' : 'Critical';

    // Collection month-over-month change %
    let collectionChangePct = null;
    if (prevMonthCollected > 0) {
      collectionChangePct = Math.round(((monthlyCollected - prevMonthCollected) / prevMonthCollected) * 100);
    }

    // AI Business Advisor Actionable Suggestions
    const advisorSuggestions = [];

    if (overdueCount > 0) {
      const topOverdue = overdueCustomers.sort((a, b) => b.balance - a.balance).slice(0, 2);
      advisorSuggestions.push({
        id: 'overdue-followup',
        severity: 'high',
        title: `Follow up on ${overdueCount} overdue account${overdueCount > 1 ? 's' : ''}`,
        detail: `₹${overdueAmount.toLocaleString('en-IN')} is overdue (including ${topOverdue.map(c => `${c.name}: ₹${c.balance.toLocaleString('en-IN')}`).join(', ')}). Send WhatsApp reminders today.`,
        actionLabel: 'View Customers',
        actionRoute: '/customers',
      });
    }

    if (topDebtor && totalPending > 0 && topDebtor.balance / totalPending >= 0.35 && customers.length > 2) {
      const pct = Math.round((topDebtor.balance / totalPending) * 100);
      advisorSuggestions.push({
        id: 'credit-concentration',
        severity: 'medium',
        title: `Reduce excessive credit concentration (${pct}% with ${topDebtor.name})`,
        detail: `${topDebtor.name} holds ₹${topDebtor.balance.toLocaleString('en-IN')} (${pct}% of your total receivable). Consider setting a credit limit or collecting a partial payment.`,
        actionLabel: 'Open Ledger',
        actionRoute: `/customers/${topDebtor._id}`,
      });
    }

    if (collectionChangePct !== null) {
      advisorSuggestions.push({
        id: 'monthly-collection-trend',
        severity: collectionChangePct < -10 ? 'medium' : 'positive',
        title: collectionChangePct >= 0
          ? `Monthly collections up +${collectionChangePct}% vs last month`
          : `Monthly collections dropped ${collectionChangePct}% vs last month`,
        detail: collectionChangePct >= 0
          ? `Collected ₹${monthlyCollected.toLocaleString('en-IN')} this month compared to ₹${prevMonthCollected.toLocaleString('en-IN')} last month.`
          : `You collected ₹${monthlyCollected.toLocaleString('en-IN')} vs ₹${prevMonthCollected.toLocaleString('en-IN')} last month. Reward timely payers with loyalty points to boost speed.`,
        actionLabel: 'Send Reminders',
        actionRoute: '/reminders',
      });
    } else if (monthlyCredit > monthlyCollected * 1.4 && monthlyCredit > 0) {
      advisorSuggestions.push({
        id: 'credit-outpacing',
        severity: 'medium',
        title: 'New credit is outpacing collections this month',
        detail: `Issued ₹${monthlyCredit.toLocaleString('en-IN')} on udhaar while collecting ₹${monthlyCollected.toLocaleString('en-IN')}. Tighten due dates on new bills.`,
        actionLabel: 'Review Ledger',
        actionRoute: '/customers',
      });
    }

    if (openDisputesCount > 0 || flaggedCount > 0) {
      advisorSuggestions.push({
        id: 'disputes-flags',
        severity: 'high',
        title: `${openDisputesCount} open dispute(s) & ${flaggedCount} flagged payment(s)`,
        detail: 'Review customer payment disputes and suspicious/duplicate UTR claims to keep your khata 100% accurate.',
        actionLabel: 'Review Now',
        actionRoute: '/disputes',
      });
    }

    if (advisorSuggestions.length === 0) {
      advisorSuggestions.push({
        id: 'healthy-khata',
        severity: 'positive',
        title: 'Your shop khata is in great shape!',
        detail: 'Collections are steady, overdue accounts are minimal, and no suspicious payment claims are pending.',
        actionLabel: 'View Cashbook',
        actionRoute: '/cashbook',
      });
    }

    res.status(200).json({
      success: true,
      data: {
        healthScore,
        healthGrade,
        monthlyCredit,
        monthlyCollected,
        prevMonthCredit,
        prevMonthCollected,
        collectionRate: collectionRatio,
        collectionChangePct,
        totalPending,
        overdueAmount,
        overdueCount,
        openDisputesCount,
        flaggedCount,
        advisorSuggestions,
      },
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  getFinancialHealthAndAdvisor,
};

