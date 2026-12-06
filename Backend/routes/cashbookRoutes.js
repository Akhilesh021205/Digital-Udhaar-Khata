const express = require('express');
const router = express.Router();
const {
  getCashbookEntries,
  createCashbookEntry,
  deleteCashbookEntry,
  downloadCashbookReport,
  exportCashbookExcel,
} = require('../controllers/cashbookController');
const { protect, requirePermission } = require('../middleware/authMiddleware');

// Authenticate all routes
router.use(protect);

router.get('/report', requirePermission('canViewCustomers'), downloadCashbookReport);
router.get('/export', requirePermission('canViewCustomers'), exportCashbookExcel);
router.route('/').get(requirePermission('canViewCustomers'), getCashbookEntries).post(requirePermission('canAddTransaction'), createCashbookEntry);
router.route('/:id').delete(requirePermission('canDeleteTransaction'), deleteCashbookEntry);

module.exports = router;
