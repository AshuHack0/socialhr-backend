const EmployeeShiftAssignment = require('../models/EmployeeShiftAssignment');
const Holiday = require('../models/Holiday');
const LeavePolicy = require('../models/LeavePolicy');
const LeaveType = require('../models/LeaveType');
const Shift = require('../models/Shift');
const catchAsync = require('../utils/catchAsync');
const createHttpError = require('../utils/httpError');

const listLeaveTypes = catchAsync(async (req, res) => {
  const query = {};

  if (!req.query.include_inactive) {
    query.isActive = true;
  }

  const leaveTypes = await LeaveType.find(query).sort({ name: 1 });

  res.status(200).json({
    success: true,
    data: leaveTypes,
  });
});

const createLeaveType = catchAsync(async (req, res) => {
  const leaveType = await LeaveType.create({
    ...req.body,
    createdBy: req.user._id,
  });

  res.status(201).json({
    success: true,
    data: leaveType,
  });
});

const updateLeaveType = catchAsync(async (req, res) => {
  const leaveType = await LeaveType.findByIdAndUpdate(req.params.id, req.body, {
    new: true,
    runValidators: true,
  });

  if (!leaveType) {
    throw createHttpError(404, 'Leave type not found');
  }

  res.status(200).json({
    success: true,
    data: leaveType,
  });
});

const deleteLeaveType = catchAsync(async (req, res) => {
  const leaveType = await LeaveType.findByIdAndUpdate(
    req.params.id,
    { isActive: false },
    { new: true, runValidators: true }
  );

  if (!leaveType) {
    throw createHttpError(404, 'Leave type not found');
  }

  res.status(200).json({
    success: true,
    data: leaveType,
  });
});

const listLeavePolicies = catchAsync(async (req, res) => {
  const policies = await LeavePolicy.find()
    .populate('roleId', 'roleName')
    .populate('leaveTypeId', 'name code')
    .sort({ createdAt: -1 });

  res.status(200).json({
    success: true,
    data: policies,
  });
});

const createLeavePolicy = catchAsync(async (req, res) => {
  const policy = await LeavePolicy.create(req.body);

  res.status(201).json({
    success: true,
    data: policy,
  });
});

const updateLeavePolicy = catchAsync(async (req, res) => {
  const policy = await LeavePolicy.findByIdAndUpdate(req.params.id, req.body, {
    new: true,
    runValidators: true,
  });

  if (!policy) {
    throw createHttpError(404, 'Leave policy not found');
  }

  res.status(200).json({
    success: true,
    data: policy,
  });
});

const deleteLeavePolicy = catchAsync(async (req, res) => {
  const policy = await LeavePolicy.findByIdAndDelete(req.params.id);

  if (!policy) {
    throw createHttpError(404, 'Leave policy not found');
  }

  res.status(200).json({
    success: true,
    message: 'Leave policy deleted',
  });
});

const listShifts = catchAsync(async (req, res) => {
  const query = {};

  if (!req.query.include_inactive) {
    query.isActive = true;
  }

  const shifts = await Shift.find(query).sort({ name: 1 });

  res.status(200).json({
    success: true,
    data: shifts,
  });
});

const createShift = catchAsync(async (req, res) => {
  const shift = await Shift.create(req.body);

  res.status(201).json({
    success: true,
    data: shift,
  });
});

const updateShift = catchAsync(async (req, res) => {
  const shift = await Shift.findByIdAndUpdate(req.params.id, req.body, {
    new: true,
    runValidators: true,
  });

  if (!shift) {
    throw createHttpError(404, 'Shift not found');
  }

  res.status(200).json({
    success: true,
    data: shift,
  });
});

const assignShift = catchAsync(async (req, res) => {
  const assignment = await EmployeeShiftAssignment.create({
    employeeId: req.params.id,
    shiftId: req.body.shiftId,
    effectiveFrom: req.body.effectiveFrom,
    effectiveTo: req.body.effectiveTo || null,
  });

  res.status(201).json({
    success: true,
    data: assignment,
  });
});

const listHolidays = catchAsync(async (req, res) => {
  const query = {};

  if (req.query.year) {
    const year = Number(req.query.year);
    query.date = {
      $gte: new Date(Date.UTC(year, 0, 1)),
      $lte: new Date(Date.UTC(year, 11, 31, 23, 59, 59, 999)),
    };
  }

  const holidays = await Holiday.find(query).sort({ date: 1 });

  res.status(200).json({
    success: true,
    data: holidays,
  });
});

const createHoliday = catchAsync(async (req, res) => {
  const holiday = await Holiday.create({
    ...req.body,
    createdBy: req.user._id,
  });

  res.status(201).json({
    success: true,
    data: holiday,
  });
});

const updateHoliday = catchAsync(async (req, res) => {
  const holiday = await Holiday.findByIdAndUpdate(req.params.id, req.body, {
    new: true,
    runValidators: true,
  });

  if (!holiday) {
    throw createHttpError(404, 'Holiday not found');
  }

  res.status(200).json({
    success: true,
    data: holiday,
  });
});

const deleteHoliday = catchAsync(async (req, res) => {
  const holiday = await Holiday.findByIdAndDelete(req.params.id);

  if (!holiday) {
    throw createHttpError(404, 'Holiday not found');
  }

  res.status(200).json({
    success: true,
    message: 'Holiday deleted',
  });
});

module.exports = {
  assignShift,
  createHoliday,
  createLeavePolicy,
  createLeaveType,
  createShift,
  deleteHoliday,
  deleteLeavePolicy,
  deleteLeaveType,
  listHolidays,
  listLeavePolicies,
  listLeaveTypes,
  listShifts,
  updateHoliday,
  updateLeavePolicy,
  updateLeaveType,
  updateShift,
};
