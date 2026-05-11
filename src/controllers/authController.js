const jwt = require('jsonwebtoken');

const User = require('../models/User');
const Employee = require('../models/Employee');
const catchAsync = require('../utils/catchAsync');
const createHttpError = require('../utils/httpError');
const { signAccessToken, signRefreshToken } = require('../services/tokenService');

const sanitizeUser = (user) => {
  if (!user) return null;
  return {
    _id: user._id,
    email: user.email,
    role: user.role,
    isActive: user.isActive,
    lastLogin: user.lastLogin,
    employeeId: user.employeeId,
    createdAt: user.createdAt,
    updatedAt: user.updatedAt,
  };
};

const login = catchAsync(async (req, res) => {
  const { email, password } = req.body;
  console.log('[auth/login] request for email:', email);
  if (!email || !password) {
    throw createHttpError(400, 'Please provide email and password');
  }

  const user = await User.findOne({ email: email.toLowerCase() })
    .select('+password +refreshToken')
    .populate({
      path: 'employeeId',
      populate: {
        path: 'customRole',
        select: 'roleName permissions',
      },
    });

  if (!user || !(await user.comparePassword(password))) {
    throw createHttpError(401, 'Invalid credentials');
  }

  if (!user.isActive) {
    throw createHttpError(401, 'Your account has been deactivated');
  }

  const token = signAccessToken(user._id);
  const refreshToken = signRefreshToken(user._id);

  user.lastLogin = new Date();
  user.refreshToken = refreshToken;
  await user.save();

  res.status(200).json({
    success: true,
    data: {
      user: sanitizeUser(user),
      employee: user.employeeId || null,
      token,
      refreshToken,
    },
  });
});

const register = catchAsync(async (req, res) => {
  const {
    email,
    password,
    role,
    firstName,
    lastName,
    department,
    designation,
    phoneNumber,
    customRole,
    dateOfBirth,
    dateOfJoining,
    gender,
    timezone,
    address,
    emergencyContact,
    manager,
  } = req.body;

  const exists = await User.findOne({ email: String(email).toLowerCase() });
  if (exists) {
    throw createHttpError(409, 'User with this email already exists');
  }

  const user = await User.create({
    email: String(email).toLowerCase(),
    password,
    role,
  });

  const employee = await Employee.create({
    userId: user._id,
    firstName,
    lastName,
    department,
    designation,
    phoneNumber,
    customRole: customRole || null,
    dateOfBirth: dateOfBirth || undefined,
    dateOfJoining: dateOfJoining || new Date(),
    gender: gender || undefined,
    timezone: timezone || undefined,
    address: address || undefined,
    emergencyContact: emergencyContact || undefined,
    manager: manager || undefined,
  });

  user.employeeId = employee._id;
  await user.save();

  const populatedUser = await User.findById(user._id).populate({
    path: 'employeeId',
    populate: {
      path: 'customRole',
      select: 'roleName permissions',
    },
  });

  res.status(201).json({
    success: true,
    data: {
      user: sanitizeUser(populatedUser),
      employee: populatedUser?.employeeId || employee,
    },
  });
});

const getMe = catchAsync(async (req, res) => {
  const user = await User.findById(req.user._id).populate({
    path: 'employeeId',
    populate: {
      path: 'customRole',
      select: 'roleName permissions',
    },
  });

  if (!user) {
    throw createHttpError(404, 'User not found');
  }

  res.status(200).json({
    success: true,
    data: {
      user: sanitizeUser(user),
      employee: user.employeeId || null,
    },
  });
});

const refreshToken = catchAsync(async (req, res) => {
  const incomingToken = req.body?.refreshToken || req.cookies?.refreshToken;
  if (!incomingToken) {
    throw createHttpError(401, 'Refresh token required');
  }

  let payload;
  try {
    payload = jwt.verify(incomingToken, process.env.JWT_REFRESH_SECRET);
  } catch {
    throw createHttpError(401, 'Invalid or expired refresh token');
  }

  const user = await User.findById(payload.id).select('+refreshToken').populate({
    path: 'employeeId',
    populate: {
      path: 'customRole',
      select: 'roleName permissions',
    },
  });

  if (!user || user.refreshToken !== incomingToken) {
    throw createHttpError(401, 'Invalid refresh token');
  }

  if (!user.isActive) {
    throw createHttpError(401, 'Your account has been deactivated');
  }

  const nextAccessToken = signAccessToken(user._id);
  const nextRefreshToken = signRefreshToken(user._id);
  user.refreshToken = nextRefreshToken;
  await user.save();

  res.status(200).json({
    success: true,
    data: {
      user: sanitizeUser(user),
      employee: user.employeeId || null,
      token: nextAccessToken,
      refreshToken: nextRefreshToken,
    },
  });
});

const logout = catchAsync(async (req, res) => {
  await User.findByIdAndUpdate(req.user._id, { $set: { refreshToken: null } });
  res.status(200).json({
    success: true,
    message: 'Logged out successfully',
  });
});

module.exports = {
  register,
  login,
  logout,
  getMe,
  refreshToken,
};
