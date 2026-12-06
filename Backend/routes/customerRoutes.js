const express = require('express');
const router = express.Router();
const {
  getCustomers,
  getCustomer,
  createCustomer,
  updateCustomer,
  verifyAddress,
  checkGpsDistance,
  deleteCustomer,
  getTrash,
  restoreCustomer,
  redeemLoyaltyPoints,
} = require('../controllers/customerController');
const { protect, requirePermission, requirePrimaryOwner } = require('../middleware/authMiddleware');
const verifyBlockchain = require('../middleware/verifyBlockchain');

router.use(protect);
router.use(verifyBlockchain);

router.route('/trash').get(requirePrimaryOwner, getTrash);
router.route('/').get(requirePermission('canViewCustomers'), getCustomers).post(requirePermission('canAddTransaction'), createCustomer);
router.route('/:id').get(requirePermission('canViewCustomers'), getCustomer).put(requirePermission('canEditLedger'), updateCustomer).delete(requirePermission('canDeleteTransaction'), deleteCustomer);
router.route('/:id/verify-address').put(requirePermission('canEditLedger'), verifyAddress);
router.route('/:id/check-gps').post(requirePermission('canViewCustomers'), checkGpsDistance);
router.route('/:id/restore').post(requirePrimaryOwner, restoreCustomer);
router.route('/:id/redeem-points').post(requirePermission('canAddTransaction'), redeemLoyaltyPoints);

module.exports = router;
