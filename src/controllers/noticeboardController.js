const { randomUUID } = require('crypto');

const SystemSetting = require('../models/SystemSetting');
const { getIO } = require('../services/socketService');
const catchAsync = require('../utils/catchAsync');
const createHttpError = require('../utils/httpError');

const NOTICEBOARD_SETTING_KEY = 'noticeboard';
const NOTICE_TYPES = new Set(['INFO', 'IMPORTANT', 'ALERT']);

const normalizeNotice = (notice = {}) => ({
  id: String(notice.id || randomUUID()),
  title: String(notice.title || '').trim().slice(0, 120),
  body: String(notice.body || '').trim().slice(0, 1200),
  type: NOTICE_TYPES.has(notice.type) ? notice.type : 'INFO',
  isActive: notice.isActive !== false,
  publishedAt: notice.publishedAt || new Date().toISOString(),
  expiresAt: notice.expiresAt || null,
  createdBy: notice.createdBy || null,
  updatedAt: notice.updatedAt || new Date().toISOString(),
});

const readNotices = async () => {
  const doc = await SystemSetting.findOne({ key: NOTICEBOARD_SETTING_KEY });
  const rows = Array.isArray(doc?.value?.notices) ? doc.value.notices : [];
  return rows.map(normalizeNotice);
};

const saveNotices = async (notices) => {
  await SystemSetting.findOneAndUpdate(
    { key: NOTICEBOARD_SETTING_KEY },
    {
      $set: {
        value: { notices },
        description: 'Company noticeboard posts shown in TimeTracker and Social HR',
      },
      $setOnInsert: { key: NOTICEBOARD_SETTING_KEY },
    },
    { upsert: true, new: true }
  );
};

const isCurrentlyVisible = (notice) => {
  if (!notice.isActive) return false;
  if (!notice.expiresAt) return true;
  const expiresAt = new Date(notice.expiresAt).getTime();
  return Number.isFinite(expiresAt) && expiresAt >= Date.now();
};

const sortNewestFirst = (left, right) => new Date(right.publishedAt) - new Date(left.publishedAt);

const emitNoticeboardUpdate = async (action) => {
  const io = getIO();
  if (!io) return;
  const notices = (await readNotices()).filter(isCurrentlyVisible).sort(sortNewestFirst);
  io.emit('noticeboard:updated', {
    action,
    notices,
    updatedAt: new Date().toISOString(),
  });
};

const listActiveNotices = catchAsync(async (req, res) => {
  const notices = (await readNotices()).filter(isCurrentlyVisible).sort(sortNewestFirst);

  res.status(200).json({
    success: true,
    data: notices,
  });
});

const listAllNotices = catchAsync(async (req, res) => {
  const notices = (await readNotices()).sort(sortNewestFirst);

  res.status(200).json({
    success: true,
    data: notices,
  });
});

const createNotice = catchAsync(async (req, res) => {
  const notice = normalizeNotice({
    title: req.body.title,
    body: req.body.body,
    type: req.body.type,
    isActive: req.body.isActive,
    expiresAt: req.body.expiresAt || null,
    createdBy: {
      id: req.user._id,
      email: req.user.email,
      role: req.user.role,
    },
  });

  if (!notice.title || !notice.body) {
    throw createHttpError(400, 'Title and notice body are required');
  }

  const notices = await readNotices();
  notices.unshift(notice);
  await saveNotices(notices);
  await emitNoticeboardUpdate('created');

  res.status(201).json({
    success: true,
    data: notice,
  });
});

const updateNotice = catchAsync(async (req, res) => {
  const notices = await readNotices();
  const index = notices.findIndex((notice) => notice.id === req.params.id);
  if (index === -1) {
    throw createHttpError(404, 'Notice not found');
  }

  const nextNotice = normalizeNotice({
    ...notices[index],
    title: req.body.title ?? notices[index].title,
    body: req.body.body ?? notices[index].body,
    type: req.body.type ?? notices[index].type,
    isActive: req.body.isActive ?? notices[index].isActive,
    expiresAt: req.body.expiresAt === undefined ? notices[index].expiresAt : req.body.expiresAt || null,
    updatedAt: new Date().toISOString(),
  });

  if (!nextNotice.title || !nextNotice.body) {
    throw createHttpError(400, 'Title and notice body are required');
  }

  notices[index] = nextNotice;
  await saveNotices(notices);
  await emitNoticeboardUpdate('updated');

  res.status(200).json({
    success: true,
    data: nextNotice,
  });
});

const deleteNotice = catchAsync(async (req, res) => {
  const notices = await readNotices();
  const nextNotices = notices.filter((notice) => notice.id !== req.params.id);
  if (nextNotices.length === notices.length) {
    throw createHttpError(404, 'Notice not found');
  }

  await saveNotices(nextNotices);
  await emitNoticeboardUpdate('deleted');

  res.status(200).json({
    success: true,
    message: 'Notice deleted',
  });
});

module.exports = {
  createNotice,
  deleteNotice,
  listActiveNotices,
  listAllNotices,
  updateNotice,
};
