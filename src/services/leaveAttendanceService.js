const Attendance = require('../models/Attendance');
const Employee = require('../models/Employee');
const EmployeeLeaveBalance = require('../models/EmployeeLeaveBalance');
const EmployeeShiftAssignment = require('../models/EmployeeShiftAssignment');
const Holiday = require('../models/Holiday');
const Leave = require('../models/Leave');
const LeaveBalanceTransaction = require('../models/LeaveBalanceTransaction');
const LeavePolicy = require('../models/LeavePolicy');
const LeaveRequestLog = require('../models/LeaveRequestLog');
const LeaveType = require('../models/LeaveType');
const Shift = require('../models/Shift');
const SystemSetting = require('../models/SystemSetting');
const User = require('../models/User');
const { DEFAULT_WEEKEND_DAY_INDICES } = require('../config/constants');
const { addNumbers, roundNumber, subtractNumbers, toDecimal, toNumber } = require('../utils/decimal');
const createHttpError = require('../utils/httpError');
const { sendNotification } = require('./notificationService');

const ACTIVE_LEAVE_STATUSES = ['PENDING', 'UNDER_REVIEW', 'APPROVED'];
const COMPANY_WIDE_ROLES = ['superadmin', 'admin', 'hr_manager', 'hr'];
const TEAM_SCOPED_ROLES = ['hr_officer', 'subadmin', 'team_lead'];
const PRIVILEGED_RETROACTIVE_ROLES = ['superadmin', 'admin', 'hr_manager', 'hr', 'hr_officer'];

const startOfUtcDay = (value = new Date()) =>
  new Date(Date.UTC(value.getUTCFullYear(), value.getUTCMonth(), value.getUTCDate()));

const endOfUtcDay = (value = new Date()) =>
  new Date(Date.UTC(value.getUTCFullYear(), value.getUTCMonth(), value.getUTCDate(), 23, 59, 59, 999));

const asDate = (value) => (value instanceof Date ? value : new Date(value));
const dateKey = (value) => startOfUtcDay(asDate(value)).toISOString().slice(0, 10);

const enumerateDates = (startDate, endDate) => {
  const cursor = startOfUtcDay(asDate(startDate));
  const end = startOfUtcDay(asDate(endDate));
  const dates = [];

  while (cursor <= end) {
    dates.push(new Date(cursor));
    cursor.setUTCDate(cursor.getUTCDate() + 1);
  }

  return dates;
};

const isCompanyWideRole = (role) => COMPANY_WIDE_ROLES.includes(role);
const isTeamScopedRole = (role) => TEAM_SCOPED_ROLES.includes(role);

const resolveEmployeeForUser = async (user) => {
  if (!user) {
    throw createHttpError(401, 'Authenticated user is required');
  }

  if (user.employeeId?._id) {
    return user.employeeId;
  }

  const employee = await Employee.findOne({ userId: user._id }).populate('customRole', 'roleName permissions');

  if (!employee) {
    throw createHttpError(404, 'Employee profile not found');
  }

  return employee;
};

const getEmployeeById = async (employeeId) => {
  const employee = await Employee.findById(employeeId)
    .populate('userId', 'email role')
    .populate('customRole', 'roleName permissions');

  if (!employee) {
    throw createHttpError(404, 'Employee not found');
  }

  return employee;
};

const getScopedEmployees = async (user) => {
  if (isCompanyWideRole(user.role)) {
    return Employee.find({ isActive: true }).select('_id department manager userId');
  }

  const currentEmployee = await resolveEmployeeForUser(user);

  if (isTeamScopedRole(user.role)) {
    return Employee.find({
      isActive: true,
      $or: [{ department: currentEmployee.department }, { manager: currentEmployee._id }],
    }).select('_id department manager userId');
  }

  return [currentEmployee];
};

const getScopedEmployeeIds = async (user) => {
  const employees = await getScopedEmployees(user);
  return employees.map((employee) => employee._id.toString());
};

const assertEmployeeScope = async (user, employeeId) => {
  if (isCompanyWideRole(user.role)) {
    return true;
  }

  const scopedEmployeeIds = await getScopedEmployeeIds(user);

  if (!scopedEmployeeIds.includes(employeeId.toString())) {
    throw createHttpError(403, 'Not authorized for this employee');
  }

  return true;
};

const getSettingValue = async (key, fallbackValue) => {
  const setting = await SystemSetting.findOne({ key });
  return typeof setting?.value === 'undefined' ? fallbackValue : setting.value;
};

const getEffectiveShift = async (employeeId, referenceDate) => {
  const assignment = await EmployeeShiftAssignment.findOne({
    employeeId,
    effectiveFrom: { $lte: endOfUtcDay(referenceDate) },
    $or: [{ effectiveTo: null }, { effectiveTo: { $gte: startOfUtcDay(referenceDate) } }],
  })
    .populate('shiftId')
    .sort({ effectiveFrom: -1 });

  return assignment?.shiftId || null;
};

const getWeekendDayIndices = async (employeeId, referenceDate) => {
  const shift = await getEffectiveShift(employeeId, referenceDate);

  if (Array.isArray(shift?.weekendDays) && shift.weekendDays.length) {
    return shift.weekendDays;
  }

  return getSettingValue('weekend_days', DEFAULT_WEEKEND_DAY_INDICES);
};

const getHolidayKeySet = async (employee, startDate, endDate) => {
  const start = startOfUtcDay(startDate);
  const end = endOfUtcDay(endDate);
  const holidays = await Holiday.find({
    $or: [{ applicableTo: null }, { applicableTo: { $size: 0 } }, { applicableTo: employee.department }],
    $or: [{ isRecurringYearly: false, date: { $gte: start, $lte: end } }, { isRecurringYearly: true }],
  });
  const requestedDateKeys = new Set(enumerateDates(startDate, endDate).map(dateKey));

  return new Set(
    holidays
      .flatMap((holiday) => {
        if (!holiday.isRecurringYearly) {
          return [dateKey(holiday.date)];
        }

        return enumerateDates(startDate, endDate)
          .filter((day) => {
            const holidayDate = asDate(holiday.date);
            return holidayDate.getUTCMonth() === day.getUTCMonth() && holidayDate.getUTCDate() === day.getUTCDate();
          })
          .map(dateKey);
      })
      .filter((key) => requestedDateKeys.has(key))
  );
};

const isEmployeeOnProbation = (employee, referenceDate = new Date()) => {
  if (employee.probationEndDate) {
    return startOfUtcDay(referenceDate) <= endOfUtcDay(employee.probationEndDate);
  }

  const joiningDate = startOfUtcDay(employee.dateOfJoining || referenceDate);
  const probationEnd = new Date(joiningDate);
  probationEnd.setUTCDate(probationEnd.getUTCDate() + 90);
  return startOfUtcDay(referenceDate) < probationEnd;
};

const resolveEmployeeCustomRoleIdForPolicy = (employee) => {
  const cr = employee?.customRole;
  if (cr == null) return null;
  if (typeof cr === 'object' && cr._id != null) return cr._id;
  return cr;
};

const getApplicablePoliciesForEmployee = async (employee, leaveTypeId) => {
  const customRoleId = resolveEmployeeCustomRoleIdForPolicy(employee);
  const roleClauses = [{ roleId: null }];
  if (customRoleId != null) {
    roleClauses.push({ roleId: customRoleId });
  }

  return LeavePolicy.find({
    isActive: true,
    leaveTypeId,
    $and: [
      { $or: [{ departmentId: null }, { departmentId: employee.department }] },
      { $or: roleClauses },
    ],
  }).populate('leaveTypeId');
};

const getCurrentYear = (referenceDate = new Date()) => startOfUtcDay(referenceDate).getUTCFullYear();

const resolvePerformedByUserId = async (performedBy) => {
  if (performedBy) {
    return performedBy;
  }

  const fallbackUser = await User.findOne({
    role: { $in: ['superadmin', 'admin', 'hr_manager', 'hr'] },
    isActive: true,
  }).select('_id');

  if (!fallbackUser) {
    throw createHttpError(400, 'A privileged user is required to record this balance transaction');
  }

  return fallbackUser._id;
};

const createLeaveRequestLog = async ({
  leaveRequestId,
  action,
  performedBy,
  note = null,
  oldStatus = null,
  newStatus = null,
}) =>
  LeaveRequestLog.create({
    leaveRequestId,
    action,
    performedBy,
    note,
    oldStatus,
    newStatus,
    timestamp: new Date(),
  });

const createBalanceTransaction = async ({
  employeeId,
  leaveTypeId,
  year,
  transactionType,
  days,
  referenceId = null,
  note = null,
  performedBy,
}) =>
  LeaveBalanceTransaction.create({
    employeeId,
    leaveTypeId,
    year,
    transactionType,
    days: toDecimal(days),
    referenceId,
    note,
    performedBy: await resolvePerformedByUserId(performedBy),
    createdAt: new Date(),
  });

const ensureBalanceRecord = async ({ employee, leaveTypeId, year, performedBy }) => {
  let balance = await EmployeeLeaveBalance.findOne({
    employeeId: employee._id,
    leaveTypeId,
    year,
    deletedAt: null,
  });

  if (balance) {
    return balance;
  }

  const policies = await getApplicablePoliciesForEmployee(employee, leaveTypeId);
  const eligiblePolicies = policies.filter((policy) => policy.probationEligible || !isEmployeeOnProbation(employee));
  const upfrontEntitlement = eligiblePolicies
    .filter((policy) => policy.accrualType === 'UPFRONT')
    .reduce((total, policy) => total + toNumber(policy.entitledDays), 0);

  balance = await EmployeeLeaveBalance.create({
    employeeId: employee._id,
    leaveTypeId,
    year,
    entitledDays: toDecimal(upfrontEntitlement),
    usedDays: toDecimal(0),
    pendingDays: toDecimal(0),
    carriedForwardDays: toDecimal(0),
    adjustedDays: toDecimal(0),
    availableDays: toDecimal(upfrontEntitlement),
  });

  if (upfrontEntitlement > 0 && performedBy) {
    await createBalanceTransaction({
      employeeId: employee._id,
      leaveTypeId,
      year,
      transactionType: 'ACCRUAL',
      days: upfrontEntitlement,
      note: `Upfront entitlement for ${year}`,
      performedBy,
    });
  }

  return balance;
};

const persistBalanceSnapshot = async (balance, snapshot) => {
  balance.applySnapshot(snapshot);
  await balance.save();
  return balance;
};

const calculateLeaveDays = async (startDate, endDate, session, employeeId) => {
  const employee = await getEmployeeById(employeeId);
  const normalizedStart = startOfUtcDay(asDate(startDate));
  const normalizedEnd = startOfUtcDay(asDate(endDate));

  if (normalizedStart > normalizedEnd) {
    throw createHttpError(400, 'Start date cannot be after end date');
  }

  const holidayKeys = await getHolidayKeySet(employee, normalizedStart, normalizedEnd);
  const weekendDayIndices = await getWeekendDayIndices(employee._id, normalizedStart);
  const dates = enumerateDates(normalizedStart, normalizedEnd);

  if (session !== 'FULL_DAY' && dateKey(normalizedStart) === dateKey(normalizedEnd)) {
    const onlyDate = dates[0];
    const isWeekend = weekendDayIndices.includes(onlyDate.getUTCDay());
    const isHoliday = holidayKeys.has(dateKey(onlyDate));
    return isWeekend || isHoliday ? 0 : 0.5;
  }

  const workingDays = dates.filter((currentDate) => {
    const currentKey = dateKey(currentDate);
    return !weekendDayIndices.includes(currentDate.getUTCDay()) && !holidayKeys.has(currentKey);
  });

  return roundNumber(workingDays.length);
};

const checkLeaveBalance = async (employeeId, leaveTypeId, requestedDays, year) => {
  const balance = await EmployeeLeaveBalance.findOne({
    employeeId,
    leaveTypeId,
    year,
    deletedAt: null,
  });

  const availableDays = balance
    ? subtractNumbers(
        addNumbers(balance.entitledDays, balance.carriedForwardDays, balance.adjustedDays),
        balance.usedDays,
        balance.pendingDays
      )
    : 0;
  const shortfall = Math.max(roundNumber(requestedDays - availableDays), 0);

  return {
    sufficient: shortfall === 0,
    availableDays: roundNumber(availableDays),
    shortfall,
  };
};

const validateLeaveOverlap = async ({ employeeId, startDate, endDate, session, excludeRequestId = null }) => {
  const overlapQuery = {
    employeeId,
    deletedAt: null,
    status: { $in: ACTIVE_LEAVE_STATUSES },
    startDate: { $lte: endOfUtcDay(endDate) },
    endDate: { $gte: startOfUtcDay(startDate) },
  };

  if (excludeRequestId) {
    overlapQuery._id = { $ne: excludeRequestId };
  }

  const overlappingRequests = await Leave.find(overlapQuery);

  for (const existingRequest of overlappingRequests) {
    const singleDayRequested = dateKey(startDate) === dateKey(endDate);
    const singleDayExisting = dateKey(existingRequest.startDate) === dateKey(existingRequest.endDate);

    if (singleDayRequested && singleDayExisting && session !== 'FULL_DAY' && existingRequest.session !== 'FULL_DAY') {
      if (dateKey(existingRequest.startDate) !== dateKey(startDate)) {
        continue;
      }

      if (existingRequest.session === session) {
        throw createHttpError(400, 'A leave request already exists for this half-day session');
      }

      continue;
    }

    throw createHttpError(400, 'You already have an overlapping leave request');
  }
};

const resolveReviewerRecipients = async (employee) => {
  if (employee.manager) {
    const manager = await Employee.findById(employee.manager).populate('userId', 'email role');
    if (manager?.userId) {
      return [manager.userId];
    }
  }

  return User.find({
    role: { $in: ['superadmin', 'admin', 'hr_manager', 'hr', 'hr_officer', 'subadmin', 'team_lead'] },
    isActive: true,
  });
};

const applyLeave = async (employeeId, payload, actorUser) => {
  const employee = await getEmployeeById(employeeId);
  const leaveType = await LeaveType.findById(payload.leaveTypeId);

  if (!leaveType || !leaveType.isActive) {
    throw createHttpError(400, 'Leave type is inactive or unavailable');
  }

  if (
    leaveType.applicableGender &&
    leaveType.applicableGender !== 'ALL' &&
    leaveType.applicableGender !== String(employee.gender || '').toUpperCase()
  ) {
    throw createHttpError(400, 'This leave type is not applicable to the employee');
  }

  const startDate = startOfUtcDay(asDate(payload.startDate));
  const endDate = startOfUtcDay(asDate(payload.endDate));
  const today = startOfUtcDay(new Date());

  if (startDate > endDate) {
    throw createHttpError(400, 'Start date cannot be after end date');
  }

  if (startDate < today && !leaveType.retroactiveAllowed && !PRIVILEGED_RETROACTIVE_ROLES.includes(actorUser.role)) {
    throw createHttpError(400, 'Retroactive leave can only be submitted by HR or Admin');
  }

  const noticeDays = Math.floor((startDate - today) / (1000 * 60 * 60 * 24));
  if (noticeDays < leaveType.minDaysNotice) {
    throw createHttpError(400, `This leave requires at least ${leaveType.minDaysNotice} day(s) notice`);
  }

  await validateLeaveOverlap({
    employeeId: employee._id,
    startDate,
    endDate,
    session: payload.session || 'FULL_DAY',
  });

  const policies = await getApplicablePoliciesForEmployee(employee, leaveType._id);

  const nonProbationEligiblePolicy = policies.find((policy) => !policy.probationEligible);
  if (isEmployeeOnProbation(employee, today) && nonProbationEligiblePolicy) {
    throw createHttpError(400, 'This leave is not available during probation');
  }

  const totalDays = await calculateLeaveDays(startDate, endDate, payload.session || 'FULL_DAY', employee._id);
  if (totalDays <= 0) {
    throw createHttpError(400, 'Selected dates do not include any working day');
  }

  const maxDaysPerRequest = toNumber(leaveType.maxDaysPerRequest);
  if (maxDaysPerRequest > 0 && totalDays > maxDaysPerRequest) {
    throw createHttpError(400, `This leave type is capped at ${maxDaysPerRequest} day(s) per request`);
  }

  const documentRequiredAfterDays = toNumber(leaveType.documentRequiredAfterDays);
  const documentMissing =
    !payload.documentUrl &&
    (leaveType.requiresDocument || (documentRequiredAfterDays > 0 && totalDays > documentRequiredAfterDays));
  const year = getCurrentYear(startDate);
  const balance = await ensureBalanceRecord({
    employee,
    leaveTypeId: leaveType._id,
    year,
    performedBy: actorUser._id,
  });
  const balanceCheck = await checkLeaveBalance(employee._id, leaveType._id, totalDays, year);

  const enforcePaidBalance =
    leaveType.isPaid && !leaveType.allowNegativeBalance && policies.length > 0;

  if (!balanceCheck.sufficient && enforcePaidBalance) {
    throw createHttpError(
      400,
      `Insufficient leave balance. Available: ${balanceCheck.availableDays}, shortfall: ${balanceCheck.shortfall}`
    );
  }

  const leaveRequest = await Leave.create({
    employeeId: employee._id,
    leaveTypeId: leaveType._id,
    startDate,
    endDate,
    totalDays: toDecimal(totalDays),
    session: payload.session || 'FULL_DAY',
    reason: payload.reason,
    documentUrl: payload.documentUrl || null,
    status: 'PENDING',
    appliedAt: new Date(),
    isEmergency: Boolean(payload.isEmergency),
  });

  await persistBalanceSnapshot(balance, {
    entitledDays: balance.entitledDays,
    usedDays: balance.usedDays,
    pendingDays: addNumbers(balance.pendingDays, totalDays),
    carriedForwardDays: balance.carriedForwardDays,
    adjustedDays: balance.adjustedDays,
  });

  await createBalanceTransaction({
    employeeId: employee._id,
    leaveTypeId: leaveType._id,
    year,
    transactionType: 'DEDUCTION',
    days: -totalDays,
    referenceId: leaveRequest._id,
    note: 'Pending leave request submitted',
    performedBy: actorUser._id,
  });

  await createLeaveRequestLog({
    leaveRequestId: leaveRequest._id,
    action: 'CREATED',
    performedBy: actorUser._id,
    newStatus: 'PENDING',
    note: documentMissing ? 'Supporting document is still pending' : null,
  });

  const reviewerRecipients = await resolveReviewerRecipients(employee);
  await sendNotification({
    recipients: reviewerRecipients,
    event: 'leave.applied',
    title: 'New leave request submitted',
    message: `${employee.firstName} ${employee.lastName} requested ${totalDays} day(s) of ${leaveType.name}.`,
    link: `/leaves?request=${leaveRequest._id}`,
    metadata: {
      leaveRequestId: leaveRequest._id.toString(),
      employeeId: employee._id.toString(),
    },
  });

  if (documentMissing) {
    await sendNotification({
      recipients: [employee.userId],
      event: 'leave.document_missing',
      title: 'Supporting document still needed',
      message: `Your ${leaveType.name} request is saved, but HR still needs the supporting document.`,
      link: `/leaves?request=${leaveRequest._id}`,
      metadata: {
        leaveRequestId: leaveRequest._id.toString(),
      },
    });
  }

  return leaveRequest;
};

const submitLeaveForReview = async (requestId, reviewerUser, note = null) => {
  const leaveRequest = await Leave.findById(requestId);

  if (!leaveRequest || leaveRequest.deletedAt) {
    throw createHttpError(404, 'Leave request not found');
  }

  if (leaveRequest.status !== 'PENDING') {
    throw createHttpError(400, 'Only pending requests can move into review');
  }

  await assertEmployeeScope(reviewerUser, leaveRequest.employeeId);

  leaveRequest.status = 'UNDER_REVIEW';
  leaveRequest.reviewedBy = reviewerUser._id;
  leaveRequest.reviewedAt = new Date();
  leaveRequest.reviewerNote = note || leaveRequest.reviewerNote;
  await leaveRequest.save();

  await createLeaveRequestLog({
    leaveRequestId: leaveRequest._id,
    action: 'SUBMITTED',
    performedBy: reviewerUser._id,
    note,
    oldStatus: 'PENDING',
    newStatus: 'UNDER_REVIEW',
  });

  return leaveRequest;
};

const createAttendanceForApprovedLeave = async (leaveRequest) => {
  const dates = enumerateDates(leaveRequest.startDate, leaveRequest.endDate);

  for (const currentDate of dates) {
    await Attendance.findOneAndUpdate(
      {
        employeeId: leaveRequest.employeeId,
        date: startOfUtcDay(currentDate),
      },
      {
        $set: {
          employeeId: leaveRequest.employeeId,
          date: startOfUtcDay(currentDate),
          status: 'ON_LEAVE',
          note: `On leave (${leaveRequest.session})`,
        },
      },
      {
        upsert: true,
        new: true,
        setDefaultsOnInsert: true,
      }
    );
  }
};

const approveLeave = async (requestId, reviewerUser, note = null, options = {}) => {
  const leaveRequest = await Leave.findById(requestId).populate('leaveTypeId');

  if (!leaveRequest || leaveRequest.deletedAt) {
    throw createHttpError(404, 'Leave request not found');
  }

  if (!['PENDING', 'UNDER_REVIEW'].includes(leaveRequest.status) && !options.force) {
    throw createHttpError(400, `Leave request is already ${leaveRequest.status}`);
  }

  await assertEmployeeScope(reviewerUser, leaveRequest.employeeId);

  const employee = await getEmployeeById(leaveRequest.employeeId);
  const year = getCurrentYear(leaveRequest.startDate);
  const balance = await ensureBalanceRecord({
    employee,
    leaveTypeId: leaveRequest.leaveTypeId._id,
    year,
    performedBy: reviewerUser._id,
  });
  const totalDays = toNumber(leaveRequest.totalDays);
  const oldStatus = leaveRequest.status;

  leaveRequest.status = 'APPROVED';
  leaveRequest.reviewedBy = reviewerUser._id;
  leaveRequest.reviewedAt = new Date();
  leaveRequest.reviewerNote = note || leaveRequest.reviewerNote;
  leaveRequest.autoApproved = Boolean(options.autoApproved);
  await leaveRequest.save();

  await persistBalanceSnapshot(balance, {
    entitledDays: balance.entitledDays,
    usedDays: addNumbers(balance.usedDays, totalDays),
    pendingDays: Math.max(subtractNumbers(balance.pendingDays, totalDays), 0),
    carriedForwardDays: balance.carriedForwardDays,
    adjustedDays: balance.adjustedDays,
  });

  await createAttendanceForApprovedLeave(leaveRequest);

  await createLeaveRequestLog({
    leaveRequestId: leaveRequest._id,
    action: 'APPROVED',
    performedBy: reviewerUser._id,
    note,
    oldStatus,
    newStatus: 'APPROVED',
  });

  await sendNotification({
    recipients: [employee.userId],
    event: 'leave.approved',
    title: 'Leave approved',
    message: `Your ${leaveRequest.leaveTypeId.name} request from ${dateKey(leaveRequest.startDate)} to ${dateKey(
      leaveRequest.endDate
    )} has been approved.`,
    link: `/leaves?request=${leaveRequest._id}`,
    metadata: {
      leaveRequestId: leaveRequest._id.toString(),
    },
  });

  return leaveRequest;
};

const rejectLeave = async (requestId, reviewerUser, note) => {
  if (!note) {
    throw createHttpError(400, 'Rejection note is required');
  }

  const leaveRequest = await Leave.findById(requestId).populate('leaveTypeId');

  if (!leaveRequest || leaveRequest.deletedAt) {
    throw createHttpError(404, 'Leave request not found');
  }

  if (!['PENDING', 'UNDER_REVIEW'].includes(leaveRequest.status)) {
    throw createHttpError(400, `Leave request is already ${leaveRequest.status}`);
  }

  await assertEmployeeScope(reviewerUser, leaveRequest.employeeId);

  const employee = await getEmployeeById(leaveRequest.employeeId);
  const year = getCurrentYear(leaveRequest.startDate);
  const balance = await ensureBalanceRecord({
    employee,
    leaveTypeId: leaveRequest.leaveTypeId._id,
    year,
    performedBy: reviewerUser._id,
  });
  const totalDays = toNumber(leaveRequest.totalDays);
  const oldStatus = leaveRequest.status;

  leaveRequest.status = 'REJECTED';
  leaveRequest.reviewedBy = reviewerUser._id;
  leaveRequest.reviewedAt = new Date();
  leaveRequest.reviewerNote = note;
  await leaveRequest.save();

  await persistBalanceSnapshot(balance, {
    entitledDays: balance.entitledDays,
    usedDays: balance.usedDays,
    pendingDays: Math.max(subtractNumbers(balance.pendingDays, totalDays), 0),
    carriedForwardDays: balance.carriedForwardDays,
    adjustedDays: balance.adjustedDays,
  });

  await createBalanceTransaction({
    employeeId: employee._id,
    leaveTypeId: leaveRequest.leaveTypeId._id,
    year,
    transactionType: 'REINSTATEMENT',
    days: totalDays,
    referenceId: leaveRequest._id,
    note: 'Pending leave request was rejected',
    performedBy: reviewerUser._id,
  });

  await createLeaveRequestLog({
    leaveRequestId: leaveRequest._id,
    action: 'REJECTED',
    performedBy: reviewerUser._id,
    note,
    oldStatus,
    newStatus: 'REJECTED',
  });

  await sendNotification({
    recipients: [employee.userId],
    event: 'leave.rejected',
    title: 'Leave rejected',
    message: `Your ${leaveRequest.leaveTypeId.name} request was rejected. Note: ${note}`,
    link: `/leaves?request=${leaveRequest._id}`,
    metadata: {
      leaveRequestId: leaveRequest._id.toString(),
    },
  });

  return leaveRequest;
};

const getRemainingLeaveDaysForCancellation = async (leaveRequest, fromDate) => {
  const effectiveStartDate = startOfUtcDay(asDate(fromDate));

  if (effectiveStartDate > startOfUtcDay(leaveRequest.endDate)) {
    return 0;
  }

  return calculateLeaveDays(
    effectiveStartDate,
    leaveRequest.endDate,
    leaveRequest.session,
    leaveRequest.employeeId
  );
};

const cancelLeave = async (requestId, actingUser, note = null, requestedAction = null) => {
  const leaveRequest = await Leave.findById(requestId).populate('leaveTypeId');

  if (!leaveRequest || leaveRequest.deletedAt) {
    throw createHttpError(404, 'Leave request not found');
  }

  await assertEmployeeScope(actingUser, leaveRequest.employeeId);

  const employee = await getEmployeeById(leaveRequest.employeeId);
  const today = startOfUtcDay(new Date());
  const leaveStarts = startOfUtcDay(leaveRequest.startDate);
  const isEmployeeActor = employee.userId?._id?.toString() === actingUser._id.toString();
  const year = getCurrentYear(leaveRequest.startDate);
  const balance = await ensureBalanceRecord({
    employee,
    leaveTypeId: leaveRequest.leaveTypeId._id,
    year,
    performedBy: actingUser._id,
  });
  let reinstatementDays = 0;
  let nextStatus = requestedAction === 'withdraw' ? 'WITHDRAWN' : 'CANCELLED';
  const oldStatus = leaveRequest.status;

  if (['PENDING', 'UNDER_REVIEW'].includes(leaveRequest.status)) {
    reinstatementDays = toNumber(leaveRequest.totalDays);
    await persistBalanceSnapshot(balance, {
      entitledDays: balance.entitledDays,
      usedDays: balance.usedDays,
      pendingDays: Math.max(subtractNumbers(balance.pendingDays, reinstatementDays), 0),
      carriedForwardDays: balance.carriedForwardDays,
      adjustedDays: balance.adjustedDays,
    });
  } else if (leaveRequest.status === 'APPROVED') {
    if (leaveStarts > today && isEmployeeActor) {
      reinstatementDays = toNumber(leaveRequest.totalDays);
      nextStatus = 'WITHDRAWN';
    } else {
      if (!COMPANY_WIDE_ROLES.includes(actingUser.role)) {
        throw createHttpError(403, 'Only HR or Admin can cancel an in-progress or past approved leave');
      }

      if (!note) {
        throw createHttpError(400, 'Cancellation reason is required for approved leave');
      }

      const tomorrow = new Date(today);
      tomorrow.setUTCDate(tomorrow.getUTCDate() + 1);
      reinstatementDays = await getRemainingLeaveDaysForCancellation(leaveRequest, tomorrow);
    }

    await persistBalanceSnapshot(balance, {
      entitledDays: balance.entitledDays,
      usedDays: Math.max(subtractNumbers(balance.usedDays, reinstatementDays), 0),
      pendingDays: balance.pendingDays,
      carriedForwardDays: balance.carriedForwardDays,
      adjustedDays: balance.adjustedDays,
    });

    const futureDate = leaveStarts > today ? leaveStarts : new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate() + 1));
    await Attendance.deleteMany({
      employeeId: leaveRequest.employeeId,
      date: { $gte: futureDate },
      status: 'ON_LEAVE',
    });
  } else {
    throw createHttpError(400, `Leave request cannot be ${requestedAction || 'cancelled'} from ${leaveRequest.status}`);
  }

  leaveRequest.status = nextStatus;
  leaveRequest.reviewedBy = actingUser._id;
  leaveRequest.reviewedAt = new Date();
  leaveRequest.reviewerNote = note || leaveRequest.reviewerNote;
  await leaveRequest.save();

  await createBalanceTransaction({
    employeeId: employee._id,
    leaveTypeId: leaveRequest.leaveTypeId._id,
    year,
    transactionType: 'REINSTATEMENT',
    days: reinstatementDays,
    referenceId: leaveRequest._id,
    note: note || `${nextStatus} leave request`,
    performedBy: actingUser._id,
  });

  await createLeaveRequestLog({
    leaveRequestId: leaveRequest._id,
    action: nextStatus === 'WITHDRAWN' ? 'WITHDRAWN' : 'CANCELLED',
    performedBy: actingUser._id,
    note,
    oldStatus,
    newStatus: nextStatus,
  });

  if (!isEmployeeActor) {
    await sendNotification({
      recipients: [employee.userId],
      event: 'leave.cancelled',
      title: 'Leave updated',
      message: `Your leave request was ${nextStatus.toLowerCase()}. ${note || ''}`.trim(),
      link: `/leaves?request=${leaveRequest._id}`,
      metadata: {
        leaveRequestId: leaveRequest._id.toString(),
      },
    });
  }

  return leaveRequest;
};

const adjustLeaveBalance = async ({ employeeId, leaveTypeId, year, days, reason, performedBy }) => {
  if (!reason) {
    throw createHttpError(400, 'Adjustment reason is required');
  }

  const employee = await getEmployeeById(employeeId);
  const balance = await ensureBalanceRecord({
    employee,
    leaveTypeId,
    year,
    performedBy,
  });

  await persistBalanceSnapshot(balance, {
    entitledDays: balance.entitledDays,
    usedDays: balance.usedDays,
    pendingDays: balance.pendingDays,
    carriedForwardDays: balance.carriedForwardDays,
    adjustedDays: addNumbers(balance.adjustedDays, days),
  });

  await createBalanceTransaction({
    employeeId,
    leaveTypeId,
    year,
    transactionType: 'MANUAL_ADJUSTMENT',
    days,
    note: reason,
    performedBy,
  });

  return balance;
};

const resolveShiftForAttendance = async (employeeId, attendanceDate) => getEffectiveShift(employeeId, attendanceDate);

const checkIn = async (user, payload = {}) => {
  const employee = await resolveEmployeeForUser(user);
  const attendanceModuleActive = await getSettingValue('attendance_module_active', true);

  if (!attendanceModuleActive) {
    throw createHttpError(400, 'Attendance module is not active');
  }

  const today = startOfUtcDay(new Date());
  const existingRecord = await Attendance.findOne({ employeeId: employee._id, date: today });

  if (existingRecord?.checkInTime) {
    throw createHttpError(400, 'You have already checked in today');
  }

  const shift = await resolveShiftForAttendance(employee._id, today);
  const now = new Date();
  let status = payload.status || 'PRESENT';

  if (shift?.startTime) {
    const [hours, minutes] = shift.startTime.split(':').map(Number);
    const shiftStart = new Date(today);
    shiftStart.setUTCHours(hours, minutes + (shift.gracePeriodMinutes || 0), 0, 0);

    if (now > shiftStart) {
      status = 'LATE';
    }
  }

  return Attendance.findOneAndUpdate(
    { employeeId: employee._id, date: today },
    {
      $set: {
        employeeId: employee._id,
        date: today,
        checkInTime: now,
        checkInIp: payload.ip || null,
        checkInLocation: payload.location || null,
        note: payload.note || null,
        shiftId: shift?._id || null,
        status,
      },
    },
    { upsert: true, new: true, setDefaultsOnInsert: true }
  );
};

const checkOut = async (user) => {
  const employee = await resolveEmployeeForUser(user);
  const today = startOfUtcDay(new Date());
  const attendance = await Attendance.findOne({ employeeId: employee._id, date: today });

  if (!attendance?.checkInTime) {
    throw createHttpError(400, 'Check-in is required before check-out');
  }

  if (attendance.checkOutTime) {
    throw createHttpError(400, 'You have already checked out today');
  }

  const now = new Date();
  const shift = attendance.shiftId ? await Shift.findById(attendance.shiftId) : await resolveShiftForAttendance(employee._id, today);
  const workingHours = roundNumber((now - attendance.checkInTime) / (1000 * 60 * 60));
  const shiftHours = toNumber(shift?.totalHours);

  attendance.checkOutTime = now;
  attendance.workingHours = toDecimal(workingHours);
  attendance.overtimeHours = toDecimal(Math.max(workingHours - shiftHours, 0));

  if (shift?.endTime) {
    const [hours, minutes] = shift.endTime.split(':').map(Number);
    const scheduledEnd = new Date(today);
    scheduledEnd.setUTCHours(hours, minutes, 0, 0);

    if (shift.isOvernight) {
      scheduledEnd.setUTCDate(scheduledEnd.getUTCDate() + 1);
    }

    if (now < scheduledEnd && attendance.status === 'PRESENT') {
      attendance.status = 'EARLY_DEPARTURE';
    } else if (!attendance.status || attendance.status === 'ABSENT') {
      attendance.status = 'PRESENT';
    }
  }

  await attendance.save();
  return attendance;
};

const runMonthlyAccrual = async (year, month, performedBy) => {
  const employees = await Employee.find({ isActive: true }).populate('customRole', 'roleName permissions');
  const leaveTypes = await LeaveType.find({ isActive: true });
  let createdTransactions = 0;

  for (const employee of employees) {
    for (const leaveType of leaveTypes) {
      const policies = await getApplicablePoliciesForEmployee(employee, leaveType._id);

      for (const policy of policies) {
        if (!policy.probationEligible && isEmployeeOnProbation(employee)) {
          continue;
        }

        const shouldAccrueMonthly = policy.accrualType === 'MONTHLY';
        const shouldAccrueQuarterly = policy.accrualType === 'QUARTERLY' && [1, 4, 7, 10].includes(month);

        if (!shouldAccrueMonthly && !shouldAccrueQuarterly) {
          continue;
        }

        const cycleDays =
          policy.accrualType === 'MONTHLY'
            ? roundNumber(toNumber(policy.entitledDays) / 12)
            : roundNumber(toNumber(policy.entitledDays) / 4);
        const accrualNote = `${policy.accrualType} accrual for ${year}-${String(month).padStart(2, '0')}`;
        const existingTransaction = await LeaveBalanceTransaction.findOne({
          employeeId: employee._id,
          leaveTypeId: leaveType._id,
          year,
          transactionType: 'ACCRUAL',
          note: accrualNote,
        });

        if (existingTransaction) {
          continue;
        }

        const balance = await ensureBalanceRecord({
          employee,
          leaveTypeId: leaveType._id,
          year,
          performedBy,
        });

        await persistBalanceSnapshot(balance, {
          entitledDays: addNumbers(balance.entitledDays, cycleDays),
          usedDays: balance.usedDays,
          pendingDays: balance.pendingDays,
          carriedForwardDays: balance.carriedForwardDays,
          adjustedDays: balance.adjustedDays,
        });

        await createBalanceTransaction({
          employeeId: employee._id,
          leaveTypeId: leaveType._id,
          year,
          transactionType: 'ACCRUAL',
          days: cycleDays,
          note: accrualNote,
          performedBy,
        });

        createdTransactions += 1;
      }
    }
  }

  return {
    success: true,
    createdTransactions,
  };
};

const runYearEndProcess = async (newYear, performedBy) => {
  const oldYear = Number(newYear) - 1;
  const employees = await Employee.find({ isActive: true }).populate('customRole', 'roleName permissions');
  const leaveTypes = await LeaveType.find({ isActive: true });
  let processed = 0;

  for (const employee of employees) {
    for (const leaveType of leaveTypes) {
      const oldBalance = await EmployeeLeaveBalance.findOne({
        employeeId: employee._id,
        leaveTypeId: leaveType._id,
        year: oldYear,
        deletedAt: null,
      });
      const unusedDays = oldBalance
        ? Math.max(
            subtractNumbers(
              addNumbers(oldBalance.entitledDays, oldBalance.carriedForwardDays, oldBalance.adjustedDays),
              oldBalance.usedDays,
              oldBalance.pendingDays
            ),
            0
          )
        : 0;
      const carryForwardCap = toNumber(leaveType.carryForwardMaxDays);
      const carriedForwardDays = leaveType.carryForwardAllowed
        ? Math.min(unusedDays, carryForwardCap || unusedDays)
        : 0;

      const newBalance = await ensureBalanceRecord({
        employee,
        leaveTypeId: leaveType._id,
        year: newYear,
        performedBy,
      });
      const policies = await getApplicablePoliciesForEmployee(employee, leaveType._id);
      const upfrontDays = policies
        .filter((policy) => policy.accrualType === 'UPFRONT')
        .reduce((total, policy) => total + toNumber(policy.entitledDays), 0);

      await persistBalanceSnapshot(newBalance, {
        entitledDays: upfrontDays,
        usedDays: 0,
        pendingDays: 0,
        carriedForwardDays,
        adjustedDays: 0,
      });

      if (carriedForwardDays > 0) {
        await createBalanceTransaction({
          employeeId: employee._id,
          leaveTypeId: leaveType._id,
          year: newYear,
          transactionType: 'CARRY_FORWARD',
          days: carriedForwardDays,
          note: `Carry forward from ${oldYear}`,
          performedBy,
        });
      }

      const expiredDays = Math.max(unusedDays - carriedForwardDays, 0);
      if (expiredDays > 0) {
        await createBalanceTransaction({
          employeeId: employee._id,
          leaveTypeId: leaveType._id,
          year: oldYear,
          transactionType: 'EXPIRY',
          days: -expiredDays,
          note: `Expired at year end ${oldYear}`,
          performedBy,
        });
      }

      processed += 1;
    }
  }

  const users = await User.find({ isActive: true });
  await sendNotification({
    recipients: users,
    event: 'leave.year_end',
    title: 'Leave balances refreshed',
    message: `Your ${newYear} leave balances are ready, including any eligible carry-forward.`,
    link: '/leaves',
    metadata: {
      year: newYear,
    },
  });

  return {
    success: true,
    processed,
  };
};

const markAbsentees = async (referenceDate, performedBy) => {
  const targetDate = startOfUtcDay(asDate(referenceDate));
  const employees = await Employee.find({ isActive: true });
  let created = 0;

  for (const employee of employees) {
    const attendance = await Attendance.findOne({ employeeId: employee._id, date: targetDate });

    if (attendance) {
      continue;
    }

    const approvedLeave = await Leave.findOne({
      employeeId: employee._id,
      status: 'APPROVED',
      startDate: { $lte: targetDate },
      endDate: { $gte: targetDate },
    });

    if (approvedLeave) {
      continue;
    }

    await Attendance.create({
      employeeId: employee._id,
      date: targetDate,
      status: 'ABSENT',
      isManualEntry: true,
      manualEntryBy: performedBy,
      manualEntryReason: 'Auto-marked absent by scheduler',
    });
    created += 1;
  }

  return created;
};

const remindUpcomingLeaves = async (referenceDate = new Date()) => {
  const tomorrow = startOfUtcDay(referenceDate);
  tomorrow.setUTCDate(tomorrow.getUTCDate() + 1);
  const approvedLeaves = await Leave.find({
    status: 'APPROVED',
    startDate: {
      $gte: tomorrow,
      $lt: endOfUtcDay(tomorrow),
    },
  }).populate('leaveTypeId');

  for (const leaveRequest of approvedLeaves) {
    const employee = await getEmployeeById(leaveRequest.employeeId);
    await sendNotification({
      recipients: [employee.userId],
      event: 'leave.reminder',
      title: 'Leave starts tomorrow',
      message: `Reminder: your ${leaveRequest.leaveTypeId.name} starts on ${dateKey(leaveRequest.startDate)}.`,
      link: `/leaves?request=${leaveRequest._id}`,
      metadata: {
        leaveRequestId: leaveRequest._id.toString(),
      },
    });
  }

  return approvedLeaves.length;
};

const autoApproveOldPendingRequests = async (performedBy) => {
  const pendingAfterDays = Number(await getSettingValue('auto_approve_pending_after_days', 0));

  if (!pendingAfterDays) {
    return 0;
  }

  const threshold = new Date();
  threshold.setUTCDate(threshold.getUTCDate() - pendingAfterDays);
  const requests = await Leave.find({
    status: 'PENDING',
    createdAt: { $lte: threshold },
  });
  let approvedCount = 0;

  for (const request of requests) {
    await approveLeave(request._id, { _id: performedBy, role: 'admin' }, 'Auto-approved by scheduler', {
      autoApproved: true,
      force: false,
    });
    approvedCount += 1;
  }

  return approvedCount;
};

// ── Session-based tracking ────────────────────────────────────────────────────
// These functions power the Clock In / Pause / Resume / Clock Out flow.
// Legacy checkIn / checkOut remain intact for leave-module integrations.

/**
 * Clock In or Resume — creates a new work session for today.
 * Fails if a session is already running or the day is completed.
 */
const clockInSession = async (user, payload = {}) => {
  const employee = await resolveEmployeeForUser(user);
  const attendanceModuleActive = await getSettingValue('attendance_module_active', true);

  if (!attendanceModuleActive) {
    throw createHttpError(400, 'Attendance module is not active');
  }

  const today = startOfUtcDay(new Date());
  const existing = await Attendance.findOne({ employeeId: employee._id, date: today });

  // Only block if a session is already actively running — do NOT block on
  // isCompleted, because employees are allowed to clock in again after
  // clocking out (e.g. split shifts, return from field work, etc.).
  const hasActiveSession = existing?.sessions?.some((s) => !s.endTime);
  if (hasActiveSession) {
    throw createHttpError(400, 'A work session is already running');
  }

  const shift = await resolveShiftForAttendance(employee._id, today);
  const now = new Date();
  const newSession = { startTime: now, endTime: null, isManual: false };

  if (existing) {
    // Resume or re-clock-in — append a new session block and reopen the day.
    existing.sessions.push(newSession);
    existing.isCompleted = false; // reopen so the day accumulates correctly
    if (existing.status === 'ABSENT') existing.status = 'PRESENT';
    await existing.save();
    return existing;
  }

  // First clock-in of the day — create the daily record.
  let status = 'PRESENT';
  if (shift?.startTime) {
    const [hours, minutes] = shift.startTime.split(':').map(Number);
    const shiftStart = new Date(today);
    shiftStart.setUTCHours(hours, minutes + (shift.gracePeriodMinutes || 0), 0, 0);
    if (now > shiftStart) status = 'LATE';
  }

  return Attendance.create({
    employeeId: employee._id,
    date: today,
    sessions: [newSession],
    status,
    shiftId: shift?._id || null,
    checkInIp: payload.ip || null,
    checkInLocation: payload.location || null,
    note: payload.note || null,
  });
};

/**
 * Pause — closes the active session without completing the day.
 * The employee can resume later.
 */
const normalizeStopReason = (value) => {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  return trimmed ? trimmed.slice(0, 300) : null;
};

const normalizeStopSource = (value) => {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim().toUpperCase();
  return trimmed ? trimmed.slice(0, 40) : null;
};

const pauseCurrentSession = async (user, options = {}) => {
  const employee = await resolveEmployeeForUser(user);
  const today = startOfUtcDay(new Date());
  const attendance = await Attendance.findOne({ employeeId: employee._id, date: today });

  if (!attendance) throw createHttpError(400, 'No attendance record found for today');
  if (attendance.isCompleted) throw createHttpError(400, 'Clock-out has already been recorded for today');

  const activeSession = attendance.sessions.find((s) => !s.endTime);
  if (!activeSession) throw createHttpError(400, 'No active session to pause');

  activeSession.endTime = new Date();
  activeSession.stopReason = normalizeStopReason(options.stopReason);
  activeSession.stopSource = normalizeStopSource(options.stopSource);
  await attendance.save();
  return attendance;
};

/**
 * Clock Out — closes any open session and marks the day as completed.
 * Further session mutations by the employee are blocked after this.
 */
const clockOutSession = async (user, options = {}) => {
  const employee = await resolveEmployeeForUser(user);
  const today = startOfUtcDay(new Date());
  const attendance = await Attendance.findOne({ employeeId: employee._id, date: today }).populate('shiftId');

  if (!attendance) throw createHttpError(400, 'No attendance record found for today');
  if (attendance.isCompleted) throw createHttpError(400, 'You have already clocked out today');

  const now = new Date();
  const activeSession = attendance.sessions.find((s) => !s.endTime);
  if (activeSession) {
    activeSession.endTime = now;
    activeSession.stopReason = normalizeStopReason(options.stopReason);
    activeSession.stopSource = normalizeStopSource(options.stopSource) || 'MANUAL';
  }

  attendance.isCompleted = true;

  // Determine EARLY_DEPARTURE status if employee left before shift end.
  const shift = attendance.shiftId || (await resolveShiftForAttendance(employee._id, today));
  if (shift?.endTime) {
    const [hours, minutes] = shift.endTime.split(':').map(Number);
    const scheduledEnd = new Date(today);
    scheduledEnd.setUTCHours(hours, minutes, 0, 0);
    if (shift.isOvernight) scheduledEnd.setUTCDate(scheduledEnd.getUTCDate() + 1);
    if (now < scheduledEnd && attendance.status === 'PRESENT') {
      attendance.status = 'EARLY_DEPARTURE';
    }
  }

  await attendance.save();
  return attendance;
};

/**
 * Returns today's attendance record (with sessions) for the calling user.
 * Returns null when no record exists yet.
 */
const getTodayAttendance = async (user) => {
  const employee = await resolveEmployeeForUser(user);
  const today = startOfUtcDay(new Date());
  return Attendance.findOne({ employeeId: employee._id, date: today }).populate('shiftId');
};

/**
 * Manually adds a session block to an existing attendance record.
 * Requires attendance.manual permission and a non-empty reason.
 */
const addManualSessionToRecord = async (user, attendanceId, sessionData) => {
  const attendance = await Attendance.findById(attendanceId);
  if (!attendance) throw createHttpError(404, 'Attendance record not found');

  await assertEmployeeScope(user, attendance.employeeId);

  if (!sessionData.reason) {
    throw createHttpError(400, 'Reason is required for manual session entry');
  }
  if (!sessionData.startTime) {
    throw createHttpError(400, 'startTime is required');
  }

  const newSession = {
    startTime: new Date(sessionData.startTime),
    endTime: sessionData.endTime ? new Date(sessionData.endTime) : null,
    isManual: true,
  };

  attendance.sessions.push(newSession);
  attendance.isManualEntry = true;
  attendance.manualEntryBy = user._id;
  attendance.manualEntryReason = sessionData.reason;
  await attendance.save();
  return attendance;
};

module.exports = {
  ACTIVE_LEAVE_STATUSES,
  addManualSessionToRecord,
  adjustLeaveBalance,
  applyLeave,
  approveLeave,
  assertEmployeeScope,
  autoApproveOldPendingRequests,
  calculateLeaveDays,
  cancelLeave,
  checkIn,
  checkLeaveBalance,
  checkOut,
  clockInSession,
  clockOutSession,
  createBalanceTransaction,
  createLeaveRequestLog,
  dateKey,
  ensureBalanceRecord,
  getCurrentYear,
  getScopedEmployeeIds,
  getTodayAttendance,
  isCompanyWideRole,
  isTeamScopedRole,
  markAbsentees,
  pauseCurrentSession,
  rejectLeave,
  remindUpcomingLeaves,
  resolveEmployeeForUser,
  runMonthlyAccrual,
  runYearEndProcess,
  startOfUtcDay,
  submitLeaveForReview,
};
