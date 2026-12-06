const express = require('express');
const router = express.Router();
const { 
  register, 
  login, 
  googleLogin,
  googleLoginMock,
  getMe, 
  updateProfile, 
  setupSecurity, 
  verifyPin, 
  verifyPassword,
  verifyEmailOtp,
  verifyBiometric,
  forgotPassword,
  verifyResetCode,
  resetPassword,
  emergencyLock,
  getLoginActivities,
  removeLoginActivity,
  blockLoginActivity,
  getIntegrationsConfig,
  updateIntegrationsConfig,
  testSmsConfig,
} = require('../controllers/authController');
const { protect, requirePrimaryOwner } = require('../middleware/authMiddleware');

router.post('/register', register);
router.post('/login', login);
router.post('/google', googleLogin);
router.post('/google-mock', googleLoginMock);
router.post('/forgot-password', forgotPassword);
router.post('/verify-reset-code', verifyResetCode);
router.post('/reset-password', resetPassword);
router.post('/reset-password/:token', resetPassword);
router.get('/me', protect, getMe);
router.put('/me', protect, updateProfile);
router.post('/setup-security', protect, requirePrimaryOwner, setupSecurity);
router.post('/verify-pin', protect, verifyPin);
router.post('/verify-password', protect, verifyPassword);
router.post('/verify-email-otp', protect, verifyEmailOtp);
router.post('/verify-biometric', protect, verifyBiometric);
router.post('/emergency-lock', protect, requirePrimaryOwner, emergencyLock);
router.get('/login-activities', protect, requirePrimaryOwner, getLoginActivities);
router.delete('/login-activities/:id', protect, requirePrimaryOwner, removeLoginActivity);
router.post('/login-activities/:id/block', protect, requirePrimaryOwner, blockLoginActivity);
router.get('/integrations-config', protect, requirePrimaryOwner, getIntegrationsConfig);
router.put('/integrations-config', protect, requirePrimaryOwner, updateIntegrationsConfig);
router.post('/sms-test', protect, requirePrimaryOwner, testSmsConfig);

module.exports = router;
