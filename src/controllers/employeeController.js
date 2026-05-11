const Employee = require('../models/Employee');
const Role = require('../models/role.model');
const User = require('../models/User');
const catchAsync = require('../utils/catchAsync');
const createHttpError = require('../utils/httpError');
const { assertEmployeeScope } = require('../services/leaveAttendanceService');
const { getLiveTrackerByUserId } = require('../services/socketService');

const getEmployeeOwnerId = (employee) => {
  if (!employee.userId) {
    return null;
  }

  return employee.userId._id ? employee.userId._id.toString() : employee.userId.toString();
};

const resolveCustomRole = async (customRoleId) => {
  if (typeof customRoleId === 'undefined') {
    return undefined;
  }

  if (customRoleId === null || customRoleId === '') {
    return null;
  }

  const role = await Role.findById(customRoleId);

  if (!role) {
    throw createHttpError(404, 'Assigned role not found');
  }

  return role._id;
};

const getAllEmployees = catchAsync(async (req, res) => {
  const { department, isActive, search, page = 1, limit = 12 } = req.query;
  const query = {};

  if (department) {
    query.department = department;
  }

  if (typeof isActive !== 'undefined') {
    query.isActive = isActive === 'true';
  }

  if (search) {
    const matchingRoles = await Role.find({
      roleName: { $regex: search, $options: 'i' },
    }).select('_id');

    query.$or = [
      { firstName: { $regex: search, $options: 'i' } },
      { lastName: { $regex: search, $options: 'i' } },
      { employeeCode: { $regex: search, $options: 'i' } },
      { designation: { $regex: search, $options: 'i' } },
      ...(matchingRoles.length ? [{ customRole: { $in: matchingRoles.map((role) => role._id) } }] : []),
    ];
  }

  const safeLimit = Math.min(Number(limit) || 12, 100);
  const safePage = Math.max(Number(page) || 1, 1);
  const skip = (safePage - 1) * safeLimit;

  const [employees, total] = await Promise.all([
    Employee.find(query)
      .populate('userId', 'email role isActive')
      .populate('manager', 'firstName lastName employeeCode')
      .populate('customRole', 'roleName permissions')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(safeLimit),
    Employee.countDocuments(query),
  ]);

  res.status(200).json({
    success: true,
    count: employees.length,
    total,
    page: safePage,
    pages: Math.ceil(total / safeLimit),
    data: employees,
  });
});

const getEmployeeLiveStatus = catchAsync(async (req, res) => {
  await assertEmployeeScope(req.user, req.params.id);

  const employee = await Employee.findById(req.params.id).select('userId firstName lastName employeeCode');

  if (!employee) {
    throw createHttpError(404, 'Employee not found');
  }

  const userId = employee.userId;
  const desktop = userId ? getLiveTrackerByUserId(userId) : { connected: false, tracker: null };

  res.status(200).json({
    success: true,
    data: {
      serverTime: new Date().toISOString(),
      desktop,
    },
  });
});

const getEmployee = catchAsync(async (req, res) => {
  const employee = await Employee.findById(req.params.id)
    .populate('userId', 'email role isActive')
    .populate('manager', 'firstName lastName employeeCode designation')
    .populate('customRole', 'roleName permissions')
    .populate('documents');

  if (!employee) {
    throw createHttpError(404, 'Employee not found');
  }

  const isOwnProfile = getEmployeeOwnerId(employee) === req.user._id.toString();
  const canViewAnyProfile = ['superadmin', 'admin', 'hr', 'marketing', 'developer'].includes(req.user.role);

  if (!isOwnProfile && !canViewAnyProfile) {
    throw createHttpError(403, 'Not authorized to view this employee');
  }

  res.status(200).json({
    success: true,
    data: employee,
  });
});

const createEmployee = catchAsync(async (req, res) => {
  const { userId, ...employeeData } = req.body;

  const user = await User.findById(userId);
  if (!user) {
    throw createHttpError(404, 'User not found');
  }

  const existingEmployee = await Employee.findOne({ userId });
  if (existingEmployee) {
    throw createHttpError(400, 'Employee profile already exists for this user');
  }

  const customRole = await resolveCustomRole(employeeData.customRole);

  const employee = await Employee.create({
    userId,
    ...employeeData,
    ...(typeof customRole !== 'undefined' ? { customRole } : {}),
    dateOfJoining: employeeData.dateOfJoining || new Date(),
  });

  user.employeeId = employee._id;
  await user.save();

  const populatedEmployee = await Employee.findById(employee._id)
    .populate('userId', 'email role isActive')
    .populate('manager', 'firstName lastName employeeCode')
    .populate('customRole', 'roleName permissions');

  res.status(201).json({
    success: true,
    data: populatedEmployee,
  });
});

const updateEmployee = catchAsync(async (req, res) => {
  let employee = await Employee.findById(req.params.id);

  if (!employee) {
    throw createHttpError(404, 'Employee not found');
  }

  const isOwnProfile = employee.userId.toString() === req.user._id.toString();
  const isPrivileged = ['superadmin', 'admin', 'hr'].includes(req.user.role);

  if (!isOwnProfile && !isPrivileged) {
    throw createHttpError(403, 'Not authorized to update this employee');
  }

  const updates = { ...req.body };

  if (isOwnProfile && !isPrivileged) {
    const allowedFields = ['phoneNumber', 'address', 'emergencyContact', 'profilePicture'];
    Object.keys(updates).forEach((key) => {
      if (!allowedFields.includes(key)) {
        delete updates[key];
      }
    });
  }

  if (isPrivileged && Object.prototype.hasOwnProperty.call(updates, 'customRole')) {
    updates.customRole = await resolveCustomRole(updates.customRole);
  } else {
    delete updates.customRole;
  }

  employee = await Employee.findByIdAndUpdate(req.params.id, updates, {
    new: true,
    runValidators: true,
  })
    .populate('userId', 'email role isActive')
    .populate('manager', 'firstName lastName employeeCode')
    .populate('customRole', 'roleName permissions');

  res.status(200).json({
    success: true,
    data: employee,
  });
});

const deleteEmployee = catchAsync(async (req, res) => {
  const employee = await Employee.findById(req.params.id);

  if (!employee) {
    throw createHttpError(404, 'Employee not found');
  }

  employee.isActive = false;
  await employee.save();

  await User.findByIdAndUpdate(employee.userId, { isActive: false });

  res.status(200).json({
    success: true,
    message: 'Employee deactivated successfully',
  });
});

module.exports = {
  createEmployee,
  deleteEmployee,
  getAllEmployees,
  getEmployee,
  getEmployeeLiveStatus,
  updateEmployee,
};
