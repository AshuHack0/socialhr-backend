const TrackerScreenshot = require('../models/TrackerScreenshot');
const { getTrackerScreenshotSettings } = require('./trackerSettingsController');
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

const uploadTrackerScreenshot = catchAsync(async (req, res) => {
  if (!req.file) {
    throw createHttpError(400, 'Screenshot file is required');
  }

  const policy = await getTrackerScreenshotSettings();
  if (!policy.enabled) {
    throw createHttpError(403, 'Screenshot capture is disabled by HR policy');
  }

  const employee = await resolveEmployeeForUser(req.user);
  const captureIndex = Number(req.body.captureIndex) || 1;
  if (captureIndex < 1 || captureIndex > policy.capturesPerInterval) {
    throw createHttpError(400, `captureIndex must be between 1 and ${policy.capturesPerInterval}`);
  }
  const batchId = String(req.body.batchId || '').trim();
  if (!batchId) {
    throw createHttpError(400, 'batchId is required');
  }

  const capturedAtRaw = req.body.capturedAt ? new Date(req.body.capturedAt) : new Date();
  if (Number.isNaN(capturedAtRaw.getTime())) {
    throw createHttpError(400, 'Invalid capturedAt');
  }

  const requestBaseUrl = `${req.protocol}://${req.get('host')}`;
  const baseUrl = process.env.APP_URL || requestBaseUrl;
  const fileUrl = `${baseUrl}/uploads/tracker/${req.file.filename}`;

  const screenshot = await TrackerScreenshot.create({
    employeeId: employee._id,
    userId: req.user._id,
    attendanceId: req.body.attendanceId || null,
    sessionId: String(req.body.sessionId || '').trim().slice(0, 120) || null,
    batchId: batchId.slice(0, 80),
    captureIndex,
    displayIndex: Math.max(Number(req.body.displayIndex) || 0, 0),
    deviceId: String(req.body.deviceId || '').trim().slice(0, 120) || null,
    url: fileUrl,
    fileName: req.file.filename,
    mimeType: req.file.mimetype,
    size: req.file.size,
    capturedAt: capturedAtRaw,
  });

  res.status(201).json({
    success: true,
    data: screenshot,
  });
});

const listTrackerScreenshots = catchAsync(async (req, res) => {
  const limit = Math.min(Math.max(Number(req.query.limit) || 50, 1), 200);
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
    query.capturedAt = {};
    if (startDate) query.capturedAt.$gte = startDate;
    if (endDate) query.capturedAt.$lte = endDate;
  }

  const screenshots = await TrackerScreenshot.find(query)
    .sort({ capturedAt: -1 })
    .limit(limit)
    .populate('employeeId', 'firstName lastName employeeCode department')
    .lean();

  res.status(200).json({
    success: true,
    data: screenshots,
  });
});

module.exports = {
  uploadTrackerScreenshot,
  listTrackerScreenshots,
};
