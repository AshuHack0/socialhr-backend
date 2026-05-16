const mongoose = require('mongoose');

const TIMESHEET_ENTRY_STATUSES = ['DONE', 'IN_PROGRESS', 'NEED_HELP'];

const timesheetEntrySchema = new mongoose.Schema(
  {
    title: {
      type: String,
      required: true,
      trim: true,
      maxlength: 180,
    },
    description: {
      type: String,
      default: '',
      trim: true,
      maxlength: 1200,
    },
    status: {
      type: String,
      enum: TIMESHEET_ENTRY_STATUSES,
      default: 'IN_PROGRESS',
    },
    helpNeededFrom: {
      type: String,
      default: '',
      trim: true,
      maxlength: 160,
    },
  },
  {
    _id: true,
    timestamps: true,
  }
);

const dailyTimesheetSchema = new mongoose.Schema(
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
    summary: {
      type: String,
      default: '',
      trim: true,
      maxlength: 1200,
    },
    entries: {
      type: [timesheetEntrySchema],
      default: [],
      validate: {
        validator(entries) {
          return entries.length <= 30;
        },
        message: 'A daily timesheet can contain at most 30 items',
      },
    },
    submittedAt: {
      type: Date,
      default: null,
    },
  },
  {
    collection: 'daily_timesheets',
    timestamps: true,
  }
);

dailyTimesheetSchema.index({ employeeId: 1, date: 1 }, { unique: true });
dailyTimesheetSchema.index({ date: -1 });

module.exports = mongoose.model('DailyTimesheet', dailyTimesheetSchema);
