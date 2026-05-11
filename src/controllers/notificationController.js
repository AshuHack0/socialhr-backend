const NotificationLog = require('../models/NotificationLog');
const catchAsync = require('../utils/catchAsync');
const createHttpError = require('../utils/httpError');

const listNotifications = catchAsync(async (req, res) => {
  const limit = Math.min(Math.max(Number(req.query.limit) || 10, 1), 50);
  const notifications = await NotificationLog.find({
    recipientId: req.user._id,
    channel: 'IN_APP',
  })
    .sort({ sentAt: -1 })
    .limit(limit);

  const unreadCount = await NotificationLog.countDocuments({
    recipientId: req.user._id,
    channel: 'IN_APP',
    status: 'SENT',
  });

  res.status(200).json({
    success: true,
    data: notifications,
    unreadCount,
  });
});

const markNotificationRead = catchAsync(async (req, res) => {
  const notification = await NotificationLog.findOne({
    _id: req.params.id,
    recipientId: req.user._id,
    channel: 'IN_APP',
  });

  if (!notification) {
    throw createHttpError(404, 'Notification not found');
  }

  notification.status = 'READ';
  notification.readAt = new Date();
  await notification.save();

  res.status(200).json({
    success: true,
    data: notification,
  });
});

module.exports = {
  listNotifications,
  markNotificationRead,
};
