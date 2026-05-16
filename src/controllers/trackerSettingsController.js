const SystemSetting = require('../models/SystemSetting');
const catchAsync = require('../utils/catchAsync');
const createHttpError = require('../utils/httpError');

const TRACKER_SCREENSHOT_SETTING_KEY = 'tracker_screenshots';
const TRACKER_PRODUCTIVITY_SETTING_KEY = 'tracker_productivity';

const clamp = (value, min, max) => Math.min(Math.max(value, min), max);

const defaultTrackerScreenshotSettings = () => ({
  enabled: true,
  intervalMinutes: 10,
  capturesPerInterval: 2,
  pairGapSeconds: 3,
});

const defaultTrackerProductivitySettings = () => ({
  enabled: true,
  bucketMinutes: 5,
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

const normalizeTrackerProductivitySettings = (raw) => {
  const base = defaultTrackerProductivitySettings();
  if (!raw || typeof raw !== 'object') {
    return base;
  }

  return {
    enabled: raw.enabled !== false,
    bucketMinutes: clamp(Number(raw.bucketMinutes) || base.bucketMinutes, 1, 30),
  };
};

const getTrackerScreenshotSettings = async () => {
  const doc = await SystemSetting.findOne({ key: TRACKER_SCREENSHOT_SETTING_KEY });
  return normalizeTrackerScreenshotSettings(doc?.value);
};

const getTrackerProductivitySettings = async () => {
  const doc = await SystemSetting.findOne({ key: TRACKER_PRODUCTIVITY_SETTING_KEY });
  return normalizeTrackerProductivitySettings(doc?.value);
};

const getTrackerScreenshotSettingsHandler = catchAsync(async (req, res) => {
  const [screenshots, productivity] = await Promise.all([
    getTrackerScreenshotSettings(),
    getTrackerProductivitySettings(),
  ]);

  res.status(200).json({
    success: true,
    data: {
      ...screenshots,
      productivity,
    },
  });
});

const updateTrackerScreenshotSettings = catchAsync(async (req, res) => {
  const nextScreenshots = normalizeTrackerScreenshotSettings(req.body);
  const nextProductivity = normalizeTrackerProductivitySettings(req.body.productivity || req.body);

  await Promise.all([
    SystemSetting.findOneAndUpdate(
      { key: TRACKER_SCREENSHOT_SETTING_KEY },
      {
        $set: {
          value: nextScreenshots,
          description: 'Desktop Time Tracker screenshot policy (company-wide)',
        },
        $setOnInsert: { key: TRACKER_SCREENSHOT_SETTING_KEY },
      },
      { upsert: true, new: true }
    ),
    SystemSetting.findOneAndUpdate(
      { key: TRACKER_PRODUCTIVITY_SETTING_KEY },
      {
        $set: {
          value: nextProductivity,
          description: 'Desktop Time Tracker productivity / input activity policy',
        },
        $setOnInsert: { key: TRACKER_PRODUCTIVITY_SETTING_KEY },
      },
      { upsert: true, new: true }
    ),
  ]);

  res.status(200).json({
    success: true,
    data: {
      ...nextScreenshots,
      productivity: nextProductivity,
    },
  });
});

module.exports = {
  getTrackerScreenshotSettings,
  getTrackerProductivitySettings,
  getTrackerScreenshotSettingsHandler,
  updateTrackerScreenshotSettings,
  defaultTrackerScreenshotSettings,
  defaultTrackerProductivitySettings,
};
