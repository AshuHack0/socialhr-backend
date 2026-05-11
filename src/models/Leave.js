const mongoose = require('mongoose');

const { LEAVE_REQUEST_STATUSES, LEAVE_SESSIONS } = require('../config/constants');
const { attachDecimalTransform, toDecimal } = require('../utils/decimal');

const leaveSchema = new mongoose.Schema(
  {
    employeeId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Employee',
      required: true,
    },
    leaveTypeId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'LeaveType',
      required: true,
    },
    startDate: {
      type: Date,
      required: true,
    },
    endDate: {
      type: Date,
      required: true,
    },
    totalDays: {
      type: mongoose.Schema.Types.Decimal128,
      required: true,
      default: toDecimal(0),
    },
    session: {
      type: String,
      enum: LEAVE_SESSIONS,
      default: 'FULL_DAY',
    },
    reason: {
      type: String,
      required: true,
      trim: true,
    },
    documentUrl: {
      type: String,
      default: null,
    },
    status: {
      type: String,
      enum: LEAVE_REQUEST_STATUSES,
      default: 'PENDING',
    },
    reviewedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    reviewedAt: {
      type: Date,
      default: null,
    },
    reviewerNote: {
      type: String,
      default: null,
    },
    appliedAt: {
      type: Date,
      default: Date.now,
    },
    autoApproved: {
      type: Boolean,
      default: false,
    },
    isEmergency: {
      type: Boolean,
      default: false,
    },
    requiresAdditionalDocument: {
      type: Boolean,
      default: false,
    },
    additionalDocumentNote: {
      type: String,
      default: null,
    },
    deletedAt: {
      type: Date,
      default: null,
    },
  },
  {
    collection: 'leave_requests',
    timestamps: true,
    optimisticConcurrency: true,
  }
);

leaveSchema.index({ employeeId: 1, startDate: 1, endDate: 1, status: 1 });

attachDecimalTransform(leaveSchema);

module.exports = mongoose.model('Leave', leaveSchema);
