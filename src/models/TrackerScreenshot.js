const mongoose = require('mongoose');

const trackerScreenshotSchema = new mongoose.Schema(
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
    batchId: { type: String, required: true, trim: true, maxlength: 80, index: true },
    captureIndex: { type: Number, required: true, min: 1, max: 2 },
    displayIndex: { type: Number, default: 0, min: 0 },
    deviceId: { type: String, default: null, trim: true, maxlength: 120 },
    url: { type: String, required: true, trim: true },
    fileName: { type: String, required: true, trim: true },
    mimeType: { type: String, default: 'image/png' },
    size: { type: Number, default: 0 },
    capturedAt: { type: Date, required: true, index: true },
  },
  { timestamps: true }
);

trackerScreenshotSchema.index({ employeeId: 1, capturedAt: -1 });
trackerScreenshotSchema.index({ batchId: 1, captureIndex: 1 }, { unique: true });

module.exports = mongoose.model('TrackerScreenshot', trackerScreenshotSchema);
