const AppError = require('../utils/AppError');
const asyncHandler = require('../utils/asyncHandler');
const { verifyToken } = require('../utils/jwt');
const { User } = require('../models/User');

/**
 * Verifies the Bearer JWT and attaches the authenticated user document to req.user.
 * Identity and role are always loaded from the verified token / database, never req.body.
 */
const protect = asyncHandler(async (req, _res, next) => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    throw new AppError('Authentication required. Please provide a valid Bearer token.', 401);
  }

  const token = authHeader.slice(7).trim();
  if (!token) {
    throw new AppError('Authentication token is missing.', 401);
  }

  const decoded = verifyToken(token);
  if (!decoded || !decoded.sub) {
    throw new AppError('Invalid authentication token payload.', 401);
  }

  const user = await User.findById(decoded.sub);
  if (!user) {
    throw new AppError('The account associated with this token no longer exists.', 401);
  }

  req.user = user;
  next();
});

const authorizeRoles = (...allowedRoles) => (req, _res, next) => {
  if (!req.user) {
    return next(new AppError('Authentication required.', 401));
  }

  if (!allowedRoles.includes(req.user.role)) {
    return next(new AppError('Access denied. Insufficient permissions for this resource.', 403));
  }

  return next();
};

const requireAdmin = authorizeRoles('admin');

/**
 * Attaches req.user when a valid Bearer JWT is present, or continues as a guest otherwise.
 */
const optionalProtect = asyncHandler(async (req, _res, next) => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return next();
  }

  const token = authHeader.slice(7).trim();
  if (!token) {
    return next();
  }

  try {
    const decoded = verifyToken(token);
    if (decoded && decoded.sub) {
      const user = await User.findById(decoded.sub);
      if (user) {
        req.user = user;
      }
    }
  } catch {
    // Ignore invalid/expired optional tokens for public seat viewing
  }

  return next();
});

module.exports = {
  protect,
  authorizeRoles,
  requireAdmin,
  optionalProtect,
};

