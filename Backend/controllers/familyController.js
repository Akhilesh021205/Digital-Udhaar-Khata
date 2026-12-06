const crypto = require('crypto');
const User = require('../models/User');
const { sendEmail } = require('../services/mailService');
const { getFrontendUrl } = require('../utils/urlHelper');
const socketService = require('../services/socketService');

const generateInviteCode = () => {
  const letters = 'ABDEFGHMNQRT';
  const digits = '23456789';
  const all = letters + digits;
  const chars = [
    letters[crypto.randomInt(0, letters.length)],
    digits[crypto.randomInt(0, digits.length)],
    letters[crypto.randomInt(0, letters.length)],
    digits[crypto.randomInt(0, digits.length)],
    all[crypto.randomInt(0, all.length)],
    all[crypto.randomInt(0, all.length)],
  ];
  for (let i = chars.length - 1; i > 0; i--) {
    const j = crypto.randomInt(0, i + 1);
    [chars[i], chars[j]] = [chars[j], chars[i]];
  }
  return chars.join('');
};

// Email contains ONLY the signed email-verification link (never the owner's secret acceptance code or password)
const sendInviteVerificationEmail = async ({ member, ownerName, storeName, emailToken }) => {
  const acceptUrl = `${getFrontendUrl()}/accept-family-invite?token=${encodeURIComponent(emailToken)}&email=${encodeURIComponent(member.email)}`;

  const htmlMessage = `
    <!DOCTYPE html>
    <html>
    <head>
      <meta charset="UTF-8" />
      <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    </head>
    <body style="margin: 0; padding: 24px 16px; background-color: #ffffff; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; color: #374151;">
      <div style="max-width: 450px; margin: 0 auto; background-color: #ffffff; border: 1px solid #e5e7eb; border-radius: 12px; padding: 32px 24px; text-align: center;">
        <p style="margin: 0 0 16px 0; font-size: 14px; font-weight: 700; color: #ea580c; letter-spacing: 0.02em;">
          Digital Udhaar
        </p>
        <h1 style="margin: 0 0 16px 0; font-size: 22px; font-weight: 700; color: #1f2937;">
          Verify Your Family Khata Invite
        </h1>
        <p style="margin: 0 0 8px 0; font-size: 15px; font-weight: 600; color: #1f2937;">
          Hello, ${member.name}!
        </p>
        <p style="margin: 0 0 22px 0; font-size: 14px; line-height: 1.5; color: #4b5563;">
          <strong>${ownerName}</strong> invited you as <strong>${member.familyRoleLabel || 'Family Member'}</strong> for <strong>${storeName}</strong>.
        </p>
        <p style="margin: 0 0 22px 0; font-size: 13px; line-height: 1.5; color: #4b5563;">
          Click the button below to verify your email, enter the unique acceptance code given to you by <strong>${ownerName}</strong>, and create your own password and Security PIN.
        </p>
        <p style="margin: 0 0 22px 0;">
          <a href="${acceptUrl}" style="display: inline-block; background-color: #ea580c; color: #ffffff; text-decoration: none; font-size: 14px; font-weight: 700; padding: 12px 24px; border-radius: 8px;">
            Verify Email &amp; Set Password
          </a>
        </p>
        <p style="margin: 0 0 6px 0; font-size: 13px; color: #4b5563;">
          This invitation link expires in 24 hours.
        </p>
        <p style="margin: 0 0 24px 0; font-size: 13px; font-weight: 600; color: #374151;">
          Ask ${ownerName} directly for your 6-character acceptance code.
        </p>
        <hr style="border: 0; border-top: 1px solid #f3f4f6; margin: 0 0 16px 0;" />
        <p style="margin: 0 0 8px 0; font-size: 12px; color: #6b7280;">
          Didn't expect this invitation? Ignore this email.
        </p>
        <p style="margin: 0; font-size: 12px; color: #9ca3af;">
          &copy; 2026 Digital Udhaar.
        </p>
      </div>
    </body>
    </html>
  `;

  const textMessage = `Digital Udhaar
Verify Your Family Khata Invite

Hello, ${member.name}!

${ownerName} invited you as ${member.familyRoleLabel || 'Family Member'} for ${storeName}.
Open the link below to verify your email, enter the 6-character acceptance code given to you by ${ownerName}, and create your own password & Security PIN:

${acceptUrl}

This link expires in 24 hours.
© 2026 Digital Udhaar.`;

  await sendEmail({
    to: member.email,
    subject: `Verify Email for Family Khata Invite - ${storeName}`,
    text: textMessage,
    html: htmlMessage,
  });

  return acceptUrl;
};

// @desc    Get all family / staff members linked to this shop
// @route   GET /api/family
const getFamilyMembers = async (req, res, next) => {
  try {
    const ownerId = req.shopOwnerId || req.user._id;
    const owner = await User.findById(ownerId).select('name email storeName role');
    const members = await User.find({ shopOwner: ownerId })
      .select('name email phone familyRoleLabel role permissions inviteStatus createdAt hasPin')
      .sort({ createdAt: -1 });

    res.status(200).json({
      success: true,
      owner,
      data: members,
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Invite a family member or employee (Primary Owner Only)
//          Sends email verification link to member; returns unique ownerCode to owner separately
// @route   POST /api/family/invite
const inviteFamilyMember = async (req, res, next) => {
  try {
    const ownerId = req.shopOwnerId || req.user._id;

    if (req.user.shopOwner) {
      return res.status(403).json({
        success: false,
        message: 'Access Denied: Only the Primary Shop Owner can manage family/staff access.',
      });
    }

    const { name, email, phone, familyRoleLabel, permissions, ownerPin } = req.body;
    const normalizedEmail = (email || '').trim().toLowerCase();

    if (!name || !normalizedEmail) {
      return res.status(400).json({
        success: false,
        message: 'Name and email address are required.',
      });
    }

    const owner = await User.findById(ownerId).select('+pin');
    if (owner?.hasPin) {
      if (!ownerPin || !(await owner.comparePin(String(ownerPin).trim()))) {
        return res.status(403).json({
          success: false,
          message: 'Invalid Owner Security PIN. Invitation blocked to prevent unauthorized access.',
        });
      }
    }

    const existing = await User.findOne({ email: normalizedEmail });
    if (existing) {
      return res.status(400).json({
        success: false,
        message: 'An account with this email already exists.',
      });
    }
    const defaultPerms = {
      canViewCustomers: true,
      canAddTransaction: true,
      canEditLedger: false,
      canDeleteTransaction: false,
      canViewAnalytics: true,
      canManageFamily: false,
      ...(permissions || {}),
      canManageFamily: false,
    };

    const ownerCode = generateInviteCode();
    const emailToken = crypto.randomBytes(24).toString('hex');
    const tempRandomPassword = crypto.randomBytes(24).toString('hex');

    const member = await User.create({
      name: name.trim(),
      email: normalizedEmail,
      phone: (phone || '').trim(),
      password: tempRandomPassword,
      storeName: owner?.storeName || req.user.storeName,
      role: 'Employee',
      familyRoleLabel: (familyRoleLabel || 'Family Member').trim(),
      shopOwner: ownerId,
      invitedBy: req.user._id,
      inviteStatus: 'pending_verification',
      inviteVerificationCode: crypto.createHash('sha256').update(ownerCode).digest('hex'),
      inviteEmailToken: crypto.createHash('sha256').update(emailToken).digest('hex'),
      inviteCodeExpires: Date.now() + 24 * 60 * 60 * 1000,
      inviteVerifyAttempts: 0,
      permissions: defaultPerms,
      hasPin: false,
    });

    const storeName = owner?.storeName || req.user.storeName;
    try {
      await sendInviteVerificationEmail({
        member,
        ownerName: req.user.name,
        storeName,
        emailToken,
      });
    } catch (mailErr) {
      await User.findByIdAndDelete(member._id);
      return res.status(500).json({
        success: false,
        message: 'Failed to send verification email to the member. Please check SMTP settings and try again.',
      });
    }

    const safeMember = {
      _id: member._id,
      name: member.name,
      email: member.email,
      phone: member.phone,
      familyRoleLabel: member.familyRoleLabel,
      role: member.role,
      inviteStatus: member.inviteStatus,
      permissions: member.permissions,
      createdAt: member.createdAt,
    };

    res.status(201).json({
      success: true,
      message: `Verification link emailed to ${member.email}. Share the acceptance code below with ${member.name}.`,
      data: safeMember,
      inviteDetails: {
        name: member.name,
        email: member.email,
        ownerCode,
        storeName,
      },
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Resend verification email & generate fresh owner acceptance code (Primary Owner Only)
// @route   POST /api/family/resend-invite/:memberId
const resendFamilyInvite = async (req, res, next) => {
  try {
    const ownerId = req.shopOwnerId || req.user._id;
    if (req.user.shopOwner) {
      return res.status(403).json({
        success: false,
        message: 'Access Denied: Only the Primary Shop Owner can resend invitations.',
      });
    }

    const member = await User.findOne({ _id: req.params.memberId, shopOwner: ownerId });
    if (!member) {
      return res.status(404).json({ success: false, message: 'Family/staff member not found.' });
    }

    if (member.inviteStatus === 'active') {
      return res.status(400).json({ success: false, message: 'This member has already verified and accepted the invitation.' });
    }

    const ownerCode = generateInviteCode();
    const emailToken = crypto.randomBytes(24).toString('hex');

    member.inviteVerificationCode = crypto.createHash('sha256').update(ownerCode).digest('hex');
    member.inviteEmailToken = crypto.createHash('sha256').update(emailToken).digest('hex');
    member.inviteCodeExpires = Date.now() + 24 * 60 * 60 * 1000;
    member.inviteVerifyAttempts = 0;
    await member.save();

    const owner = await User.findById(ownerId);
    const storeName = owner?.storeName || req.user.storeName;

    await sendInviteVerificationEmail({
      member,
      ownerName: req.user.name,
      storeName,
      emailToken,
    });

    res.status(200).json({
      success: true,
      message: `New verification link emailed to ${member.email}. Share the updated acceptance code below.`,
      inviteDetails: {
        name: member.name,
        email: member.email,
        ownerCode,
        storeName,
      },
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Public: Invited member verifies email token + enters owner's acceptance code + sets own Password & PIN
// @route   POST /api/family/accept-invite
const acceptFamilyInvite = async (req, res, next) => {
  try {
    const email = (req.body.email || '').trim().toLowerCase();
    const token = (req.body.token || '').trim();
    const code = (req.body.code || '').trim().toUpperCase();
    const password = req.body.password || '';
    const pin = (req.body.pin || '').trim();

    if (!email || !token) {
      return res.status(400).json({
        success: false,
        message: 'Invalid verification link. Please open the link directly from your invitation email.',
      });
    }

    if (!code) {
      return res.status(400).json({
        success: false,
        message: 'Please enter the 6-character acceptance code given to you by the shop owner.',
      });
    }

    if (password.length < 8) {
      return res.status(400).json({
        success: false,
        message: 'Password must be at least 8 characters long.',
      });
    }

    if (!/^\d{4}$/.test(pin)) {
      return res.status(400).json({
        success: false,
        message: 'Please choose a 4-digit numeric Security PIN.',
      });
    }

    const hashedToken = crypto.createHash('sha256').update(token).digest('hex');
    const hashedCode = crypto.createHash('sha256').update(code).digest('hex');

    // First match by email + email verification token so we can enforce max 5 wrong code attempts
    const member = await User.findOne({
      email,
      shopOwner: { $ne: null },
      inviteStatus: 'pending_verification',
      inviteEmailToken: hashedToken,
      inviteCodeExpires: { $gt: Date.now() },
    });

    if (!member) {
      return res.status(400).json({
        success: false,
        message: 'Invalid or expired email verification link. Ask the shop owner to resend your invite.',
      });
    }

    if (member.inviteVerificationCode !== hashedCode) {
      member.inviteVerifyAttempts = (member.inviteVerifyAttempts || 0) + 1;
      if (member.inviteVerifyAttempts >= 5) {
        // Lock and invalidate invitation after 5 failed guesses
        member.inviteVerificationCode = '';
        member.inviteEmailToken = '';
        member.inviteCodeExpires = null;
        await member.save();

        const ownerDoc = await User.findById(member.shopOwner).select('name email storeName');
        if (ownerDoc?.email) {
          sendEmail({
            to: ownerDoc.email,
            subject: `Security Alert: Family Invite Locked for ${member.email}`,
            text: `Hello ${ownerDoc.name},\n\nThe Family Khata invitation for ${member.name} (${member.email}) was automatically locked after 5 incorrect acceptance code attempts.\n\nIf you still want to grant access, resend a fresh invite from Family Access.`,
          }).catch(() => {});
        }

        return res.status(429).json({
          success: false,
          message: 'Too many incorrect code attempts. Invitation locked for security. Please ask the shop owner to resend.',
        });
      }

      await member.save();
      const remaining = 5 - member.inviteVerifyAttempts;
      return res.status(400).json({
        success: false,
        message: `Incorrect acceptance code. ${remaining} attempt${remaining > 1 ? 's' : ''} remaining.`,
      });
    }

    member.password = password;
    member.pin = pin;
    member.hasPin = true;
    member.inviteStatus = 'pending_owner_approval';
    member.inviteVerificationCode = '';
    member.inviteEmailToken = '';
    member.inviteCodeExpires = null;
    member.inviteVerifyAttempts = 0;
    await member.save();

    socketService.emitRefresh('family');
    socketService.emitEvent('family_approval_requested', {
      shopOwnerId: String(member.shopOwner),
      memberId: String(member._id),
      name: member.name,
      email: member.email,
      familyRoleLabel: member.familyRoleLabel || 'Family Member',
    });

    // Notify the Primary Shop Owner to grant final approval before the member can log in
    const ownerDoc = await User.findById(member.shopOwner).select('name email storeName');
    if (ownerDoc?.email) {
      sendEmail({
        to: ownerDoc.email,
        subject: `Approval Needed: ${member.name} verified invite for ${ownerDoc.storeName}`,
        text: `Hello ${ownerDoc.name},\n\n${member.name} (${member.email}) verified their invitation email and your acceptance code for "${member.familyRoleLabel}" access on ${ownerDoc.storeName}.\n\nFor your security, their account is waiting for your final approval. Open Family Access in Digital Udhaar and click "Approve & Join" to activate them, or "Reject" to decline.`,
      }).catch(() => {});
    }

    res.status(200).json({
      success: true,
      pendingOwnerApproval: true,
      message: 'Email & code verified! Your request has been sent to the Primary Shop Owner for final approval before you can sign in.',
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Update family member permissions or role label (Primary Owner Only)
// @route   PUT /api/family/:memberId
const updateFamilyMember = async (req, res, next) => {
  try {
    const ownerId = req.shopOwnerId || req.user._id;
    if (req.user.shopOwner) {
      return res.status(403).json({
        success: false,
        message: 'Access Denied: Only the Primary Shop Owner can edit family/staff permissions.',
      });
    }

    const member = await User.findOne({ _id: req.params.memberId, shopOwner: ownerId });
    if (!member) {
      return res.status(404).json({ success: false, message: 'Family/staff member not found.' });
    }

    if (req.body.familyRoleLabel !== undefined) {
      member.familyRoleLabel = req.body.familyRoleLabel.trim();
    }
    if (req.body.permissions && typeof req.body.permissions === 'object') {
      member.permissions = {
        ...member.permissions.toObject(),
        ...req.body.permissions,
        canManageFamily: false,
      };
    }
    await member.save();

    res.status(200).json({
      success: true,
      message: 'Permissions updated.',
      data: {
        _id: member._id,
        name: member.name,
        email: member.email,
        phone: member.phone,
        familyRoleLabel: member.familyRoleLabel,
        inviteStatus: member.inviteStatus,
        permissions: member.permissions,
      },
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Approve a verified family/staff member so they can sign in (Primary Owner Only)
// @route   POST /api/family/approve/:memberId
const approveFamilyMember = async (req, res, next) => {
  try {
    const ownerId = req.shopOwnerId || req.user._id;
    if (req.user.shopOwner) {
      return res.status(403).json({
        success: false,
        message: 'Access Denied: Only the Primary Shop Owner can approve family/staff access.',
      });
    }

    const member = await User.findOne({ _id: req.params.memberId, shopOwner: ownerId });
    if (!member) {
      return res.status(404).json({ success: false, message: 'Family/staff member not found.' });
    }

    if (member.inviteStatus === 'pending_verification') {
      return res.status(400).json({
        success: false,
        message: 'This member has not verified their email and acceptance code yet.',
      });
    }

    member.inviteStatus = 'active';
    await member.save();
    socketService.emitRefresh('family');

    const ownerDoc = await User.findById(ownerId).select('name storeName');
    if (member.email) {
      sendEmail({
        to: member.email,
        subject: `Access Approved: Welcome to ${ownerDoc?.storeName || 'Digital Udhaar'}`,
        text: `Hello ${member.name},\n\n${ownerDoc?.name || 'The Primary Shop Owner'} has approved your "${member.familyRoleLabel || 'Family Member'}" access on ${ownerDoc?.storeName || 'Digital Udhaar'}.\n\nYou can now sign in at ${getFrontendUrl()}/login using your email and the password you set.`,
      }).catch(() => {});
    }

    res.status(200).json({
      success: true,
      message: `${member.name} approved and added to ${ownerDoc?.storeName || 'your shop'}!`,
      data: {
        _id: member._id,
        name: member.name,
        email: member.email,
        phone: member.phone,
        familyRoleLabel: member.familyRoleLabel,
        inviteStatus: member.inviteStatus,
        permissions: member.permissions,
      },
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Reject a pending family/staff join request (Primary Owner Only)
// @route   POST /api/family/reject/:memberId
const rejectFamilyMember = async (req, res, next) => {
  try {
    const ownerId = req.shopOwnerId || req.user._id;
    if (req.user.shopOwner) {
      return res.status(403).json({
        success: false,
        message: 'Access Denied: Only the Primary Shop Owner can reject join requests.',
      });
    }

    const member = await User.findOneAndDelete({ _id: req.params.memberId, shopOwner: ownerId });
    if (!member) {
      return res.status(404).json({ success: false, message: 'Family/staff request not found.' });
    }

    socketService.emitRefresh('family');

    const ownerDoc = await User.findById(ownerId).select('name storeName');
    if (member.email) {
      sendEmail({
        to: member.email,
        subject: `Access Request Declined: ${ownerDoc?.storeName || 'Digital Udhaar'}`,
        text: `Hello ${member.name},\n\nYour Family Khata join request for ${ownerDoc?.storeName || 'Digital Udhaar'} was declined by the Primary Shop Owner.\n\nIf you think this was a mistake, please contact ${ownerDoc?.name || 'the shop owner'}.`,
      }).catch(() => {});
    }

    res.status(200).json({
      success: true,
      message: `Join request for ${member.name} rejected and removed.`,
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Revoke family/staff access (Primary Owner Only)
// @route   DELETE /api/family/:memberId
const removeFamilyMember = async (req, res, next) => {
  try {
    const ownerId = req.shopOwnerId || req.user._id;
    if (req.user.shopOwner) {
      return res.status(403).json({
        success: false,
        message: 'Access Denied: Only the Primary Shop Owner can remove family/staff members.',
      });
    }

    const member = await User.findOneAndDelete({ _id: req.params.memberId, shopOwner: ownerId });
    if (!member) {
      return res.status(404).json({ success: false, message: 'Member not found.' });
    }

    socketService.emitRefresh('family');

    res.status(200).json({
      success: true,
      message: `${member.name} removed from Family Khata Access.`,
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  getFamilyMembers,
  inviteFamilyMember,
  resendFamilyInvite,
  acceptFamilyInvite,
  approveFamilyMember,
  rejectFamilyMember,
  updateFamilyMember,
  removeFamilyMember,
};
