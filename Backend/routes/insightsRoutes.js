const express = require('express');
const router = express.Router();
const { getFinancialHealthAndAdvisor } = require('../controllers/insightsController');
const { protect, requirePermission } = require('../middleware/authMiddleware');

router.use(protect);
router.get('/financial-health', requirePermission('canViewAnalytics'), getFinancialHealthAndAdvisor);

module.exports = router;

