/**
 * Customer Loyalty Rewards Service
 * Awards loyalty points for repayments (with bonus for timely repayments)
 * and computes tier upgrades (Bronze -> Silver -> Gold -> Platinum).
 */

const computeLoyaltyTier = (totalEarned = 0) => {
  if (totalEarned >= 1500) return 'Platinum';
  if (totalEarned >= 500) return 'Gold';
  if (totalEarned >= 100) return 'Silver';
  return 'Bronze';
};

/**
 * Calculate and apply loyalty points on a customer document after a repayment.
 * Note: mutates customer fields; caller saves or we save if requested.
 */
const applyLoyaltyRewardForPayment = (customer, amountPaid, { save = false } = {}) => {
  const amt = Number(amountPaid) || 0;
  if (!customer || amt <= 0) return { pointsEarned: 0, isTimely: false };

  // Base rate: 1 point per ₹100 paid (minimum 1 point for any payment >= ₹50)
  const basePoints = amt >= 50 ? Math.max(1, Math.floor(amt / 100)) : 0;
  if (basePoints <= 0) return { pointsEarned: 0, isTimely: false };

  // Check if payment is timely (on or before due date, or no overdue due date)
  const now = new Date();
  let isTimely = false;
  if (customer.paymentDueDate) {
    isTimely = now <= new Date(customer.paymentDueDate);
  } else {
    isTimely = true; // Paying without overdue due date counts as timely
  }

  const bonusMultiplier = isTimely ? 2 : 1;
  const pointsEarned = basePoints * bonusMultiplier;

  customer.loyaltyPoints = (customer.loyaltyPoints || 0) + pointsEarned;
  customer.totalPointsEarned = (customer.totalPointsEarned || 0) + pointsEarned;
  if (isTimely) {
    customer.onTimePaymentsCount = (customer.onTimePaymentsCount || 0) + 1;
  }
  customer.loyaltyTier = computeLoyaltyTier(customer.totalPointsEarned);

  if (save) {
    return customer.save().then(() => ({ pointsEarned, isTimely, loyaltyTier: customer.loyaltyTier }));
  }

  return { pointsEarned, isTimely, loyaltyTier: customer.loyaltyTier };
};

module.exports = {
  computeLoyaltyTier,
  applyLoyaltyRewardForPayment,
};

