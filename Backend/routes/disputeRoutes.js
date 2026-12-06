const express = require('express');
const router = express.Router();
const {
  createPublicDispute,
  getPublicCustomerDisputes,
  getShopDisputesAndFlags,
  resolveDispute,
  reviewFlaggedPayment,
} = require('../controllers/disputeController');
const { protect, requirePermission } = require('../middleware/authMiddleware');

// Public customer checkout dispute routes
router.post('/public/:tokenOrCustomerId', createPublicDispute);
router.get('/public/:tokenOrCustomerId', getPublicCustomerDisputes);

// Protected shopkeeper dispute & payment verification review routes
router.use(protect);
router.get('/', requirePermission('canViewCustomers'), getShopDisputesAndFlags);
router.put('/:id/resolve', requirePermission('canEditLedger'), resolveDispute);
router.put('/verification/:transactionId', requirePermission('canEditLedger'), reviewFlaggedPayment);

module.exports = router;

