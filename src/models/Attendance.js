const mongoose = require('mongoose');

const { ATTENDANCE_STATUSES } = require('../config/constants');
const { attachDecimalTransform, roundNumber, toDecimal, toNumber } = require('../utils/decimal');

// Each work block within a day (clock-in → pause/clock-out)
const workSessionSchema = new mongoose.Schema(
  {
    startTime: { type: Date, required: true },
    endTime: { type: Date, default: null },
    // true when this session was entered via the manual-entry API
    isManual: { type: Boolean, default: false },
    stopReason: { type: String, default: null, trim: true, maxlength: 300 },
    stopSource: { type: String, default: null, trim: true, maxlength: 40 },
  },
  { _id: true }
);

const attendanceSchema = new mongoose.Schema(
  {
    employeeId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Employee',
      required: true,
    },
    date: {
      type: Date,
      required: true,
    },

    // ── Session-based tracking (new) ──────────────────────────────────────────
    // Each pause/resume cycle adds one entry.  Working hours are the sum of all
    // completed entries.  An entry with endTime=null means a session is live.
    sessions: {
      type: [workSessionSchema],
      default: [],
    },
    // Set to true on clock-out; prevents further session mutations by the employee.
    isCompleted: {
      type: Boolean,
      default: false,
    },

    // ── Legacy fields (kept for backward compat with leave / report modules) ──
    // Maintained automatically by the pre-save hook when sessions are used.
    checkInTime: { type: Date, default: null },
    checkOutTime: { type: Date, default: null },
    checkInIp: { type: String, default: null },
    checkInLocation: { type: mongoose.Schema.Types.Mixed, default: null },

    // ── Computed / enrichment fields ──────────────────────────────────────────
    workingHours: {
      type: mongoose.Schema.Types.Decimal128,
      default: toDecimal(0),
    },
    overtimeHours: {
      type: mongoose.Schema.Types.Decimal128,
      default: toDecimal(0),
    },
    status: {
      type: String,
      enum: ATTENDANCE_STATUSES,
      default: 'ABSENT',
    },
    shiftId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Shift',
      default: null,
    },
    note: { type: String, default: null },
    isManualEntry: { type: Boolean, default: false },
    manualEntryBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    manualEntryReason: { type: String, default: null },
  },
  {
    collection: 'attendance_records',
    timestamps: true,
  }
);

attendanceSchema.index({ employeeId: 1, date: 1 }, { unique: true });

attendanceSchema.pre('save', function preSave(next) {
  if (this.sessions && this.sessions.length > 0) {
    // Sum only completed sessions (endTime is set).
    const totalMs = this.sessions.reduce((sum, session) => {
      if (session.startTime && session.endTime) {
        return sum + (new Date(session.endTime).getTime() - new Date(session.startTime).getTime());
      }
      return sum;
    }, 0);

    const diffHours = roundNumber(totalMs / (1000 * 60 * 60));
    this.workingHours = toDecimal(diffHours);

    // Keep legacy fields in sync so leave/report code keeps working.
    const firstSession = this.sessions[0];
    const lastCompleted = [...this.sessions].reverse().find((s) => s.endTime);
    if (firstSession?.startTime) this.checkInTime = new Date(firstSession.startTime);
    if (lastCompleted?.endTime) this.checkOutTime = new Date(lastCompleted.endTime);

    if (this.shiftId?.totalHours) {
      const overtime = Math.max(diffHours - toNumber(this.shiftId.totalHours), 0);
      this.overtimeHours = toDecimal(overtime);
    }
  } else if (this.checkInTime && this.checkOutTime) {
    // Legacy path: single check-in / check-out with no sessions array.
    const diffHours = roundNumber((this.checkOutTime - this.checkInTime) / (1000 * 60 * 60));
    this.workingHours = toDecimal(diffHours);

    if (this.shiftId?.totalHours) {
      const overtime = Math.max(diffHours - toNumber(this.shiftId.totalHours), 0);
      this.overtimeHours = toDecimal(overtime);
    }
  }

  next();
});

attachDecimalTransform(attendanceSchema);

module.exports = mongoose.model('Attendance', attendanceSchema);
