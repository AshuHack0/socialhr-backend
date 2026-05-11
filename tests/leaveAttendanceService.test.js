jest.mock('../src/models/Attendance', () => ({
  create: jest.fn(),
  findOne: jest.fn(),
  findOneAndUpdate: jest.fn(),
  deleteMany: jest.fn(),
}));
jest.mock('../src/models/Employee', () => ({
  find: jest.fn(),
  findById: jest.fn(),
  findOne: jest.fn(),
}));
jest.mock('../src/models/EmployeeLeaveBalance', () => ({
  create: jest.fn(),
  findOne: jest.fn(),
}));
jest.mock('../src/models/EmployeeShiftAssignment', () => ({
  findOne: jest.fn(),
}));
jest.mock('../src/models/Holiday', () => ({
  find: jest.fn(),
}));
jest.mock('../src/models/Leave', () => ({
  create: jest.fn(),
  find: jest.fn(),
  findById: jest.fn(),
  findOne: jest.fn(),
}));
jest.mock('../src/models/LeaveBalanceTransaction', () => ({
  create: jest.fn(),
  findOne: jest.fn(),
}));
jest.mock('../src/models/LeavePolicy', () => ({
  find: jest.fn(),
}));
jest.mock('../src/models/LeaveRequestLog', () => ({
  create: jest.fn(),
}));
jest.mock('../src/models/LeaveType', () => ({
  find: jest.fn(),
  findById: jest.fn(),
}));
jest.mock('../src/models/Shift', () => ({
  findById: jest.fn(),
}));
jest.mock('../src/models/SystemSetting', () => ({
  findOne: jest.fn(),
}));
jest.mock('../src/models/User', () => ({
  find: jest.fn(),
  findOne: jest.fn(),
}));
jest.mock('../src/services/notificationService', () => ({
  sendNotification: jest.fn().mockResolvedValue([]),
}));

const Attendance = require('../src/models/Attendance');
const Employee = require('../src/models/Employee');
const EmployeeLeaveBalance = require('../src/models/EmployeeLeaveBalance');
const EmployeeShiftAssignment = require('../src/models/EmployeeShiftAssignment');
const Holiday = require('../src/models/Holiday');
const Leave = require('../src/models/Leave');
const LeaveBalanceTransaction = require('../src/models/LeaveBalanceTransaction');
const LeavePolicy = require('../src/models/LeavePolicy');
const LeaveRequestLog = require('../src/models/LeaveRequestLog');
const LeaveType = require('../src/models/LeaveType');
const SystemSetting = require('../src/models/SystemSetting');
const User = require('../src/models/User');
const service = require('../src/services/leaveAttendanceService');

const buildEmployeeQuery = (employee) => ({
  populate: jest.fn().mockReturnValue({
    populate: jest.fn().mockResolvedValue(employee),
  }),
});

const buildEmployeeListQuery = (employees) => ({
  populate: jest.fn().mockResolvedValue(employees),
});

const buildShiftQuery = (shift) => ({
  populate: jest.fn().mockReturnValue({
    sort: jest.fn().mockResolvedValue(shift ? { shiftId: shift } : null),
  }),
});

const buildPolicyQuery = (policies) => ({
  populate: jest.fn().mockResolvedValue(policies),
});

const buildLeavePopulateQuery = (leaveRequest) => ({
  populate: jest.fn().mockResolvedValue(leaveRequest),
});

const makeBalanceDoc = (overrides = {}) => ({
  entitledDays: overrides.entitledDays ?? 0,
  usedDays: overrides.usedDays ?? 0,
  pendingDays: overrides.pendingDays ?? 0,
  carriedForwardDays: overrides.carriedForwardDays ?? 0,
  adjustedDays: overrides.adjustedDays ?? 0,
  applySnapshot: jest.fn(function applySnapshot(snapshot) {
    Object.assign(this, snapshot);
  }),
  save: jest.fn().mockResolvedValue(true),
});

describe('leaveAttendanceService', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    SystemSetting.findOne.mockResolvedValue({ value: [0, 6] });
    User.findOne.mockResolvedValue({ _id: 'reviewer-1' });
  });

  it('calculateLeaveDays excludes weekends and holidays and supports half days', async () => {
    const employee = {
      _id: 'employee-1',
      department: 'developer',
      userId: { _id: 'user-1', email: 'employee@example.com' },
    };

    Employee.findById.mockReturnValue(buildEmployeeQuery(employee));
    EmployeeShiftAssignment.findOne.mockReturnValue(buildShiftQuery(null));
    Holiday.find.mockResolvedValue([
      { date: new Date('2026-03-19T00:00:00.000Z'), isRecurringYearly: false },
    ]);

    await expect(
      service.calculateLeaveDays('2026-03-17', '2026-03-21', 'FULL_DAY', 'employee-1')
    ).resolves.toBe(3);

    await expect(
      service.calculateLeaveDays('2026-03-17', '2026-03-17', 'HALF_DAY_AM', 'employee-1')
    ).resolves.toBe(0.5);
  });

  it('checkLeaveBalance returns availability, sufficiency, and shortfall', async () => {
    EmployeeLeaveBalance.findOne.mockResolvedValue({
      entitledDays: 12,
      carriedForwardDays: 3,
      adjustedDays: 1,
      usedDays: 5,
      pendingDays: 2,
    });

    const result = await service.checkLeaveBalance('employee-1', 'leave-type-1', 10, 2026);

    expect(result).toEqual({
      sufficient: false,
      availableDays: 9,
      shortfall: 1,
    });
  });

  it('runMonthlyAccrual credits monthly policies once per cycle', async () => {
    const employee = {
      _id: 'employee-1',
      department: 'developer',
      customRole: null,
      dateOfJoining: new Date('2024-01-01T00:00:00.000Z'),
    };
    const leaveType = { _id: 'leave-type-1', isActive: true };
    const balanceDoc = makeBalanceDoc();

    Employee.find.mockReturnValue(buildEmployeeListQuery([employee]));
    LeaveType.find.mockResolvedValue([leaveType]);
    LeavePolicy.find.mockReturnValue(
      buildPolicyQuery([
        {
          entitledDays: 24,
          accrualType: 'MONTHLY',
          probationEligible: true,
        },
      ])
    );
    EmployeeLeaveBalance.findOne.mockResolvedValueOnce(null);
    EmployeeLeaveBalance.create.mockResolvedValue(balanceDoc);
    LeaveBalanceTransaction.findOne.mockResolvedValue(null);
    LeaveBalanceTransaction.create.mockResolvedValue({});

    const result = await service.runMonthlyAccrual(2026, 4, 'reviewer-1');

    expect(result).toEqual({
      success: true,
      createdTransactions: 1,
    });
    expect(balanceDoc.applySnapshot).toHaveBeenCalledWith(
      expect.objectContaining({
        entitledDays: 2,
      })
    );
  });

  it('runYearEndProcess carries forward unused days and records expiry', async () => {
    const employee = {
      _id: 'employee-1',
      department: 'developer',
      customRole: null,
      dateOfJoining: new Date('2024-01-01T00:00:00.000Z'),
    };
    const leaveType = {
      _id: 'leave-type-1',
      isActive: true,
      carryForwardAllowed: true,
      carryForwardMaxDays: 5,
    };
    const oldBalance = {
      entitledDays: 20,
      carriedForwardDays: 0,
      adjustedDays: 0,
      usedDays: 10,
      pendingDays: 0,
    };
    const newBalanceDoc = makeBalanceDoc();

    Employee.find.mockReturnValue(buildEmployeeListQuery([employee]));
    LeaveType.find.mockResolvedValue([leaveType]);
    EmployeeLeaveBalance.findOne
      .mockResolvedValueOnce(oldBalance)
      .mockResolvedValueOnce(null);
    EmployeeLeaveBalance.create.mockResolvedValue(newBalanceDoc);
    LeavePolicy.find.mockReturnValue(
      buildPolicyQuery([
        {
          entitledDays: 20,
          accrualType: 'UPFRONT',
          probationEligible: true,
        },
      ])
    );
    LeaveBalanceTransaction.create.mockResolvedValue({});
    User.find.mockResolvedValue([]);

    const result = await service.runYearEndProcess(2026, 'reviewer-1');

    expect(result).toEqual({
      success: true,
      processed: 1,
    });
    expect(newBalanceDoc.applySnapshot).toHaveBeenCalledWith(
      expect.objectContaining({
        carriedForwardDays: 5,
        entitledDays: 20,
      })
    );
    expect(LeaveBalanceTransaction.create).toHaveBeenCalledWith(
      expect.objectContaining({
        transactionType: 'CARRY_FORWARD',
      })
    );
    expect(LeaveBalanceTransaction.create).toHaveBeenCalledWith(
      expect.objectContaining({
        transactionType: 'EXPIRY',
      })
    );
  });

  it('applyLeave followed by approveLeave updates balances and creates attendance records', async () => {
    const employee = {
      _id: 'employee-1',
      department: 'developer',
      gender: 'female',
      dateOfJoining: new Date('2024-01-01T00:00:00.000Z'),
      userId: { _id: 'user-1', email: 'employee@example.com' },
      customRole: null,
    };
    const leaveType = {
      _id: 'leave-type-1',
      name: 'Annual Leave',
      code: 'AL',
      isActive: true,
      applicableGender: 'ALL',
      retroactiveAllowed: false,
      minDaysNotice: 0,
      maxDaysPerRequest: 5,
      requiresDocument: false,
      documentRequiredAfterDays: null,
      allowNegativeBalance: false,
      isPaid: true,
    };
    const balanceDoc = makeBalanceDoc({
      entitledDays: 12,
    });
    const leaveRequest = {
      _id: 'leave-request-1',
      employeeId: 'employee-1',
      leaveTypeId: leaveType,
      startDate: new Date('2026-03-18T00:00:00.000Z'),
      endDate: new Date('2026-03-19T00:00:00.000Z'),
      totalDays: 2,
      session: 'FULL_DAY',
      status: 'PENDING',
      reviewerNote: null,
      save: jest.fn().mockResolvedValue(true),
    };

    Employee.findById.mockReturnValue(buildEmployeeQuery(employee));
    EmployeeShiftAssignment.findOne.mockReturnValue(buildShiftQuery(null));
    Holiday.find.mockResolvedValue([]);
    LeaveType.findById.mockResolvedValue(leaveType);
    LeavePolicy.find.mockReturnValue(
      buildPolicyQuery([
        {
          entitledDays: 12,
          accrualType: 'UPFRONT',
          probationEligible: true,
        },
      ])
    );
    EmployeeLeaveBalance.findOne
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce(balanceDoc)
      .mockResolvedValueOnce(balanceDoc);
    EmployeeLeaveBalance.create.mockResolvedValue(balanceDoc);
    Leave.find.mockResolvedValue([]);
    Leave.create.mockResolvedValue(leaveRequest);
    Leave.findById.mockReturnValue(buildLeavePopulateQuery(leaveRequest));
    LeaveBalanceTransaction.create.mockResolvedValue({});
    LeaveBalanceTransaction.findOne.mockResolvedValue(null);
    LeaveRequestLog.create.mockResolvedValue({});
    Attendance.findOneAndUpdate.mockResolvedValue({});

    await service.applyLeave(
      'employee-1',
      {
        leaveTypeId: 'leave-type-1',
        startDate: '2026-03-18',
        endDate: '2026-03-19',
        session: 'FULL_DAY',
        reason: 'Family event',
      },
      { _id: 'user-1', role: 'employee' }
    );

    await service.approveLeave('leave-request-1', { _id: 'reviewer-1', role: 'hr' }, 'Approved');

    expect(balanceDoc.applySnapshot).toHaveBeenCalledTimes(2);
    expect(Attendance.findOneAndUpdate).toHaveBeenCalledTimes(2);
    expect(leaveRequest.save).toHaveBeenCalled();
  });
});
