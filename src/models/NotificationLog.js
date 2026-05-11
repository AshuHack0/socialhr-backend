const mongoose = require('mongoose');

const notificationLogSchema = new mongoose.Schema(
  {
    recipientId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    relatedEmployeeId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Employee',
      default: null,
    },
    event: {
      type: String,
      required: true,
      trim: true,
    },
    channel: {
      type: String,
      enum: ['IN_APP', 'EMAIL'],
      required: true,
    },
    title: {
      type: String,
      required: true,
      trim: true,
    },
    message: {
      type: String,
      required: true,
      trim: true,
    },
    link: {
      type: String,
      default: null,
    },
    status: {
      type: String,
      enum: ['SENT', 'FAILED', 'READ'],
      default: 'SENT',
    },
    sentAt: {
      type: Date,
      default: Date.now,
    },
    readAt: {
      type: Date,
      default: null,
    },
    metadata: {
      type: mongoose.Schema.Types.Mixed,
      default: null,
    },
  },
  {
    collection: 'notification_logs',
    timestamps: false,
  }
);

module.exports = mongoose.model('NotificationLog', notificationLogSchema);
