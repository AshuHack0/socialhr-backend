const { hasPermission } = require('../config/roles');
const createHttpError = require('../utils/httpError');

const checkPermission = (permission) => (req, res, next) => {
  if (!req.user) {
    return next(createHttpError(401, 'Not authenticated'));
  }

  if (!hasPermission(req.user, permission)) {
    return next(createHttpError(403, 'Forbidden: insufficient permissions'));
  }

  next();
};

const checkRole = (...roles) => (req, res, next) => {
  if (!req.user) {
    return next(createHttpError(401, 'Not authenticated'));
  }

  if (!roles.includes(req.user.role)) {
    return next(createHttpError(403, `Access denied. Required role: ${roles.join(', ')}`));
  }

  next();
};

module.exports = {
  checkPermission,
  checkRole,
};
