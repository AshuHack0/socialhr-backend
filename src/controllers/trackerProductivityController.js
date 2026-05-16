const TrackerProductivityBucket = require('../models/TrackerProductivityBucket');
const { getTrackerProductivitySettings } = require('./trackerSettingsController');
const { assertEmployeeScope, resolveEmployeeForUser } = require('../services/leaveAttendanceService');
const catchAsync = require('../utils/catchAsync');
const createHttpError = require('../utils/httpError');

const parseDateParam = (value, endOfDay = false) => {
  if (!value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  if (endOfDay) {
    date.setHours(23, 59, 59, 999);
  } else {
    date.setHours(0, 0, 0, 0);
  }
  return date;
};

const computeScores = ({ activeSeconds, trackedSeconds, mouseEvents, keyboardEvents }) => {
  const safeTracked = Math.max(Number(trackedSeconds) || 0, 0);
  const safeActive = Math.min(Math.max(Number(activeSeconds) || 0, 0), safeTracked);
  const activityPercent =
    safeTracked > 0 ? Math.min(100, Math.round((safeActive / safeTracked) * 100)) : 0;

  const activeMinutes = Math.max(safeActive / 60, 1 / 60);
  const eventsPerMinute = (Math.max(Number(mouseEvents) || 0, 0) + Math.max(Number(keyboardEvents) || 0, 0)) / activeMinutes;
  const engagementScore = Math.min(100, Math.round((eventsPerMinute / 100) * 100));
  const productivityScore = Math.round(activityPercent * 0.65 + engagementScore * 0.35);

  return {
    activityPercent,
    engagementScore,
    productivityScore,
  };
};

const upsertProductivityBucket = catchAsync(async (req, res) => {
  const policy = await getTrackerProductivitySettings();
  if (!policy.enabled) {
    throw createHttpError(403, 'Productivity tracking is disabled by HR policy');
  }

  const employee = await resolveEmployeeForUser(req.user);
  const periodStart = new Date(req.body.periodStart);
  const periodEnd = new Date(req.body.periodEnd);
  if (Number.isNaN(periodStart.getTime()) || Number.isNaN(periodEnd.getTime())) {
    throw createHttpError(400, 'Valid periodStart and periodEnd are required');
  }
  if (periodEnd <= periodStart) {
    throw createHttpError(400, 'periodEnd must be after periodStart');
  }

  const trackedSeconds = Math.min(Math.max(Number(req.body.trackedSeconds) || 0, 0), 3600);
  const activeSeconds = Math.min(Math.max(Number(req.body.activeSeconds) || 0, 0), trackedSeconds);
  const mouseEvents = Math.min(Math.max(Number(req.body.mouseEvents) || 0, 0), 50000);
  const keyboardEvents = Math.min(Math.max(Number(req.body.keyboardEvents) || 0, 0), 50000);

  const scores = computeScores({
    activeSeconds,
    trackedSeconds,
    mouseEvents,
    keyboardEvents,
  });

  const bucket = await TrackerProductivityBucket.findOneAndUpdate(
    { employeeId: employee._id, periodStart },
    {
      $set: {
        userId: req.user._id,
        attendanceId: req.body.attendanceId || null,
        sessionId: String(req.body.sessionId || '').trim().slice(0, 120) || null,
        deviceId: String(req.body.deviceId || '').trim().slice(0, 120) || null,
        periodEnd,
        mouseEvents,
        keyboardEvents,
        activeSeconds,
        trackedSeconds,
        ...scores,
      },
    },
    { upsert: true, new: true, setDefaultsOnInsert: true }
  );

  res.status(201).json({
    success: true,
    data: bucket,
  });
});

const aggregateDaily = (buckets) => {
  const byDay = new Map();

  buckets.forEach((bucket) => {
    const dayKey = bucket.periodStart.toISOString().slice(0, 10);
    const entry = byDay.get(dayKey) || {
      date: dayKey,
      mouseEvents: 0,
      keyboardEvents: 0,
      activeSeconds: 0,
      trackedSeconds: 0,
      bucketCount: 0,
    };
    entry.mouseEvents += bucket.mouseEvents || 0;
    entry.keyboardEvents += bucket.keyboardEvents || 0;
    entry.activeSeconds += bucket.activeSeconds || 0;
    entry.trackedSeconds += bucket.trackedSeconds || 0;
    entry.bucketCount += 1;
    byDay.set(dayKey, entry);
  });

  return Array.from(byDay.values())
    .map((day) => {
      const scores = computeScores(day);
      return {
        ...day,
        ...scores,
      };
    })
    .sort((a, b) => b.date.localeCompare(a.date));
};

const getProductivitySummary = catchAsync(async (req, res) => {
  const query = {};

  if (req.query.employee_id) {
    await assertEmployeeScope(req.user, req.query.employee_id);
    query.employeeId = req.query.employee_id;
  } else {
    const employee = await resolveEmployeeForUser(req.user);
    query.employeeId = employee._id;
  }

  const startDate = parseDateParam(req.query.start_date);
  const endDate = parseDateParam(req.query.end_date, true);
  if (startDate || endDate) {
    query.periodStart = {};
    if (startDate) query.periodStart.$gte = startDate;
    if (endDate) query.periodStart.$lte = endDate;
  }

  const buckets = await TrackerProductivityBucket.find(query).sort({ periodStart: -1 }).lean();

  const totals = buckets.reduce(
    (acc, bucket) => {
      acc.mouseEvents += bucket.mouseEvents || 0;
      acc.keyboardEvents += bucket.keyboardEvents || 0;
      acc.activeSeconds += bucket.activeSeconds || 0;
      acc.trackedSeconds += bucket.trackedSeconds || 0;
      acc.productivityScore += bucket.productivityScore || 0;
      acc.activityPercent += bucket.activityPercent || 0;
      acc.bucketCount += 1;
      return acc;
    },
    {
      mouseEvents: 0,
      keyboardEvents: 0,
      activeSeconds: 0,
      trackedSeconds: 0,
      productivityScore: 0,
      activityPercent: 0,
      bucketCount: 0,
    }
  );

  const overallScores = computeScores(totals);
  const bucketCount = totals.bucketCount || 0;

  res.status(200).json({
    success: true,
    data: {
      summary: {
        bucketCount,
        mouseEvents: totals.mouseEvents,
        keyboardEvents: totals.keyboardEvents,
        activeSeconds: totals.activeSeconds,
        trackedSeconds: totals.trackedSeconds,
        avgActivityPercent: bucketCount
          ? Math.round(totals.activityPercent / bucketCount)
          : overallScores.activityPercent,
        avgProductivityScore: bucketCount
          ? Math.round(totals.productivityScore / bucketCount)
          : 0,
        ...overallScores,
      },
      daily: aggregateDaily(buckets),
      recentBuckets: buckets.slice(0, 24),
    },
  });
});

module.exports = {
  upsertProductivityBucket,
  getProductivitySummary,
  computeScores,
};
