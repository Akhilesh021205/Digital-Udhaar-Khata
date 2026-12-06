const jwt = require('jsonwebtoken');
const User = require('../models/User');

const protect = async (req, res, next) => {
  let token;

  if (
    req.headers.authorization &&
    req.headers.authorization.startsWith('Bearer')
  ) {
    token = req.headers.authorization.split(' ')[1];
  }

  if (!token) {
    return res.status(401).json({
      success: false,
      message: 'Not authorized — no token provided',
    });
  }

  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    req.user = await User.findById(decoded.id);

    if (!req.user) {
      return res.status(401).json({
        success: false,
        message: 'Not authorized — user not found',
      });
    }

    // Verify token version matches user's current session version
    const tokenVersion = decoded.tokenVersion || 0;
    if (tokenVersion !== req.user.tokenVersion) {
      return res.status(401).json({
        success: false,
        message: 'Session expired. Please login again.',
      });
    }

    // Scope shop operations to the primary shopOwner if logged in as a Family/Staff member
    req.actor = req.user;
    req.shopOwnerId = req.user.shopOwner || req.user._id;

    next();
  } catch (error) {
    return res.status(401).json({
      success: false,
      message: 'Not authorized — invalid token',
    });
  }
};

/**
 * Granular permission check for Family Khata / Staff users.
 * Primary shop owners (shopOwner == null) always have full access.
 */
const requirePermission = (permKey) => (req, res, next) => {
  if (!req.user) {
    return res.status(401).json({ success: false, message: 'Not authorized' });
  }
  if (!req.user.shopOwner) {
    return next(); // Primary owner has all permissions
  }
  if (req.user.permissions && req.user.permissions[permKey]) {
    return next();
  }
  return res.status(403).json({
    success: false,
    message: `Access Denied: Your Family/Staff role does not have '${permKey}' permission.`,
  });
};

/**
 * Allows access if the user has ANY of the specified permission keys (or is Primary Owner).
 */
const requireAnyPermission = (...permKeys) => (req, res, next) => {
  if (!req.user) {
    return res.status(401).json({ success: false, message: 'Not authorized' });
  }
  if (!req.user.shopOwner) {
    return next();
  }
  if (req.user.permissions && permKeys.some((k) => Boolean(req.user.permissions[k]))) {
    return next();
  }
  return res.status(403).json({
    success: false,
    message: `Access Denied: Missing required permission (${permKeys.join(' or ')}).`,
  });
};

/**
 * Restricts an endpoint exclusively to the Primary Shop Owner (blocks all Family/Staff accounts).
 */
const requirePrimaryOwner = (req, res, next) => {
  if (!req.user) {
    return res.status(401).json({ success: false, message: 'Not authorized' });
  }
  if (req.user.shopOwner) {
    return res.status(403).json({
      success: false,
      message: 'Access Denied: Only the Primary Shop Owner can access this feature.',
    });
  }
  next();
};

module.exports = { protect, requirePermission, requireAnyPermission, requirePrimaryOwner };
