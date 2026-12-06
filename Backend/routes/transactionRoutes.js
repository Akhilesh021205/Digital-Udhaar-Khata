const express = require('express');
const router = express.Router();
const {
  getTransactions,
  createTransaction,
  settleTransaction,
  approveTransaction,
  declineTransaction,
  deleteTransaction,
  updateTransaction,
  getStats,
} = require('../controllers/transactionController');
const { protect, requirePermission, requireAnyPermission } = require('../middleware/authMiddleware');
const verifyBlockchain = require('../middleware/verifyBlockchain');

router.use(protect);
router.use(verifyBlockchain);

router.get('/stats', requireAnyPermission('canViewCustomers', 'canViewAnalytics'), getStats);
router.route('/').get(requirePermission('canViewCustomers'), getTransactions).post(requirePermission('canAddTransaction'), createTransaction);
router.put('/:id/settle', requirePermission('canEditLedger'), settleTransaction);
router.put('/:id/approve', requirePermission('canEditLedger'), approveTransaction);
router.put('/:id/decline', requirePermission('canEditLedger'), declineTransaction);
router.route('/:id').delete(requirePermission('canDeleteTransaction'), deleteTransaction).put(requirePermission('canEditLedger'), updateTransaction);

module.exports = router;
