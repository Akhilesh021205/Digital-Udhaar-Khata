const mongoose = require('mongoose');
const Dispute = require('../models/Dispute');
const Customer = require('../models/Customer');
const Transaction = require('../models/Transaction');
const CustomerHistory = require('../models/CustomerHistory');
const PaymentToken = require('../models/PaymentToken');
const socketService = require('../services/socketService');
const cache = require('../utils/cache');

const resolveCustomerIdFromToken = async (tokenOrId) => {
  if (!tokenOrId) return null;
  if (mongoose.Types.ObjectId.isValid(tokenOrId)) {
    const cust = await Customer.findById(tokenOrId);
    if (cust) return cust._id;
  }
  const tokenDoc = await PaymentToken.findOne({ token: tokenOrId });
  return tokenDoc ? tokenDoc.customerId : null;
};

// @desc    Public: Customer raises a dispute from payment checkout page
// @route   POST /api/disputes/public/:tokenOrCustomerId
const createPublicDispute = async (req, res, next) => {
  try {
    const customerId = await resolveCustomerIdFromToken(req.params.tokenOrCustomerId);
    if (!customerId) {
      return res.status(404).json({ success: false, message: 'Customer ledger not found.' });
    }

    const customer = await Customer.findById(customerId);
    if (!customer) {
      return res.status(404).json({ success: false, message: 'Customer not found.' });
    }

    const { transactionId, amount, reason, description, evidenceUrl } = req.body;
    if (!description || !description.trim()) {
      return res.status(400).json({ success: false, message: 'Please describe the issue with this entry.' });
    }

    const dispute = await Dispute.create({
      owner: customer.owner,
      customer: customer._id,
      transaction: transactionId && mongoose.Types.ObjectId.isValid(transactionId) ? transactionId : null,
      customerName: customer.name,
      amount: amount ? parseFloat(amount) : customer.balance,
      reason: reason || 'incorrect_amount',
      description: description.trim(),
      evidenceUrl: evidenceUrl || '',
      status: 'open',
    });

    socketService.emitRefresh('disputes');

    res.status(201).json({
      success: true,
      message: 'Dispute submitted. The shopkeeper will review your transaction history and evidence.',
      data: dispute,
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Public: Get disputes submitted by this customer
// @route   GET /api/disputes/public/:tokenOrCustomerId
const getPublicCustomerDisputes = async (req, res, next) => {
  try {
    const customerId = await resolveCustomerIdFromToken(req.params.tokenOrCustomerId);
    if (!customerId) {
      return res.status(404).json({ success: false, message: 'Customer ledger not found.' });
    }

    const disputes = await Dispute.find({ customer: customerId })
      .sort({ createdAt: -1 })
      .limit(10)
      .lean();

    res.status(200).json({
      success: true,
      data: disputes,
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Shopkeeper: Get all disputes + flagged suspicious payment verifications
// @route   GET /api/disputes
const getShopDisputesAndFlags = async (req, res, next) => {
  try {
    const ownerId = req.shopOwnerId || req.user._id;

    const [disputes, flaggedPayments] = await Promise.all([
      Dispute.find({ owner: ownerId })
        .populate('customer', 'name phone balance')
        .populate('transaction', 'amount type description date paymentStatus')
        .sort({ createdAt: -1 })
        .lean(),
      Transaction.find({
        owner: ownerId,
        verificationStatus: { $in: ['flagged_suspicious', 'duplicate_claim', 'pending_review'] },
      })
        .populate('customer', 'name phone balance')
        .sort({ createdAt: -1 })
        .lean(),
    ]);

    const decryptCustomerField = Customer.decryptCustomerField;
    disputes.forEach(d => {
      if (d.customer && d.customer.phone) {
        d.customer.phone = decryptCustomerField(d.customer.phone);
      }
    });
    flaggedPayments.forEach(tx => {
      if (tx.customer && tx.customer.phone) {
        tx.customer.phone = decryptCustomerField(tx.customer.phone);
      }
    });

    res.status(200).json({
      success: true,
      data: {
        disputes,
        flaggedPayments,
      },
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Shopkeeper: Resolve or reject a customer dispute (with optional balance adjustment)
// @route   PUT /api/disputes/:id/resolve
const resolveDispute = async (req, res, next) => {
  try {
    const ownerId = req.shopOwnerId || req.user._id;
    const { status, resolutionNote, adjustmentAmount } = req.body;

    if (!['under_review', 'resolved_adjusted', 'resolved_rejected'].includes(status)) {
      return res.status(400).json({ success: false, message: 'Invalid dispute status.' });
    }

    const dispute = await Dispute.findOne({ _id: req.params.id, owner: ownerId });
    if (!dispute) {
      return res.status(404).json({ success: false, message: 'Dispute not found.' });
    }

    const adj = parseFloat(adjustmentAmount) || 0;
    if (status === 'resolved_adjusted' && adj > 0) {
      const customer = await Customer.findOne({ _id: dispute.customer, owner: ownerId });
      if (customer) {
        const adjustmentTx = await Transaction.create({
          customer: customer._id,
          owner: ownerId,
          type: 'debit',
          amount: adj,
          description: `Dispute Adjustment: ${resolutionNote || dispute.reason}`,
          paymentStatus: 'SETTLED',
          paymentMode: 'none',
          date: new Date(),
        });

        customer.balance = Math.max(0, customer.balance - adj);
        customer.totalTransactions = (customer.totalTransactions || 0) + 1;
        await customer.save();

        await CustomerHistory.create({
          owner: ownerId,
          customerId: customer._id,
          customerName: customer.name,
          customerPhone: customer.phone,
          transactionId: adjustmentTx._id,
          type: 'debit',
          amount: adj,
          description: `Dispute Adjustment: ${resolutionNote || dispute.reason}`,
          date: new Date(),
          action: 'CREATE',
        });

        cache.invalidatePrefix(`stats_${ownerId}`);
        cache.invalidatePrefix(`txns_${ownerId}`);
        cache.invalidatePrefix(`customers_${ownerId}`);
      }
      dispute.adjustmentAmount = adj;
    }

    dispute.status = status;
    dispute.resolutionNote = (resolutionNote || '').trim();
    if (status.startsWith('resolved_')) {
      dispute.resolvedAt = new Date();
      dispute.resolvedBy = req.user._id;
    }
    await dispute.save();

    socketService.emitRefresh('disputes');
    socketService.emitRefresh('transactions');
    socketService.emitRefresh('customers');

    res.status(200).json({
      success: true,
      message: 'Dispute updated successfully.',
      data: dispute,
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Shopkeeper: Review a flagged payment transaction (approve as verified or reject & reverse balance)
// @route   PUT /api/disputes/verification/:transactionId
const reviewFlaggedPayment = async (req, res, next) => {
  try {
    const ownerId = req.shopOwnerId || req.user._id;
    const { action } = req.body; // 'approve' | 'reject'

    const tx = await Transaction.findOne({ _id: req.params.transactionId, owner: ownerId });
    if (!tx) {
      return res.status(404).json({ success: false, message: 'Transaction not found.' });
    }

    if (action === 'approve') {
      tx.verificationStatus = 'verified';
      tx.verificationFlags = [...(tx.verificationFlags || []), 'Verified by Shopkeeper'];
      await tx.save();
    } else if (action === 'reject') {
      if (tx.paymentStatus !== 'FAILED' && tx.type === 'debit') {
        const customer = await Customer.findOne({ _id: tx.customer, owner: ownerId });
        if (customer) {
          customer.balance += tx.amount;
          await customer.save();
        }
      }
      tx.paymentStatus = 'FAILED';
      tx.verificationStatus = 'duplicate_claim';
      tx.verificationFlags = [...(tx.verificationFlags || []), 'Rejected by Shopkeeper'];
      await tx.save();
    } else {
      return res.status(400).json({ success: false, message: 'Action must be approve or reject.' });
    }

    cache.invalidatePrefix(`stats_${ownerId}`);
    cache.invalidatePrefix(`txns_${ownerId}`);
    cache.invalidatePrefix(`customers_${ownerId}`);
    socketService.emitRefresh('transactions');
    socketService.emitRefresh('customers');

    res.status(200).json({
      success: true,
      message: action === 'approve' ? 'Payment marked as verified.' : 'Suspicious payment rejected and balance restored.',
      data: tx,
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  createPublicDispute,
  getPublicCustomerDisputes,
  getShopDisputesAndFlags,
  resolveDispute,
  reviewFlaggedPayment,
};

