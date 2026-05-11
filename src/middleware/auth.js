const jwt = require('jsonwebtoken');

const User = require('../models/User');
const createHttpError = require('../utils/httpError');

const isJwtAuthError = (error) =>
  ['JsonWebTokenError', 'TokenExpiredError', 'NotBeforeError'].includes(error?.name);

const extractToken = (req) => {
  if (req.headers.authorization && req.headers.authorization.startsWith('Bearer ')) {
    return req.headers.authorization.split(' ')[1];
  }

  if (req.cookies && req.cookies.token) {
    return req.cookies.token;
  }

  return null;
};

const resolveUser = async (token) => {
  const decoded = jwt.verify(token, process.env.JWT_SECRET);
  const user = await User.findById(decoded.id)
    .select('-refreshToken')
    .populate({
      path: 'employeeId',
      populate: {
        path: 'customRole',
        select: 'roleName permissions',
      },
    });

  if (!user) {
    throw createHttpError(401, 'User not found');
  }

  if (!user.isActive) {
    throw createHttpError(401, 'User account is deactivated');
  }

  return user;
};

const protect = async (req, res, next) => {
  try {
    const token = extractToken(req);

    if (!token) {
      return next(createHttpError(401, 'Not authorized to access this route'));
    }

    req.user = await resolveUser(token);
    next();
  } catch (error) {
    if (isJwtAuthError(error)) {
      return next(createHttpError(401, 'Token is invalid or expired'));
    }

    next(error);
  }
};

const optionalAuth = async (req, res, next) => {
  try {
    const token = extractToken(req);
    if (!token) {
      return next();
    }

    req.user = await resolveUser(token);
    next();
  } catch (error) {
    next();
  }
};

module.exports = {
  optionalAuth,
  protect,
};
