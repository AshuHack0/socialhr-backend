const SystemSetting = require('../models/SystemSetting');
const catchAsync = require('../utils/catchAsync');
const createHttpError = require('../utils/httpError');

const TRACKER_SCREENSHOT_SETTING_KEY = 'tracker_screenshots';

const clamp = (value, min, max) => Math.min(Math.max(value, min), max);

const defaultTrackerScreenshotSettings = () => ({
  enabled: true,
  intervalMinutes: 10,
  capturesPerInterval: 2,
  pairGapSeconds: 3,
});

const normalizeTrackerScreenshotSettings = (raw) => {
  const base = defaultTrackerScreenshotSettings();
  if (!raw || typeof raw !== 'object') {
    return base;
  }

  return {
    enabled: raw.enabled !== false,
    intervalMinutes: clamp(Number(raw.intervalMinutes) || base.intervalMinutes, 1, 120),
    capturesPerInterval: clamp(Number(raw.capturesPerInterval) || base.capturesPerInterval, 1, 5),
    pairGapSeconds: clamp(Number(raw.pairGapSeconds) || base.pairGapSeconds, 1, 60),
  };
};

const getTrackerScreenshotSettings = async () => {
  const doc = await SystemSetting.findOne({ key: TRACKER_SCREENSHOT_SETTING_KEY });
  return normalizeTrackerScreenshotSettings(doc?.value);
};

const getTrackerScreenshotSettingsHandler = catchAsync(async (req, res) => {
  const data = await getTrackerScreenshotSettings();
  res.status(200).json({
    success: true,
    data,
  });
});

const updateTrackerScreenshotSettings = catchAsync(async (req, res) => {
  const next = normalizeTrackerScreenshotSettings(req.body);

  await SystemSetting.findOneAndUpdate(
    { key: TRACKER_SCREENSHOT_SETTING_KEY },
    {
      $set: {
        value: next,
        description: 'Desktop Time Tracker screenshot policy (company-wide)',
      },
      $setOnInsert: { key: TRACKER_SCREENSHOT_SETTING_KEY },
    },
    { upsert: true, new: true }
  );

  res.status(200).json({
    success: true,
    data: next,
  });
});

module.exports = {
  getTrackerScreenshotSettings,
  getTrackerScreenshotSettingsHandler,
  updateTrackerScreenshotSettings,
  defaultTrackerScreenshotSettings,
};
