const DailyTimesheet = require('../models/DailyTimesheet');
const catchAsync = require('../utils/catchAsync');
const createHttpError = require('../utils/httpError');
const {
  assertEmployeeScope,
  getScopedEmployeeIds,
  resolveEmployeeForUser,
  startOfUtcDay,
} = require('../services/leaveAttendanceService');

const VALID_STATUSES = new Set(['DONE', 'IN_PROGRESS', 'NEED_HELP']);

const normalizeStatus = (status) => {
  const normalized = String(status || 'IN_PROGRESS').toUpperCase();
  return VALID_STATUSES.has(normalized) ? normalized : 'IN_PROGRESS';
};

const normalizeEntry = (entry) => {
  const title = String(entry?.title || '').trim();

  if (!title) {
    throw createHttpError(400, 'Every timesheet item needs a title');
  }

  return {
    title: title.slice(0, 180),
    description: String(entry?.description || '').trim().slice(0, 1200),
    status: normalizeStatus(entry?.status),
    helpNeededFrom: String(entry?.helpNeededFrom || '').trim().slice(0, 160),
  };
};

const normalizeEntries = (entries) => {
  if (!Array.isArray(entries)) {
    throw createHttpError(400, 'entries must be an array');
  }

  return entries.slice(0, 30).map(normalizeEntry);
};

const getTodayTimesheet = catchAsync(async (req, res) => {
  const employee = await resolveEmployeeForUser(req.user);
  const today = startOfUtcDay(new Date());
  const timesheet = await DailyTimesheet.findOne({ employeeId: employee._id, date: today }).populate(
    'employeeId',
    'firstName lastName employeeCode department designation'
  );

  res.status(200).json({
    success: true,
    data: timesheet || null,
  });
});

const upsertTodayTimesheet = catchAsync(async (req, res) => {
  const employee = await resolveEmployeeForUser(req.user);
  const today = startOfUtcDay(new Date());
  const entries = normalizeEntries(req.body.entries || []);
  const summary = String(req.body.summary || '').trim().slice(0, 1200);

  const timesheet = await DailyTimesheet.findOneAndUpdate(
    { employeeId: employee._id, date: today },
    {
      $set: {
        employeeId: employee._id,
        date: today,
        summary,
        entries,
        submittedAt: new Date(),
      },
    },
    {
      new: true,
      runValidators: true,
      upsert: true,
      setDefaultsOnInsert: true,
    }
  ).populate('employeeId', 'firstName lastName employeeCode department designation');

  res.status(200).json({
    success: true,
    data: timesheet,
  });
});

const listTimesheets = catchAsync(async (req, res) => {
  const scopedEmployeeIds = await getScopedEmployeeIds(req.user);
  const query = {
    employeeId: { $in: scopedEmployeeIds },
  };

  if (req.query.employee_id) {
    await assertEmployeeScope(req.user, req.query.employee_id);
    query.employeeId = req.query.employee_id;
  }

  if (req.query.date) {
    query.date = startOfUtcDay(new Date(req.query.date));
  }

  const limit = Math.min(Math.max(Number(req.query.limit) || 50, 1), 100);
  const timesheets = await DailyTimesheet.find(query)
    .populate('employeeId', 'firstName lastName employeeCode department designation')
    .sort({ date: -1, updatedAt: -1 })
    .limit(limit);

  res.status(200).json({
    success: true,
    count: timesheets.length,
    data: timesheets,
  });
});

module.exports = {
  getTodayTimesheet,
  listTimesheets,
  upsertTodayTimesheet,
};
