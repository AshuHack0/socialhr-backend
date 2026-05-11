const SystemSetting = require('../models/SystemSetting');
const catchAsync = require('../utils/catchAsync');
const createHttpError = require('../utils/httpError');

const STANDUP_SETTING_KEY = 'team_standup';

const defaultPayload = () => ({
  meetingUrl: '',
  title: 'Daily standup',
});

const normalizePayload = (raw) => {
  const base = defaultPayload();
  if (!raw || typeof raw !== 'object') {
    return base;
  }
  return {
    meetingUrl: typeof raw.meetingUrl === 'string' ? raw.meetingUrl.trim() : base.meetingUrl,
    title:
      typeof raw.title === 'string' && raw.title.trim()
        ? raw.title.trim()
        : base.title,
  };
};

const getStandup = catchAsync(async (req, res) => {
  const doc = await SystemSetting.findOne({ key: STANDUP_SETTING_KEY });
  res.status(200).json({
    success: true,
    data: normalizePayload(doc?.value),
  });
});

const updateStandup = catchAsync(async (req, res) => {
  const next = normalizePayload(req.body);
  if (next.meetingUrl && !/^https?:\/\//i.test(next.meetingUrl)) {
    throw createHttpError(400, 'Meeting link must start with http:// or https://');
  }

  await SystemSetting.findOneAndUpdate(
    { key: STANDUP_SETTING_KEY },
    {
      $set: {
        value: next,
        description: 'Shared team standup meeting link (company-wide)',
      },
      $setOnInsert: { key: STANDUP_SETTING_KEY },
    },
    { upsert: true, new: true }
  );

  res.status(200).json({
    success: true,
    data: next,
  });
});

module.exports = {
  getStandup,
  updateStandup,
};
