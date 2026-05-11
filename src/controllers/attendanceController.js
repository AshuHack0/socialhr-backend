const Attendance = require('../models/Attendance');
const Employee = require('../models/Employee');
const catchAsync = require('../utils/catchAsync');
const createHttpError = require('../utils/httpError');
const { emitToUser } = require('../services/socketService');
const {
  addManualSessionToRecord,
  assertEmployeeScope,
  checkIn,
  checkOut,
  clockInSession,
  clockOutSession,
  getTodayAttendance,
  getScopedEmployeeIds,
  pauseCurrentSession,
  startOfUtcDay,
} = require('../services/leaveAttendanceService');

const parsePagination = (req) => ({
  page: Math.max(Number(req.query.page) || 1, 1),
  limit: Math.min(Math.max(Number(req.query.limit) || 15, 1), 100),
});

const emitAttendanceUpdate = (req, attendance, action) => {
  const attendancePayload = typeof attendance?.toJSON === 'function' ? attendance.toJSON() : attendance;

  emitToUser(req.user._id, 'attendance:updated', {
    action,
    attendanceId: attendancePayload?._id || null,
    attendance: attendancePayload,
  });
};

// ── Legacy endpoints (kept for backward compatibility) ────────────────────────

const checkInAttendance = catchAsync(async (req, res) => {
  const attendance = await checkIn(req.user, {
    location: req.body.location,
    note: req.body.note,
    ip: req.ip,
  });
  emitAttendanceUpdate(req, attendance, 'check-in');

  res.status(200).json({
    success: true,
    data: attendance,
  });
});

const checkOutAttendance = catchAsync(async (req, res) => {
  const attendance = await checkOut(req.user);
  emitAttendanceUpdate(req, attendance, 'check-out');

  res.status(200).json({
    success: true,
    data: attendance,
  });
});

// ── Session-based endpoints ────────────────────────────────────────────────────

/**
 * GET /attendance/today
 * Returns today's attendance record (with sessions) for the calling user.
 */
const getTodayAttendanceStatus = catchAsync(async (req, res) => {
  const attendance = await getTodayAttendance(req.user);
  res.status(200).json({ success: true, data: attendance || null });
});

/**
 * POST /attendance/session/start
 * Clock In or Resume — starts a new work session for today.
 */
const startAttendanceSession = catchAsync(async (req, res) => {
  const attendance = await clockInSession(req.user, {
    location: req.body.location,
    note: req.body.note,
    ip: req.ip,
  });
  emitAttendanceUpdate(req, attendance, 'session-start');
  res.status(200).json({ success: true, data: attendance });
});

/**
 * POST /attendance/session/pause
 * Pause — closes the active session without completing the day.
 */
const pauseAttendanceSession = catchAsync(async (req, res) => {
  const body = req.body || {};
  const attendance = await pauseCurrentSession(req.user, {
    stopReason: body.stopReason,
    stopSource: body.stopSource,
  });
  emitAttendanceUpdate(req, attendance, 'session-pause');
  res.status(200).json({ success: true, data: attendance });
});

/**
 * POST /attendance/session/stop
 * Clock Out — closes any open session and marks the day as completed.
 */
const stopAttendanceSession = catchAsync(async (req, res) => {
  const body = req.body || {};
  const attendance = await clockOutSession(req.user, {
    stopReason: body.stopReason,
    stopSource: body.stopSource,
  });
  emitAttendanceUpdate(req, attendance, 'session-stop');
  res.status(200).json({ success: true, data: attendance });
});

/**
 * POST /attendance/:id/session/manual
 * Manually inserts a session block into an existing attendance record.
 * Requires attendance.manual permission.
 */
const addManualSession = catchAsync(async (req, res) => {
  if (!req.body.reason) {
    throw createHttpError(400, 'Manual session reason is required');
  }

  const attendance = await addManualSessionToRecord(req.user, req.params.id, {
    startTime: req.body.start_time,
    endTime: req.body.end_time,
    reason: req.body.reason,
  });
  emitAttendanceUpdate(req, attendance, 'manual-session');
  res.status(200).json({ success: true, data: attendance });
});

// ── Shared list + manual-correction endpoints ─────────────────────────────────

const listAttendance = catchAsync(async (req, res) => {
  const scopedEmployeeIds = await getScopedEmployeeIds(req.user);
  const query = {
    employeeId: { $in: scopedEmployeeIds },
  };

  if (req.query.employee_id) {
    await assertEmployeeScope(req.user, req.query.employee_id);
    query.employeeId = req.query.employee_id;
  }

  if (req.query.status) {
    query.status = req.query.status;
  }

  if (req.query.start_date || req.query.end_date) {
    query.date = {};

    if (req.query.start_date) {
      query.date.$gte = startOfUtcDay(new Date(req.query.start_date));
    }

    if (req.query.end_date) {
      query.date.$lte = startOfUtcDay(new Date(req.query.end_date));
    }
  }

  const { page, limit } = parsePagination(req);
  const skip = (page - 1) * limit;
  const [total, records] = await Promise.all([
    Attendance.countDocuments(query),
    Attendance.find(query)
      .populate('employeeId', 'firstName lastName employeeCode department')
      .populate('shiftId')
      .populate('manualEntryBy', 'email role')
      .sort({ date: -1 })
      .skip(skip)
      .limit(limit),
  ]);

  res.status(200).json({
    success: true,
    data: records,
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit) || 1,
    },
  });
});

const updateAttendanceManually = catchAsync(async (req, res) => {
  const attendance = await Attendance.findById(req.params.id);

  if (!attendance) {
    throw createHttpError(404, 'Attendance record not found');
  }

  await assertEmployeeScope(req.user, attendance.employeeId);

  if (!req.body.reason) {
    throw createHttpError(400, 'Manual correction reason is required');
  }

  if (req.body.check_in_time) {
    attendance.checkInTime = new Date(req.body.check_in_time);
  }

  if (req.body.check_out_time) {
    attendance.checkOutTime = new Date(req.body.check_out_time);
  }

  if (req.body.status) {
    attendance.status = req.body.status;
  }

  if (typeof req.body.note !== 'undefined') {
    attendance.note = req.body.note;
  }

  attendance.isManualEntry = true;
  attendance.manualEntryBy = req.user._id;
  attendance.manualEntryReason = req.body.reason;
  await attendance.save();
  emitAttendanceUpdate(req, attendance, 'manual-update');

  res.status(200).json({
    success: true,
    data: attendance,
  });
});

const getAttendanceSummaryForEmployee = catchAsync(async (req, res) => {
  await assertEmployeeScope(req.user, req.params.id);
  const employee = await Employee.findById(req.params.id).select('firstName lastName employeeCode department');

  if (!employee) {
    throw createHttpError(404, 'Employee not found');
  }

  const startDate = startOfUtcDay(new Date(req.query.start_date || new Date()));
  const endDate = startOfUtcDay(new Date(req.query.end_date || new Date()));
  const records = await Attendance.find({
    employeeId: employee._id,
    date: { $gte: startDate, $lte: endDate },
  }).sort({ date: 1 });

  res.status(200).json({
    success: true,
    data: {
      employee,
      records,
    },
  });
});

module.exports = {
  addManualSession,
  checkInAttendance,
  checkOutAttendance,
  getAttendanceSummaryForEmployee,
  getTodayAttendanceStatus,
  listAttendance,
  pauseAttendanceSession,
  startAttendanceSession,
  stopAttendanceSession,
  updateAttendanceManually,
};
