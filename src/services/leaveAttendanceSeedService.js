const LeavePolicy = require('../models/LeavePolicy');
const LeaveType = require('../models/LeaveType');
const Shift = require('../models/Shift');
const SystemSetting = require('../models/SystemSetting');
const User = require('../models/User');
const { toDecimal } = require('../utils/decimal');

const LEAVE_TYPES = [
  {
    name: 'Annual Leave',
    code: 'AL',
    maxDaysPerYear: toDecimal(20),
    maxDaysPerRequest: null,
    carryForwardAllowed: true,
    carryForwardMaxDays: toDecimal(5),
    requiresDocument: false,
    isPaid: true,
    allowNegativeBalance: false,
    applicableGender: 'ALL',
    minDaysNotice: 1,
    isActive: true,
  },
  {
    name: 'Sick Leave',
    code: 'SL',
    maxDaysPerYear: toDecimal(10),
    maxDaysPerRequest: null,
    carryForwardAllowed: false,
    carryForwardMaxDays: null,
    requiresDocument: false,
    documentRequiredAfterDays: toDecimal(2),
    isPaid: true,
    allowNegativeBalance: false,
    applicableGender: 'ALL',
    minDaysNotice: 0,
    isActive: true,
  },
  {
    name: 'Unpaid Leave',
    code: 'UL',
    maxDaysPerYear: toDecimal(999),
    maxDaysPerRequest: null,
    carryForwardAllowed: false,
    carryForwardMaxDays: null,
    requiresDocument: false,
    isPaid: false,
    allowNegativeBalance: true,
    applicableGender: 'ALL',
    minDaysNotice: 0,
    isActive: true,
  },
  {
    name: 'Maternity Leave',
    code: 'ML',
    maxDaysPerYear: toDecimal(90),
    maxDaysPerRequest: toDecimal(90),
    carryForwardAllowed: false,
    carryForwardMaxDays: null,
    requiresDocument: false,
    isPaid: true,
    applicableGender: 'FEMALE',
    minDaysNotice: 0,
    isActive: true,
  },
  {
    name: 'Paternity Leave',
    code: 'PL',
    maxDaysPerYear: toDecimal(10),
    maxDaysPerRequest: toDecimal(10),
    carryForwardAllowed: false,
    carryForwardMaxDays: null,
    requiresDocument: false,
    isPaid: true,
    applicableGender: 'MALE',
    minDaysNotice: 0,
    isActive: true,
  },
  {
    name: 'Compensatory Leave',
    code: 'CL',
    maxDaysPerYear: toDecimal(5),
    maxDaysPerRequest: null,
    carryForwardAllowed: false,
    carryForwardMaxDays: null,
    requiresDocument: false,
    isPaid: true,
    applicableGender: 'ALL',
    minDaysNotice: 0,
    isActive: true,
  },
  {
    name: 'Emergency Leave',
    code: 'EL',
    maxDaysPerYear: toDecimal(3),
    maxDaysPerRequest: toDecimal(3),
    carryForwardAllowed: false,
    carryForwardMaxDays: null,
    requiresDocument: false,
    isPaid: true,
    applicableGender: 'ALL',
    minDaysNotice: 0,
    isActive: true,
  },
];

const SHIFTS = [
  {
    name: 'General Shift',
    startTime: '09:00',
    endTime: '18:00',
    totalHours: toDecimal(8),
    gracePeriodMinutes: 15,
    isOvernight: false,
    isActive: true,
  },
  {
    name: 'Morning Shift',
    startTime: '06:00',
    endTime: '14:00',
    totalHours: toDecimal(8),
    gracePeriodMinutes: 10,
    isOvernight: false,
    isActive: true,
  },
  {
    name: 'Night Shift',
    startTime: '22:00',
    endTime: '06:00',
    totalHours: toDecimal(8),
    gracePeriodMinutes: 10,
    isOvernight: true,
    isActive: true,
  },
];

const SETTINGS = [
  {
    key: 'weekend_days',
    value: [0, 6],
    description: 'Default weekend day indices in UTC where 0 is Sunday and 6 is Saturday.',
  },
  {
    key: 'fiscal_year_start',
    value: { month: 1, day: 1 },
    description: 'Fiscal year start for leave year-end processing.',
  },
  {
    key: 'attendance_module_active',
    value: true,
    description: 'Enables employee attendance clock in and clock out.',
  },
  {
    key: 'auto_approve_pending_after_days',
    value: 0,
    description: 'Optional auto-approval threshold for pending leave requests.',
  },
];

const ensureLeaveAttendanceSeedData = async () => {
  const seedUser = await User.findOne({
    role: { $in: ['superadmin', 'admin', 'hr_manager', 'hr', 'hr_officer'] },
  });

  if (!seedUser) {
    return;
  }

  for (const leaveType of LEAVE_TYPES) {
    await LeaveType.findOneAndUpdate(
      { code: leaveType.code },
      {
        $set: {
          ...leaveType,
          createdBy: seedUser._id,
        },
      },
      { upsert: true, new: true, setDefaultsOnInsert: true }
    );
  }

  for (const shift of SHIFTS) {
    await Shift.findOneAndUpdate({ name: shift.name }, { $set: shift }, { upsert: true, new: true });
  }

  for (const setting of SETTINGS) {
    await SystemSetting.findOneAndUpdate({ key: setting.key }, { $set: setting }, { upsert: true, new: true });
  }

  const annualLeave = await LeaveType.findOne({ code: 'AL' });

  if (annualLeave) {
    await LeavePolicy.findOneAndUpdate(
      {
        name: 'Annual Leave - Company Wide',
        leaveTypeId: annualLeave._id,
        departmentId: null,
        roleId: null,
      },
      {
        $set: {
          name: 'Annual Leave - Company Wide',
          departmentId: null,
          roleId: null,
          leaveTypeId: annualLeave._id,
          entitledDays: toDecimal(20),
          accrualType: 'MONTHLY',
          probationEligible: false,
          isActive: true,
        },
      },
      { upsert: true, new: true, setDefaultsOnInsert: true }
    );
  }
};

module.exports = {
  ensureLeaveAttendanceSeedData,
};
