const mongoose = require('mongoose');

const trackerProductivityBucketSchema = new mongoose.Schema(
  {
    employeeId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Employee',
      required: true,
      index: true,
    },
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    attendanceId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Attendance',
      default: null,
    },
    sessionId: { type: String, default: null, trim: true, maxlength: 120 },
    deviceId: { type: String, default: null, trim: true, maxlength: 120 },
    periodStart: { type: Date, required: true, index: true },
    periodEnd: { type: Date, required: true },
    mouseEvents: { type: Number, default: 0, min: 0 },
    keyboardEvents: { type: Number, default: 0, min: 0 },
    activeSeconds: { type: Number, default: 0, min: 0 },
    trackedSeconds: { type: Number, default: 0, min: 0 },
    activityPercent: { type: Number, default: 0, min: 0, max: 100 },
    engagementScore: { type: Number, default: 0, min: 0, max: 100 },
    productivityScore: { type: Number, default: 0, min: 0, max: 100 },
  },
  { timestamps: true }
);

trackerProductivityBucketSchema.index({ employeeId: 1, periodStart: 1 }, { unique: true });
trackerProductivityBucketSchema.index({ employeeId: 1, periodEnd: -1 });

module.exports = mongoose.model('TrackerProductivityBucket', trackerProductivityBucketSchema);
