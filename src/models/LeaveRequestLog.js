const mongoose = require('mongoose');

const { LEAVE_REQUEST_LOG_ACTIONS, LEAVE_REQUEST_STATUSES } = require('../config/constants');
const { attachDecimalTransform } = require('../utils/decimal');

const leaveRequestLogSchema = new mongoose.Schema(
  {
    leaveRequestId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Leave',
      required: true,
    },
    action: {
      type: String,
      enum: LEAVE_REQUEST_LOG_ACTIONS,
      required: true,
    },
    performedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    note: {
      type: String,
      default: null,
    },
    oldStatus: {
      type: String,
      enum: [...LEAVE_REQUEST_STATUSES, null],
      default: null,
    },
    newStatus: {
      type: String,
      enum: [...LEAVE_REQUEST_STATUSES, null],
      default: null,
    },
    timestamp: {
      type: Date,
      default: Date.now,
    },
  },
  {
    collection: 'leave_request_logs',
    timestamps: false,
  }
);

attachDecimalTransform(leaveRequestLogSchema);

module.exports = mongoose.model('LeaveRequestLog', leaveRequestLogSchema);
