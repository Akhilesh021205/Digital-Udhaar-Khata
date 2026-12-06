const jwt = require('jsonwebtoken');
const crypto = require('crypto');
const axios = require('axios');
const User = require('../models/User');
const { sendEmail } = require('../services/mailService');
const { getFrontendUrl } = require('../utils/urlHelper');

const parseUserAgent = (uaString = '') => {
  let browser = 'Unknown Browser';
  let deviceName = 'Desktop / PC';
  
  const ua = uaString.toLowerCase();
  
  if (ua.includes('chrome') || ua.includes('chromium')) {
    browser = 'Chrome';
  } else if (ua.includes('firefox')) {
    browser = 'Firefox';
  } else if (ua.includes('safari') && !ua.includes('chrome')) {
    browser = 'Safari';
  } else if (ua.includes('edge')) {
    browser = 'Edge';
  } else if (ua.includes('opr') || ua.includes('opera')) {
    browser = 'Opera';
  }
  
  if (ua.includes('android')) {
    deviceName = 'Android Mobile';
  } else if (ua.includes('iphone')) {
    deviceName = 'iPhone';
  } else if (ua.includes('ipad')) {
    deviceName = 'iPad';
  } else if (ua.includes('windows')) {
    deviceName = 'Windows PC';
  } else if (ua.includes('macintosh') || ua.includes('mac os')) {
    deviceName = 'Mac';
  } else if (ua.includes('linux')) {
    deviceName = 'Linux Workstation';
  }
  
  return { deviceName, browser };
};

const getIpLocation = async (ip) => {
  let queryIp = ip;
  if (!ip || ip === '127.0.0.1' || ip === '::1' || ip === '::ffff:127.0.0.1') {
    queryIp = ''; 
  }
  try {
    const response = await axios.get(`http://ip-api.com/json/${queryIp}`, { timeout: 3000 });
    if (response.data && response.data.status === 'success') {
      const { city, regionName, country } = response.data;
      return {
        ip: response.data.query,
        location: `${city}, ${regionName}, ${country}`
      };
    }
  } catch (error) {
    console.error('Error fetching IP location:', error.message);
  }
  return {
    ip: ip || '127.0.0.1',
    location: 'New Delhi, Delhi, India'
  };
};

// Generate JWT
const generateToken = (id, tokenVersion = 0) => {
  return jwt.sign({ id, tokenVersion }, process.env.JWT_SECRET, { expiresIn: '30d' });
};

// @desc    Register a new store owner
// @route   POST /api/auth/register
const register = async (req, res, next) => {
  try {
    const { name, email, password, storeName, phone, avatar } = req.body;

    // Check if user already exists
    const existingUser = await User.findOne({ email });
    if (existingUser) {
      return res.status(400).json({
        success: false,
        message: 'An account with this email already exists',
      });
    }

    const user = await User.create({ name, email, password, storeName, phone, avatar });

    const token = generateToken(user._id, user.tokenVersion || 0);

    res.status(201).json({
      success: true,
      data: {
        _id: user._id,
        name: user.name,
        email: user.email,
        storeName: user.storeName,
        phone: user.phone,
        upiId: user.upiId || '',
        language: user.language || 'en',
        avatar: user.avatar || '',
        hasPin: user.hasPin || false,
        isBiometricEnabled: user.isBiometricEnabled || false,
        biometricCredentialId: user.biometricCredentialId || '',
      },
      token,
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Login store owner
// @route   POST /api/auth/login
const login = async (req, res, next) => {
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      return res.status(400).json({
        success: false,
        message: 'Please provide email and password',
      });
    }

    const user = await User.findOne({ email }).select('+password');

    if (!user || !(await user.comparePassword(password))) {
      return res.status(401).json({
        success: false,
        message: 'Invalid email or password',
      });
    }

    // Require email invite verification AND primary owner approval before a family/staff member can sign in
    if (user.shopOwner && user.inviteStatus === 'pending_verification') {
      return res.status(403).json({
        success: false,
        requireInviteVerification: true,
        email: user.email,
        message: 'Account not verified yet. Please click the verification link in your invitation email and enter the shop owner’s acceptance code.',
      });
    }

    if (user.shopOwner && user.inviteStatus === 'pending_owner_approval') {
      return res.status(403).json({
        success: false,
        pendingOwnerApproval: true,
        email: user.email,
        message: 'Verification complete! Waiting for the Primary Shop Owner to accept and approve your join request.',
      });
    }

    // Check if device is blocked
    const ua = req.headers['user-agent'] || '';
    const { deviceName, browser } = parseUserAgent(ua);
    const ipAddress = req.ip || req.connection.remoteAddress || '127.0.0.1';
    
    const isBlocked = user.blockedDevices && user.blockedDevices.some(
      blocked => blocked.deviceName === deviceName && blocked.browser === browser
    );
    
    if (isBlocked) {
      return res.status(403).json({
        success: false,
        message: 'This device has been blocked from accessing this account.'
      });
    }

    // Record login activity
    const geo = await getIpLocation(ipAddress);
    user.loginActivities = user.loginActivities || [];
    user.loginActivities.unshift({
      deviceName,
      browser,
      loginTime: new Date(),
      ipAddress: geo.ip,
      location: geo.location
    });
    
    if (user.loginActivities.length > 20) {
      user.loginActivities = user.loginActivities.slice(0, 20);
    }
    
    await user.save();

    const token = generateToken(user._id, user.tokenVersion || 0);

    let storeName = user.storeName;
    if (user.shopOwner) {
      const ownerDoc = await User.findById(user.shopOwner).select('storeName');
      if (ownerDoc?.storeName) storeName = ownerDoc.storeName;
    }

    res.status(200).json({
      success: true,
      data: {
        _id: user._id,
        name: user.name,
        email: user.email,
        storeName,
        phone: user.phone,
        upiId: user.upiId || '',
        language: user.language || 'en',
        avatar: user.avatar || '',
        profileId: user.profileId || '',
        role: user.role,
        shopOwner: user.shopOwner || null,
        familyRoleLabel: user.familyRoleLabel || '',
        permissions: user.permissions || null,
        hasPin: user.hasPin || false,
        isBiometricEnabled: user.isBiometricEnabled || false,
        biometricCredentialId: user.biometricCredentialId || '',
      },
      token,
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Get logged-in user profile
// @route   GET /api/auth/me
const getMe = async (req, res, next) => {
  try {
    const userObj = req.user.toObject ? req.user.toObject() : { ...req.user };
    if (userObj.shopOwner) {
      const ownerDoc = await User.findById(userObj.shopOwner).select('storeName');
      if (ownerDoc?.storeName) userObj.storeName = ownerDoc.storeName;
    }
    res.status(200).json({
      success: true,
      data: userObj,
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Update user profile
// @route   PUT /api/auth/me
const updateProfile = async (req, res, next) => {
  try {
    const { name, storeName, phone, upiId, language, avatar, profileId } = req.body;
    const isFamilyMember = Boolean(req.user.shopOwner);

    // Family / staff members can ONLY edit name, phone, avatar (profile picture), and profileId
    const updates = isFamilyMember
      ? {
          ...(name !== undefined ? { name } : {}),
          ...(phone !== undefined ? { phone } : {}),
          ...(avatar !== undefined ? { avatar } : {}),
          ...(profileId !== undefined ? { profileId } : {}),
        }
      : {
          ...(name !== undefined ? { name } : {}),
          ...(storeName !== undefined ? { storeName } : {}),
          ...(phone !== undefined ? { phone } : {}),
          ...(upiId !== undefined ? { upiId } : {}),
          ...(language !== undefined ? { language } : {}),
          ...(avatar !== undefined ? { avatar } : {}),
          ...(profileId !== undefined ? { profileId } : {}),
        };

    const user = await User.findByIdAndUpdate(
      req.user._id,
      updates,
      { new: true, runValidators: true }
    );

    const userObj = user.toObject ? user.toObject() : { ...user };
    if (userObj.shopOwner) {
      const ownerDoc = await User.findById(userObj.shopOwner).select('storeName');
      if (ownerDoc?.storeName) userObj.storeName = ownerDoc.storeName;
    }

    res.status(200).json({
      success: true,
      data: userObj,
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Setup PIN and Biometrics
// @route   POST /api/auth/setup-security
const setupSecurity = async (req, res, next) => {
  try {
    const { pin, isBiometricEnabled, biometricCredentialId, biometricPublicKey, biometricFaceTemplate } = req.body;
    
    const user = await User.findById(req.user._id);
    if (!user) {
      return res.status(404).json({ success: false, message: 'User not found' });
    }

    if (pin !== undefined) {
      user.pin = pin;
    }
    
    if (isBiometricEnabled !== undefined) {
      user.isBiometricEnabled = isBiometricEnabled;
    }
    if (biometricCredentialId !== undefined) {
      user.biometricCredentialId = biometricCredentialId;
    }
    if (biometricPublicKey !== undefined) {
      user.biometricPublicKey = biometricPublicKey;
    }
    if (biometricFaceTemplate !== undefined) {
      user.biometricFaceTemplate = biometricFaceTemplate;
    }

    await user.save();

    res.status(200).json({
      success: true,
      message: 'Security settings updated successfully',
      data: {
        _id: user._id,
        name: user.name,
        email: user.email,
        storeName: user.storeName,
        phone: user.phone,
        upiId: user.upiId || '',
        language: user.language || 'en',
        avatar: user.avatar || '',
        hasPin: user.hasPin,
        isBiometricEnabled: user.isBiometricEnabled,
        biometricCredentialId: user.biometricCredentialId || '',
        biometricFaceTemplate: user.biometricFaceTemplate || '',
      }
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Verify PIN
// @route   POST /api/auth/verify-pin
const verifyPin = async (req, res, next) => {
  try {
    const { pin } = req.body;
    if (!pin) {
      return res.status(400).json({ success: false, message: 'Please provide PIN' });
    }

    const user = await User.findById(req.user._id).select('+pin');
    if (!user) {
      return res.status(404).json({ success: false, message: 'User not found' });
    }

    const isMatch = await user.comparePin(pin);
    if (!isMatch) {
      return res.status(400).json({ success: false, message: 'Incorrect PIN' });
    }

    res.status(200).json({
      success: true,
      message: 'PIN verified successfully'
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Verify Password
// @route   POST /api/auth/verify-password
const verifyPassword = async (req, res, next) => {
  try {
    const { password } = req.body;
    if (!password) {
      return res.status(400).json({ success: false, message: 'Please provide password' });
    }

    const user = await User.findById(req.user._id).select('+password');
    if (!user) {
      return res.status(404).json({ success: false, message: 'User not found' });
    }

    const isMatch = await user.comparePassword(password);
    if (!isMatch) {
      // Generate a 6-digit OTP
      const otp = Math.floor(100000 + Math.random() * 900000).toString();
      user.emailOtp = otp;
      user.emailOtpExpires = Date.now() + 10 * 60 * 1000; // 10 minutes
      await user.save();

      console.log(`🔑 [SECURITY OTP] Generated Email OTP for user: ${user.email} is: ${otp}`);

      // Send verification code to email
      try {
        await sendEmail({
          to: user.email,
          subject: 'Security Verification Code - Digital Udhaar',
          text: `Hello ${user.name},\n\nYou entered an incorrect password to access your UPI ID settings.\n\nTo verify your identity and unlock the settings, please use the following 6-digit verification code:\n\n${otp}\n\nThis code is valid for 10 minutes.\n\nRegards,\nDigital Udhaar Team`,
          html: `
            <div style="font-family: Arial, sans-serif; max-width: 500px; margin: 0 auto; padding: 20px; border: 1px solid #e2e8f0; border-radius: 12px;">
              <h2 style="color: #ea580c; text-align: center; margin-bottom: 24px;">Security Verification Code</h2>
              <p>Hello <strong>${user.name}</strong>,</p>
              <p>You entered an incorrect password to access your UPI ID settings.</p>
              <p>To verify your identity and unlock the settings, please use the following 6-digit verification code:</p>
              <div style="text-align: center; margin: 30px 0;">
                <span style="display: inline-block; background-color: #fef2f2; border: 2px dashed #ea580c; color: #ea580c; font-size: 32px; font-weight: bold; padding: 12px 30px; letter-spacing: 4px; border-radius: 8px;">${otp}</span>
              </div>
              <p style="color: #ef4444; font-size: 13px;">This code is valid for 10 minutes. If you did not make this request, please change your password immediately.</p>
              <p style="margin-top: 30px; font-size: 12px; color: #64748b; border-top: 1px solid #e2e8f0; padding-top: 15px;">Digital Udhaar Team &copy; 2026</p>
            </div>
          `
        });
      } catch (mailErr) {
        console.error("Failed to send OTP email:", mailErr);
      }

      return res.status(400).json({
        success: false,
        requireEmailOtp: true,
        message: 'Incorrect password. A verification code has been sent to your registered email address.'
      });
    }

    res.status(200).json({
      success: true,
      message: 'Password verified successfully'
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Verify Email OTP
// @route   POST /api/auth/verify-email-otp
const verifyEmailOtp = async (req, res, next) => {
  try {
    const { otp } = req.body;
    if (!otp) {
      return res.status(400).json({ success: false, message: 'Please provide verification code' });
    }

    const user = await User.findById(req.user._id);
    if (!user) {
      return res.status(404).json({ success: false, message: 'User not found' });
    }

    if (!user.emailOtp || user.emailOtp !== otp || new Date() > user.emailOtpExpires) {
      return res.status(400).json({ success: false, message: 'Invalid or expired verification code' });
    }

    // Clear OTP
    user.emailOtp = '';
    user.emailOtpExpires = undefined;
    await user.save();

    res.status(200).json({
      success: true,
      message: 'Email OTP verified successfully'
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Verify Biometrics
// @route   POST /api/auth/verify-biometric
const verifyBiometric = async (req, res, next) => {
  try {
    const { credentialId } = req.body;
    
    const user = await User.findById(req.user._id);
    if (!user) {
      return res.status(404).json({ success: false, message: 'User not found' });
    }

    if (!user.isBiometricEnabled) {
      return res.status(400).json({ success: false, message: 'Biometrics not enabled for this user' });
    }

    // Verify credential ID matches fingerprint passkey OR user has Face ID configured
    const isPasskeyMatch = Boolean(user.biometricCredentialId && (user.biometricCredentialId === credentialId || credentialId === 'capacitor-native'));
    const isFaceIdMatch = Boolean((user.biometricFaceTemplate || user.biometricCredentialId?.startsWith('face-id-')) && 
                          (credentialId === 'face-id' || credentialId?.startsWith('face-id-')));

    if (!isPasskeyMatch && !isFaceIdMatch) {
      return res.status(400).json({ success: false, message: 'Invalid biometric credential' });
    }

    res.status(200).json({
      success: true,
      message: 'Biometrics verified successfully'
    });
  } catch (error) {
    next(error);
  }
};

const generateResetCode = () => {
  // Use only uppercase letters with distinct shapes from lowercase (no C,I,J,K,L,O,P,S,U,V,W,X,Z) and clear digits (no 0,1)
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

// @desc    Forgot Password - Generate unique reset verification code
// @route   POST /api/auth/forgot-password
const forgotPassword = async (req, res, next) => {
  try {
    const email = req.body.email?.trim().toLowerCase();

    if (!email) {
      return res.status(400).json({ success: false, message: 'Please provide an email address' });
    }

    const user = await User.findOne({ email });
    if (!user) {
      return res.status(404).json({ success: false, message: 'No account found with this email' });
    }

    // Generate a fresh unique 6-character alphanumeric verification code every time
    const resetCode = generateResetCode();

    // Hash code and set to resetPasswordToken field
    user.resetPasswordToken = crypto
      .createHash('sha256')
      .update(resetCode)
      .digest('hex');

    // Set expire (10 minutes)
    user.resetPasswordExpire = Date.now() + 10 * 60 * 1000;

    await user.save();

    // HTML Message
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
            Reset Your Password
          </h1>
          <p style="margin: 0 0 8px 0; font-size: 15px; font-weight: 600; color: #1f2937;">
            Hello, ${user.name}!
          </p>
          <p style="margin: 0 0 24px 0; font-size: 14px; line-height: 1.5; color: #4b5563;">
            We received a request to reset your password. Use the code below to continue.
          </p>
          <div style="margin: 0 auto 20px auto; display: inline-block; padding: 12px 24px; border: 1px solid #fed7aa; background-color: #fff7ed; border-radius: 8px;">
            <span style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; font-size: 28px; font-weight: 800; letter-spacing: 6px; color: #ea580c; font-variant-numeric: tabular-nums;">
              ${resetCode}
            </span>
          </div>
          <p style="margin: 0 0 6px 0; font-size: 13px; color: #4b5563;">
            This code expires in 10 minutes.
          </p>
          <p style="margin: 0 0 24px 0; font-size: 13px; font-weight: 600; color: #374151;">
            Never share this code with anyone.
          </p>
          <hr style="border: 0; border-top: 1px solid #f3f4f6; margin: 0 0 16px 0;" />
          <p style="margin: 0 0 8px 0; font-size: 12px; color: #6b7280;">
            Didn't request a password reset? Ignore this email.
          </p>
          <p style="margin: 0; font-size: 12px; color: #9ca3af;">
            &copy; 2026 Digital Udhaar.
          </p>
        </div>
      </body>
      </html>
    `;

    // Text Message
    const textMessage = `Digital Udhaar
Reset Your Password

Hello, ${user.name}!

We received a request to reset your password. Use the code below to continue.

${resetCode}

This code expires in 10 minutes.
Never share this code with anyone.

Didn't request a password reset? Ignore this email.
© 2026 Digital Udhaar.`;

    try {
      await sendEmail({
        to: user.email,
        subject: `Password Reset Code (${resetCode}) - Digital Udhaar`,
        text: textMessage,
        html: htmlMessage,
      });

      res.status(200).json({
        success: true,
        message: 'A unique password reset code has been sent to your email address.'
      });
    } catch (err) {
      user.resetPasswordToken = '';
      user.resetPasswordExpire = undefined;
      await user.save();

      return res.status(500).json({
        success: false,
        message: 'Email could not be sent. Please try again later.'
      });
    }
  } catch (error) {
    next(error);
  }
};

// @desc    Verify Password Reset Code (Step 1 before entering new password)
// @route   POST /api/auth/verify-reset-code
const verifyResetCode = async (req, res, next) => {
  try {
    const email = (req.body.email || '').trim().toLowerCase();
    const code = (req.body.code || '').trim().toUpperCase();

    if (!email) {
      return res.status(400).json({ success: false, message: 'Please provide your email address' });
    }
    if (!code) {
      return res.status(400).json({ success: false, message: 'Please provide the verification code' });
    }

    const hashedCode = crypto
      .createHash('sha256')
      .update(code)
      .digest('hex');

    const user = await User.findOne({
      email,
      resetPasswordToken: hashedCode,
      resetPasswordExpire: { $gt: Date.now() },
    });

    if (!user) {
      return res.status(400).json({ success: false, message: 'Invalid or expired verification code' });
    }

    // Issue a single-use verified token so the user can proceed to set their new password
    const verifiedToken = crypto.randomBytes(24).toString('hex');
    user.resetPasswordToken = crypto
      .createHash('sha256')
      .update(verifiedToken)
      .digest('hex');
    user.resetPasswordExpire = Date.now() + 10 * 60 * 1000;
    await user.save();

    res.status(200).json({
      success: true,
      verifiedToken,
      message: 'Verification code matched! Please enter your new password.',
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Reset Password
// @route   POST /api/auth/reset-password and POST /api/auth/reset-password/:token
const resetPassword = async (req, res, next) => {
  try {
    const { password, email, code } = req.body;
    const rawCode = code ? code.trim().toUpperCase() : (req.params.token || '').trim();

    if (!password) {
      return res.status(400).json({ success: false, message: 'Please provide a new password' });
    }
    if (!rawCode) {
      return res.status(400).json({ success: false, message: 'Please provide the verification code or token' });
    }

    // Get hashed token/code
    const resetPasswordToken = crypto
      .createHash('sha256')
      .update(rawCode)
      .digest('hex');

    const query = {
      resetPasswordToken,
      resetPasswordExpire: { $gt: Date.now() },
    };
    if (email) {
      query.email = email.trim().toLowerCase();
    }

    const user = await User.findOne(query);

    if (!user) {
      return res.status(400).json({ success: false, message: 'Invalid or expired verification code' });
    }

    // Set new password (pre-save hook hashes it)
    user.password = password;
    user.resetPasswordToken = '';
    user.resetPasswordExpire = undefined;
    user.tokenVersion = (user.tokenVersion || 0) + 1;

    await user.save();

    res.status(200).json({
      success: true,
      message: 'Password reset successful. You can now login with your new password.',
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Emergency Lock: Invalidate all sessions and force password reset
// @route   POST /api/auth/emergency-lock
const emergencyLock = async (req, res, next) => {
  try {
    const user = await User.findById(req.user._id);
    if (!user) {
      return res.status(404).json({ success: false, message: 'User not found' });
    }

    // 1. Force password reset (change password to a random, extremely secure string)
    const randomPassword = crypto.randomBytes(32).toString('hex');
    user.password = randomPassword;

    // 2. Invalidate all active tokens by incrementing tokenVersion
    user.tokenVersion = (user.tokenVersion || 0) + 1;
    await user.save();

    // 3. Send warning email
    const frontendUrl = getFrontendUrl();
    const emailHtml = `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px; border: 1px solid #fee2e2; border-radius: 10px; background-color: #ffffff;">
        <div style="background-color: #dc2626; color: #ffffff; padding: 15px; border-radius: 8px; text-align: center; margin-bottom: 20px;">
          <h2 style="margin: 0;">🚨 EMERGENCY LOCK ACTIVATED</h2>
        </div>
        <p>Hello <strong>${user.name}</strong>,</p>
        <p>This is an automated alert to inform you that **Emergency Account Lock** was triggered on your Digital Udhaar account on <strong>${new Date().toLocaleString()}</strong>.</p>
        
        <div style="background-color: #fef2f2; border-left: 4px solid #dc2626; padding: 12px; margin: 15px 0;">
          <h4 style="margin: 0 0 5px 0; color: #991b1b;">Security Actions Taken:</h4>
          <ul style="margin: 5px 0 0 0; padding-left: 20px; color: #7f1d1d;">
            <li>All active sessions on all devices have been logged out immediately.</li>
            <li>Your account password has been locked and reset.</li>
          </ul>
        </div>
        
        <p>To access your account again, you must perform a **Password Reset** using the Forgot Password page.</p>
        
        <div style="text-align: center; margin: 30px 0;">
          <a href="${frontendUrl}/forgot-password" style="display: inline-block; background-color: #dc2626; color: #ffffff; text-decoration: none; padding: 12px 24px; border-radius: 8px; font-weight: bold;">Reset Password Now</a>
        </div>
        
        <p style="font-size: 12px; color: #94a3b8; border-top: 1px solid #fee2e2; padding-top: 15px; text-align: center;">Digital Udhaar Team &copy; 2026</p>
      </div>
    `;

    try {
      await sendEmail({
        to: user.email,
        subject: '🚨 EMERGENCY LOCK ACTIVATED - Digital Udhaar',
        text: `Hello ${user.name},\n\nEmergency Lock has been activated on your account. All devices have been logged out, and your password has been reset. To recover your account, click the link to reset your password:\n\n${frontendUrl}/forgot-password`,
        html: emailHtml
      });
    } catch (mailErr) {
      console.error('Failed to send Emergency Lock notification:', mailErr);
    }

    res.status(200).json({
      success: true,
      message: 'Emergency Lock activated successfully. All devices logged out and password locked.'
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Login or register store owner via Google
// @route   POST /api/auth/google
const googleLogin = async (req, res, next) => {
  try {
    const { token } = req.body;

    if (!token) {
      return res.status(400).json({
        success: false,
        message: 'Google Access Token is required',
      });
    }

    // Verify access token with Google
    let googleUser;
    try {
      const response = await axios.get('https://www.googleapis.com/oauth2/v3/userinfo', {
        headers: {
          Authorization: `Bearer ${token}`
        }
      });
      googleUser = response.data;
    } catch (err) {
      console.error('Error verifying Google Token:', err.message);
      return res.status(401).json({
        success: false,
        message: 'Invalid Google Access Token',
      });
    }

    const { email, name, picture } = googleUser;

    if (!email) {
      return res.status(400).json({
        success: false,
        message: 'Google account does not have an email associated',
      });
    }

    // Find or create user
    let user = await User.findOne({ email });
    let isNewUser = false;

    if (!user) {
      isNewUser = true;
      user = await User.create({
        name: name || 'Google User',
        email,
        password: crypto.randomBytes(16).toString('hex'), // Random password for schema validation
        storeName: `${name || 'My'}'s Store`,
        phone: '',
        avatar: picture || '',
      });
    } else {
      if (!user.name) {
        user.name = name || 'Google User';
      }
      if (!user.storeName) {
        user.storeName = `${name || 'My'}'s Store`;
      }
    }

    // Record login activity
    const ua = req.headers['user-agent'] || '';
    const { deviceName, browser } = parseUserAgent(ua);
    const ipAddress = req.ip || req.connection.remoteAddress || '127.0.0.1';
    
    const isBlocked = user.blockedDevices && user.blockedDevices.some(
      blocked => blocked.deviceName === deviceName && blocked.browser === browser
    );
    
    if (isBlocked) {
      return res.status(403).json({
        success: false,
        message: 'This device has been blocked from accessing this account.'
      });
    }
    
    const geo = await getIpLocation(ipAddress);
    user.loginActivities = user.loginActivities || [];
    user.loginActivities.unshift({
      deviceName,
      browser,
      loginTime: new Date(),
      ipAddress: geo.ip,
      location: geo.location
    });
    
    // Limit to 20 activities
    if (user.loginActivities.length > 20) {
      user.loginActivities = user.loginActivities.slice(0, 20);
    }
    
    await user.save();

    const jwtToken = generateToken(user._id, user.tokenVersion || 0);

    res.status(isNewUser ? 201 : 200).json({
      success: true,
      data: {
        _id: user._id,
        name: user.name,
        email: user.email,
        storeName: user.storeName,
        phone: user.phone,
        upiId: user.upiId || '',
        language: user.language || 'en',
        avatar: user.avatar || '',
        hasPin: user.hasPin || false,
        isBiometricEnabled: user.isBiometricEnabled || false,
        biometricCredentialId: user.biometricCredentialId || '',
      },
      token: jwtToken,
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Mock login or register store owner via Google
// @route   POST /api/auth/google-mock
const googleLoginMock = async (req, res, next) => {
  try {
    const { email, name, avatar } = req.body;

    if (!email || !name) {
      return res.status(400).json({
        success: false,
        message: 'Email and Name are required for Google Mock Sign-In',
      });
    }

    // Find or create user
    let user = await User.findOne({ email });
    let isNewUser = false;

    if (!user) {
      isNewUser = true;
      user = await User.create({
        name,
        email,
        password: crypto.randomBytes(16).toString('hex'),
        storeName: `${name}'s Store`,
        phone: '',
        avatar: avatar || '',
      });
    } else {
      if (!user.name) {
        user.name = name || 'Google User';
      }
      if (!user.storeName) {
        user.storeName = `${name || 'My'}'s Store`;
      }
    }

    // Record login activity
    const ua = req.headers['user-agent'] || '';
    const { deviceName, browser } = parseUserAgent(ua);
    const ipAddress = req.ip || req.connection.remoteAddress || '127.0.0.1';
    
    const isBlocked = user.blockedDevices && user.blockedDevices.some(
      blocked => blocked.deviceName === deviceName && blocked.browser === browser
    );
    
    if (isBlocked) {
      return res.status(403).json({
        success: false,
        message: 'This device has been blocked from accessing this account.'
      });
    }
    
    const geo = await getIpLocation(ipAddress);
    user.loginActivities = user.loginActivities || [];
    user.loginActivities.unshift({
      deviceName,
      browser,
      loginTime: new Date(),
      ipAddress: geo.ip,
      location: geo.location
    });
    
    if (user.loginActivities.length > 20) {
      user.loginActivities = user.loginActivities.slice(0, 20);
    }
    
    await user.save();

    const jwtToken = generateToken(user._id, user.tokenVersion || 0);

    res.status(isNewUser ? 201 : 200).json({
      success: true,
      data: {
        _id: user._id,
        name: user.name,
        email: user.email,
        storeName: user.storeName,
        phone: user.phone,
        upiId: user.upiId || '',
        language: user.language || 'en',
        avatar: user.avatar || '',
        hasPin: user.hasPin || false,
        isBiometricEnabled: user.isBiometricEnabled || false,
        biometricCredentialId: user.biometricCredentialId || '',
      },
      token: jwtToken,
    });
  } catch (error) {
    next(error);
  }
};



// @desc    Get recent login activities
// @route   GET /api/auth/login-activities
const getLoginActivities = async (req, res, next) => {
  try {
    const user = await User.findById(req.user._id);
    if (!user) {
      return res.status(404).json({ success: false, message: 'User not found' });
    }

    res.status(200).json({
      success: true,
      data: user.loginActivities || []
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Remove a login activity (remove device)
// @route   DELETE /api/auth/login-activities/:id
const removeLoginActivity = async (req, res, next) => {
  try {
    const user = await User.findById(req.user._id);
    if (!user) {
      return res.status(404).json({ success: false, message: 'User not found' });
    }
    
    user.loginActivities = user.loginActivities.filter(
      activity => activity._id.toString() !== req.params.id
    );
    
    await user.save();
    
    res.status(200).json({
      success: true,
      message: 'Device session removed successfully',
      data: user.loginActivities
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Block a device
// @route   POST /api/auth/login-activities/:id/block
const blockLoginActivity = async (req, res, next) => {
  try {
    const user = await User.findById(req.user._id);
    if (!user) {
      return res.status(404).json({ success: false, message: 'User not found' });
    }
    
    const activityToBlock = user.loginActivities.find(
      activity => activity._id.toString() === req.params.id
    );
    
    if (!activityToBlock) {
      return res.status(404).json({ success: false, message: 'Login activity not found' });
    }
    
    // Add to blocked list
    user.blockedDevices = user.blockedDevices || [];
    user.blockedDevices.push({
      deviceName: activityToBlock.deviceName,
      browser: activityToBlock.browser,
      ipAddress: activityToBlock.ipAddress
    });
    
    // Remove from login activities
    user.loginActivities = user.loginActivities.filter(
      activity => activity._id.toString() !== req.params.id
    );
    
    await user.save();
    
    res.status(200).json({
      success: true,
      message: 'Device blocked and session terminated successfully',
      data: user.loginActivities
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Get Shop Payment & Notification Preferences (Primary Owner Only)
// @route   GET /api/auth/integrations-config
const getIntegrationsConfig = async (req, res, next) => {
  try {
    const owner = await User.findById(req.user._id).select('paymentGatewayConfig smsConfig');
    if (!owner) {
      return res.status(404).json({ success: false, message: 'User not found' });
    }

    const pg = owner.paymentGatewayConfig || {};
    const sms = owner.smsConfig || {};
    const hasBankTransfer = Boolean(pg.bankAccountNumber && pg.bankIfsc);
    const hasUpi = Boolean(owner.upiId && owner.upiId.trim());

    res.status(200).json({
      success: true,
      data: {
        upiId: owner.upiId || '',
        paymentGatewayConfig: {
          preferredGateway: pg.preferredGateway === 'bank_transfer' ? 'bank_transfer' : 'direct_upi',
          enableUpi: pg.enableUpi !== false,
          enableBankTransfer: Boolean(pg.enableBankTransfer),
          bankAccountName: pg.bankAccountName || '',
          bankAccountNumber: pg.bankAccountNumber || '',
          bankIfsc: pg.bankIfsc || '',
          bankName: pg.bankName || '',
          gatewayConnected: hasUpi || hasBankTransfer,
        },
        smsConfig: {
          enabled: sms.enabled !== false,
          autoSendOnPayment: sms.autoSendOnPayment !== false,
          autoSendOnCredit: sms.autoSendOnCredit !== false,
          smsMode: 'device_sms',
          smsConnected: true,
        },
      },
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Update Shop Payment & Notification Preferences (Primary Owner Only)
// @route   PUT /api/auth/integrations-config
const updateIntegrationsConfig = async (req, res, next) => {
  try {
    const owner = await User.findById(req.user._id);
    if (!owner) {
      return res.status(404).json({ success: false, message: 'User not found' });
    }

    const { paymentGatewayConfig, smsConfig } = req.body || {};

    if (paymentGatewayConfig && typeof paymentGatewayConfig === 'object') {
      const currPg = owner.paymentGatewayConfig || {};
      owner.paymentGatewayConfig = {
        preferredGateway: ['direct_upi', 'bank_transfer'].includes(paymentGatewayConfig.preferredGateway)
          ? paymentGatewayConfig.preferredGateway
          : (currPg.preferredGateway || 'direct_upi'),
        enableUpi: paymentGatewayConfig.enableUpi !== undefined ? Boolean(paymentGatewayConfig.enableUpi) : (currPg.enableUpi !== false),
        enableBankTransfer: paymentGatewayConfig.enableBankTransfer !== undefined ? Boolean(paymentGatewayConfig.enableBankTransfer) : Boolean(currPg.enableBankTransfer),
        enableCards: false,
        enableNetbanking: false,
        bankAccountName: paymentGatewayConfig.bankAccountName !== undefined ? String(paymentGatewayConfig.bankAccountName).trim() : (currPg.bankAccountName || ''),
        bankAccountNumber: paymentGatewayConfig.bankAccountNumber !== undefined ? String(paymentGatewayConfig.bankAccountNumber).trim() : (currPg.bankAccountNumber || ''),
        bankIfsc: paymentGatewayConfig.bankIfsc !== undefined ? String(paymentGatewayConfig.bankIfsc).trim().toUpperCase() : (currPg.bankIfsc || ''),
        bankName: paymentGatewayConfig.bankName !== undefined ? String(paymentGatewayConfig.bankName).trim() : (currPg.bankName || ''),
      };
    }

    if (typeof req.body?.upiId === 'string') {
      owner.upiId = req.body.upiId.trim();
    }

    if (smsConfig && typeof smsConfig === 'object') {
      const currSms = owner.smsConfig || {};
      owner.smsConfig = {
        enabled: smsConfig.enabled !== undefined ? Boolean(smsConfig.enabled) : (currSms.enabled !== false),
        autoSendOnPayment: smsConfig.autoSendOnPayment !== undefined ? Boolean(smsConfig.autoSendOnPayment) : (currSms.autoSendOnPayment !== false),
        autoSendOnCredit: smsConfig.autoSendOnCredit !== undefined ? Boolean(smsConfig.autoSendOnCredit) : (currSms.autoSendOnCredit !== false),
      };
    }

    await owner.save();

    res.status(200).json({
      success: true,
      message: 'Payment & SMS preferences updated!',
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Send Test SMS using configured SMS provider (Primary Owner Only)
// @route   POST /api/auth/sms-test
const testSmsConfig = async (req, res, next) => {
  try {
    const targetPhone = (req.body?.phone || req.user.phone || '').trim();
    if (!targetPhone) {
      return res.status(400).json({
        success: false,
        message: 'Please provide a phone number to send the test SMS.',
      });
    }

    const { sendOwnerSMS } = require('../services/smsService');
    const storeName = req.user.storeName || 'AI Digital Khata';
    const result = await sendOwnerSMS({
      ownerId: req.user._id,
      to: targetPhone,
      message: `${storeName} (Khata AI): Test SMS verified! Automated payment & Udhaar SMS bills are ready.`,
      allowUnconfigured: false,
    });

    res.status(200).json({
      success: true,
      message: `Test SMS sent successfully via ${result.provider?.toUpperCase() || 'SMS Gateway'} to ${targetPhone}!`,
      data: result,
    });
  } catch (error) {
    res.status(400).json({
      success: false,
      message: error.message || 'Failed to send test SMS.',
    });
  }
};

module.exports = { 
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
};
