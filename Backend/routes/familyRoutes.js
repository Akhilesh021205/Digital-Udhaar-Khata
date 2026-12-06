const express = require('express');
const router = express.Router();
const {
  getFamilyMembers,
  inviteFamilyMember,
  resendFamilyInvite,
  acceptFamilyInvite,
  approveFamilyMember,
  rejectFamilyMember,
  updateFamilyMember,
  removeFamilyMember,
} = require('../controllers/familyController');
const { protect, requirePrimaryOwner } = require('../middleware/authMiddleware');

// Public route for invited family/staff member to verify & accept invitation via email code
router.post('/accept-invite', acceptFamilyInvite);

router.use(protect);
router.use(requirePrimaryOwner);

router.get('/', getFamilyMembers);
router.post('/invite', inviteFamilyMember);
router.post('/resend-invite/:memberId', resendFamilyInvite);
router.post('/approve/:memberId', approveFamilyMember);
router.post('/reject/:memberId', rejectFamilyMember);
router.put('/:memberId', updateFamilyMember);
router.delete('/:memberId', removeFamilyMember);

module.exports = router;
