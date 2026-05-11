const Attendance = require('../models/Attendance');
const Employee = require('../models/Employee');
const Leave = require('../models/Leave');
const LeaveType = require('../models/LeaveType');
const catchAsync = require('../utils/catchAsync');
const { getScopedEmployeeIds, startOfUtcDay } = require('../services/leaveAttendanceService');

const serializeCsv = (rows) => {
  if (!rows.length) {
    return '';
  }

  const headers = Object.keys(rows[0]);
  const body = rows.map((row) =>
    headers
      .map((header) => `"${String(row[header] ?? '').replace(/"/g, '""')}"`)
      .join(',')
  );

  return [headers.join(','), ...body].join('\n');
};

const sendExport = (res, filename, rows, format) => {
  const csv = serializeCsv(rows);
  const isExcel = format === 'excel';

  res.setHeader(
    'Content-Type',
    isExcel ? 'application/vnd.ms-excel; charset=utf-8' : 'text/csv; charset=utf-8'
  );
  res.setHeader('Content-Disposition', `attachment; filename="${filename}.${isExcel ? 'xls' : 'csv'}"`);
  res.status(200).send(csv);
};

const getLeaveSummaryReport = catchAsync(async (req, res) => {
  const scopedEmployeeIds = await getScopedEmployeeIds(req.user);
  const year = Number(req.query.year) || new Date().getUTCFullYear();
  const query = {
    employeeId: { $in: scopedEmployeeIds },
    status: 'APPROVED',
    startDate: {
      $gte: new Date(Date.UTC(year, 0, 1)),
      $lte: new Date(Date.UTC(year, 11, 31, 23, 59, 59, 999)),
    },
  };

  if (req.query.employee_id) {
    query.employeeId = req.query.employee_id;
  }

  const requests = await Leave.find(query).populate('employeeId', 'firstName lastName employeeCode department').populate('leaveTypeId', 'name code');
  const summary = requests.reduce((accumulator, request) => {
    const employeeKey = request.employeeId._id.toString();
    const leaveTypeKey = request.leaveTypeId._id.toString();

    if (!accumulator[employeeKey]) {
      accumulator[employeeKey] = {
        employee: request.employeeId,
        leaveTypes: {},
      };
    }

    accumulator[employeeKey].leaveTypes[leaveTypeKey] = {
      leaveType: request.leaveTypeId,
      usedDays:
        Number(accumulator[employeeKey].leaveTypes[leaveTypeKey]?.usedDays || 0) +
        Number(request.totalDays || 0),
    };

    return accumulator;
  }, {});

  res.status(200).json({
    success: true,
    data: Object.values(summary),
  });
});

const getAttendanceSummaryReport = catchAsync(async (req, res) => {
  const scopedEmployeeIds = await getScopedEmployeeIds(req.user);
  const month = Number(req.query.month) || new Date().getUTCMonth() + 1;
  const year = Number(req.query.year) || new Date().getUTCFullYear();
  const startDate = new Date(Date.UTC(year, month - 1, 1));
  const endDate = new Date(Date.UTC(year, month, 0, 23, 59, 59, 999));

  const records = await Attendance.find({
    employeeId: { $in: scopedEmployeeIds },
    date: { $gte: startDate, $lte: endDate },
  }).populate('employeeId', 'firstName lastName employeeCode department');

  const summary = records.reduce((accumulator, record) => {
    const employeeKey = record.employeeId._id.toString();

    if (!accumulator[employeeKey]) {
      accumulator[employeeKey] = {
        employee: record.employeeId,
        presentDays: 0,
        absentDays: 0,
        lateDays: 0,
        totalWorkingHours: 0,
      };
    }

    if (['PRESENT', 'LATE', 'EARLY_DEPARTURE', 'WORK_FROM_HOME'].includes(record.status)) {
      accumulator[employeeKey].presentDays += 1;
    }

    if (record.status === 'ABSENT') {
      accumulator[employeeKey].absentDays += 1;
    }

    if (record.status === 'LATE') {
      accumulator[employeeKey].lateDays += 1;
    }

    accumulator[employeeKey].totalWorkingHours += Number(record.workingHours || 0);
    return accumulator;
  }, {});

  res.status(200).json({
    success: true,
    data: Object.values(summary),
  });
});

const getLeaveCalendarReport = catchAsync(async (req, res) => {
  const scopedEmployeeIds = await getScopedEmployeeIds(req.user);
  const year = Number(req.query.year) || new Date().getUTCFullYear();
  const month = Number(req.query.month) || new Date().getUTCMonth() + 1;
  const startDate = new Date(Date.UTC(year, month - 1, 1));
  const endDate = new Date(Date.UTC(year, month, 0, 23, 59, 59, 999));
  const query = {
    employeeId: { $in: scopedEmployeeIds },
    status: 'APPROVED',
    startDate: { $lte: endDate },
    endDate: { $gte: startDate },
  };

  if (req.query.department_id) {
    const employeeIds = await Employee.find({ department: req.query.department_id }).distinct('_id');
    query.employeeId = { $in: employeeIds };
  }

  const requests = await Leave.find(query)
    .populate('employeeId', 'firstName lastName employeeCode department')
    .populate('leaveTypeId', 'name code');

  res.status(200).json({
    success: true,
    data: requests,
  });
});

const exportAttendanceReport = catchAsync(async (req, res) => {
  const scopedEmployeeIds = await getScopedEmployeeIds(req.user);
  const startDate = req.query.start_date ? startOfUtcDay(new Date(req.query.start_date)) : new Date(Date.UTC(new Date().getUTCFullYear(), new Date().getUTCMonth(), 1));
  const endDate = req.query.end_date ? startOfUtcDay(new Date(req.query.end_date)) : new Date();
  const records = await Attendance.find({
    employeeId: { $in: scopedEmployeeIds },
    date: { $gte: startDate, $lte: endDate },
  }).populate('employeeId', 'firstName lastName employeeCode department');

  const rows = records.map((record) => ({
    employeeCode: record.employeeId?.employeeCode,
    employeeName: `${record.employeeId?.firstName || ''} ${record.employeeId?.lastName || ''}`.trim(),
    department: record.employeeId?.department,
    date: record.date?.toISOString().slice(0, 10),
    status: record.status,
    checkInTime: record.checkInTime?.toISOString() || '',
    checkOutTime: record.checkOutTime?.toISOString() || '',
    workingHours: Number(record.workingHours || 0),
  }));

  sendExport(res, 'attendance-report', rows, req.query.format || 'csv');
});

const exportLeaveReport = catchAsync(async (req, res) => {
  const scopedEmployeeIds = await getScopedEmployeeIds(req.user);
  const year = Number(req.query.year) || new Date().getUTCFullYear();
  const requests = await Leave.find({
    employeeId: { $in: scopedEmployeeIds },
    startDate: {
      $gte: new Date(Date.UTC(year, 0, 1)),
      $lte: new Date(Date.UTC(year, 11, 31, 23, 59, 59, 999)),
    },
  }).populate('employeeId', 'firstName lastName employeeCode department').populate('leaveTypeId', 'name code');

  const rows = requests.map((request) => ({
    employeeCode: request.employeeId?.employeeCode,
    employeeName: `${request.employeeId?.firstName || ''} ${request.employeeId?.lastName || ''}`.trim(),
    department: request.employeeId?.department,
    leaveType: request.leaveTypeId?.name,
    startDate: request.startDate?.toISOString().slice(0, 10),
    endDate: request.endDate?.toISOString().slice(0, 10),
    totalDays: Number(request.totalDays || 0),
    status: request.status,
  }));

  sendExport(res, 'leave-report', rows, req.query.format || 'csv');
});

module.exports = {
  exportAttendanceReport,
  exportLeaveReport,
  getAttendanceSummaryReport,
  getLeaveCalendarReport,
  getLeaveSummaryReport,
};
