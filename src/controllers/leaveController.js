const EmployeeLeaveBalance = require('../models/EmployeeLeaveBalance');
const Leave = require('../models/Leave');
const LeaveBalanceTransaction = require('../models/LeaveBalanceTransaction');
const LeaveRequestLog = require('../models/LeaveRequestLog');
const LeaveType = require('../models/LeaveType');
const catchAsync = require('../utils/catchAsync');
const createHttpError = require('../utils/httpError');
const {
  ACTIVE_LEAVE_STATUSES,
  adjustLeaveBalance,
  applyLeave,
  approveLeave,
  assertEmployeeScope,
  cancelLeave,
  getCurrentYear,
  getScopedEmployeeIds,
  rejectLeave,
  resolveEmployeeForUser,
  submitLeaveForReview,
} = require('../services/leaveAttendanceService');

const parsePagination = (req) => ({
  page: Math.max(Number(req.query.page) || 1, 1),
  limit: Math.min(Math.max(Number(req.query.limit) || 10, 1), 100),
});

const listLeaveRequests = catchAsync(async (req, res) => {
  const scopedEmployeeIds = await getScopedEmployeeIds(req.user);
  const query = {
    deletedAt: null,
    employeeId: { $in: scopedEmployeeIds },
  };

  if (req.query.status) {
    query.status = req.query.status;
  }

  if (req.query.employee_id) {
    await assertEmployeeScope(req.user, req.query.employee_id);
    query.employeeId = req.query.employee_id;
  }

  if (req.query.leave_type_id) {
    query.leaveTypeId = req.query.leave_type_id;
  }

  if (req.query.start_date || req.query.end_date) {
    query.$and = [];

    if (req.query.start_date) {
      query.$and.push({ endDate: { $gte: new Date(req.query.start_date) } });
    }

    if (req.query.end_date) {
      query.$and.push({ startDate: { $lte: new Date(req.query.end_date) } });
    }

    if (!query.$and.length) {
      delete query.$and;
    }
  }

  const { page, limit } = parsePagination(req);
  const skip = (page - 1) * limit;
  const [total, requests] = await Promise.all([
    Leave.countDocuments(query),
    Leave.find(query)
      .populate('employeeId', 'firstName lastName employeeCode department userId')
      .populate('leaveTypeId')
      .populate('reviewedBy', 'email role')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit),
  ]);

  res.status(200).json({
    success: true,
    data: requests,
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit) || 1,
    },
  });
});

const getLeaveRequest = catchAsync(async (req, res) => {
  const leaveRequest = await Leave.findById(req.params.id)
    .populate({
      path: 'employeeId',
      populate: {
        path: 'userId',
        select: 'email role',
      },
    })
    .populate('leaveTypeId')
    .populate('reviewedBy', 'email role');

  if (!leaveRequest || leaveRequest.deletedAt) {
    throw createHttpError(404, 'Leave request not found');
  }

  await assertEmployeeScope(req.user, leaveRequest.employeeId._id);

  const logs = await LeaveRequestLog.find({ leaveRequestId: leaveRequest._id })
    .populate('performedBy', 'email role')
    .sort({ timestamp: 1 });

  res.status(200).json({
    success: true,
    data: {
      ...leaveRequest.toJSON(),
      timeline: logs,
    },
  });
});

const createLeaveRequest = catchAsync(async (req, res) => {
  const currentEmployee = await resolveEmployeeForUser(req.user);
  const leaveRequest = await applyLeave(currentEmployee._id, req.body, req.user);
  const populatedLeaveRequest = await Leave.findById(leaveRequest._id)
    .populate('employeeId', 'firstName lastName employeeCode department')
    .populate('leaveTypeId');

  res.status(201).json({
    success: true,
    data: populatedLeaveRequest,
  });
});

const submitLeaveRequest = catchAsync(async (req, res) => {
  const leaveRequest = await submitLeaveForReview(req.params.id, req.user, req.body.note || null);

  res.status(200).json({
    success: true,
    data: leaveRequest,
  });
});

const approveLeaveRequest = catchAsync(async (req, res) => {
  const leaveRequest = await approveLeave(req.params.id, req.user, req.body.note || null);

  res.status(200).json({
    success: true,
    data: leaveRequest,
  });
});

const rejectLeaveRequest = catchAsync(async (req, res) => {
  const leaveRequest = await rejectLeave(req.params.id, req.user, req.body.note);

  res.status(200).json({
    success: true,
    data: leaveRequest,
  });
});

const cancelLeaveRequest = catchAsync(async (req, res) => {
  const leaveRequest = await cancelLeave(req.params.id, req.user, req.body.note || null, 'cancel');

  res.status(200).json({
    success: true,
    data: leaveRequest,
  });
});

const withdrawLeaveRequest = catchAsync(async (req, res) => {
  const leaveRequest = await cancelLeave(req.params.id, req.user, req.body.note || null, 'withdraw');

  res.status(200).json({
    success: true,
    data: leaveRequest,
  });
});

const uploadLeaveDocument = catchAsync(async (req, res) => {
  const leaveRequest = await Leave.findById(req.params.id).populate('employeeId', 'userId');

  if (!leaveRequest || leaveRequest.deletedAt) {
    throw createHttpError(404, 'Leave request not found');
  }

  await assertEmployeeScope(req.user, leaveRequest.employeeId._id || leaveRequest.employeeId);

  const documentUrl =
    req.body.documentUrl ||
    (req.file ? `upload://${Date.now()}-${req.file.originalname}` : null);

  if (!documentUrl) {
    throw createHttpError(400, 'Document upload is required');
  }

  leaveRequest.documentUrl = documentUrl;
  leaveRequest.requiresAdditionalDocument = false;
  leaveRequest.additionalDocumentNote = null;
  await leaveRequest.save();

  await LeaveRequestLog.create({
    leaveRequestId: leaveRequest._id,
    action: 'DOCUMENT_UPLOADED',
    performedBy: req.user._id,
    newStatus: leaveRequest.status,
    timestamp: new Date(),
  });

  res.status(200).json({
    success: true,
    data: leaveRequest,
  });
});

const getLeaveBalances = catchAsync(async (req, res) => {
  await assertEmployeeScope(req.user, req.params.id);
  const year = Number(req.query.year) || getCurrentYear();
  const balances = await EmployeeLeaveBalance.find({
    employeeId: req.params.id,
    year,
    deletedAt: null,
  }).populate('leaveTypeId');

  const activeLeaveTypes = await LeaveType.find({ isActive: true }).sort({ name: 1 });
  const data = activeLeaveTypes.map((leaveType) => {
    const balance = balances.find((item) => item.leaveTypeId?._id?.toString() === leaveType._id.toString());

    return {
      leaveType,
      entitledDays: balance?.entitledDays || 0,
      usedDays: balance?.usedDays || 0,
      pendingDays: balance?.pendingDays || 0,
      carriedForwardDays: balance?.carriedForwardDays || 0,
      adjustedDays: balance?.adjustedDays || 0,
      availableDays: balance?.availableDays || 0,
      year,
    };
  });

  res.status(200).json({
    success: true,
    data,
  });
});

const getLeaveBalanceHistory = catchAsync(async (req, res) => {
  await assertEmployeeScope(req.user, req.params.id);
  const { page, limit } = parsePagination(req);
  const skip = (page - 1) * limit;
  const query = { employeeId: req.params.id };

  if (req.query.year) {
    query.year = Number(req.query.year);
  }

  const [total, transactions] = await Promise.all([
    LeaveBalanceTransaction.countDocuments(query),
    LeaveBalanceTransaction.find(query)
      .populate('leaveTypeId')
      .populate('performedBy', 'email role')
      .populate('referenceId')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit),
  ]);

  res.status(200).json({
    success: true,
    data: transactions,
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit) || 1,
    },
  });
});

const adjustEmployeeLeaveBalance = catchAsync(async (req, res) => {
  await assertEmployeeScope(req.user, req.params.id);
  const balance = await adjustLeaveBalance({
    employeeId: req.params.id,
    leaveTypeId: req.body.leaveTypeId,
    year: Number(req.body.year) || getCurrentYear(),
    days: Number(req.body.days),
    reason: req.body.reason,
    performedBy: req.user._id,
  });

  res.status(200).json({
    success: true,
    data: balance,
  });
});

const getLegacyLeaves = catchAsync(async (req, res) => {
  req.query.employee_id = req.query.employeeId || req.query.employee_id;
  req.query.leave_type_id = req.query.leaveTypeId || req.query.leave_type_id;
  return listLeaveRequests(req, res);
});

const createLegacyLeave = catchAsync(async (req, res) => {
  const leaveType = await LeaveType.findOne({ code: String(req.body.leaveType || '').toUpperCase() });

  if (!leaveType) {
    throw createHttpError(400, 'Map the requested legacy leave type to an active leave type first');
  }

  req.body.leaveTypeId = leaveType._id;
  req.body.session = req.body.session || 'FULL_DAY';
  return createLeaveRequest(req, res);
});

const approveLegacyLeave = catchAsync(async (req, res) => approveLeaveRequest(req, res));
const rejectLegacyLeave = catchAsync(async (req, res) => {
  req.body.note = req.body.note || req.body.rejectionReason;
  return rejectLeaveRequest(req, res);
});

module.exports = {
  ACTIVE_LEAVE_STATUSES,
  adjustEmployeeLeaveBalance,
  approveLegacyLeave,
  approveLeaveRequest,
  cancelLeaveRequest,
  createLegacyLeave,
  createLeaveRequest,
  getLegacyLeaves,
  getLeaveBalanceHistory,
  getLeaveBalances,
  getLeaveRequest,
  listLeaveRequests,
  rejectLegacyLeave,
  rejectLeaveRequest,
  submitLeaveRequest,
  uploadLeaveDocument,
  withdrawLeaveRequest,
};
