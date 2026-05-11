const Employee = require('../models/Employee');
const Payroll = require('../models/Payroll');
const catchAsync = require('../utils/catchAsync');
const createHttpError = require('../utils/httpError');

const getOwnEmployee = async (userId) => {
  const employee = await Employee.findOne({ userId });

  if (!employee) {
    throw createHttpError(404, 'Employee profile not found');
  }

  return employee;
};

const getAllPayrolls = catchAsync(async (req, res) => {
  const query = {};

  if (req.query.month) {
    query.month = Number(req.query.month);
  }

  if (req.query.year) {
    query.year = Number(req.query.year);
  }

  if (req.query.employeeId) {
    query.employeeId = req.query.employeeId;
  }

  if (!['superadmin', 'admin', 'hr'].includes(req.user.role)) {
    const employee = await getOwnEmployee(req.user._id);
    query.employeeId = employee._id;
  }

  const payroll = await Payroll.find(query)
    .populate('employeeId', 'firstName lastName employeeCode designation department')
    .sort({ year: -1, month: -1 });

  res.status(200).json({
    success: true,
    count: payroll.length,
    data: payroll,
  });
});

const getPayroll = catchAsync(async (req, res) => {
  const payroll = await Payroll.findById(req.params.id).populate(
    'employeeId',
    'firstName lastName employeeCode designation department userId'
  );

  if (!payroll) {
    throw createHttpError(404, 'Payroll record not found');
  }

  if (!['superadmin', 'admin', 'hr'].includes(req.user.role)) {
    const employee = await getOwnEmployee(req.user._id);
    if (payroll.employeeId._id.toString() !== employee._id.toString()) {
      throw createHttpError(403, 'Not authorized to view this payroll record');
    }
  }

  res.status(200).json({
    success: true,
    data: payroll,
  });
});

const createPayroll = catchAsync(async (req, res) => {
  const { employeeId, month, year } = req.body;
  const employee = await Employee.findById(employeeId);

  if (!employee) {
    throw createHttpError(404, 'Employee not found');
  }

  const existingPayroll = await Payroll.findOne({ employeeId, month, year });
  const isExistingRecord = Boolean(existingPayroll);
  const payroll = existingPayroll || new Payroll(req.body);

  Object.assign(payroll, req.body);
  await payroll.save();

  const populatedPayroll = await Payroll.findById(payroll._id).populate(
    'employeeId',
    'firstName lastName employeeCode designation department'
  );

  res.status(isExistingRecord ? 200 : 201).json({
    success: true,
    data: populatedPayroll,
  });
});

const updatePayroll = catchAsync(async (req, res) => {
  const payroll = await Payroll.findById(req.params.id);

  if (!payroll) {
    throw createHttpError(404, 'Payroll record not found');
  }

  Object.assign(payroll, req.body);
  await payroll.save();

  const populatedPayroll = await Payroll.findById(payroll._id).populate(
    'employeeId',
    'firstName lastName employeeCode designation department'
  );

  res.status(200).json({
    success: true,
    data: populatedPayroll,
  });
});

const updatePayrollStatus = catchAsync(async (req, res) => {
  const payroll = await Payroll.findById(req.params.id);

  if (!payroll) {
    throw createHttpError(404, 'Payroll record not found');
  }

  payroll.paymentStatus = req.body.paymentStatus || payroll.paymentStatus;
  payroll.paymentDate = req.body.paymentDate || payroll.paymentDate;
  payroll.paymentMethod = req.body.paymentMethod || payroll.paymentMethod;
  await payroll.save();

  res.status(200).json({
    success: true,
    data: payroll,
  });
});

const submitTaxDeclaration = catchAsync(async (req, res) => {
  const payroll = await Payroll.findById(req.params.id);

  if (!payroll) {
    throw createHttpError(404, 'Payroll record not found');
  }

  if (!['superadmin', 'admin', 'hr'].includes(req.user.role)) {
    const employee = await getOwnEmployee(req.user._id);
    if (payroll.employeeId.toString() !== employee._id.toString()) {
      throw createHttpError(403, 'Not authorized to submit tax declaration for this record');
    }
  }

  const { hraExemption, section80C, section80D, homeLoanInterest, otherDeductions } = req.body;

  payroll.taxDeclaration = {
    hraExemption: Number(hraExemption || 0),
    section80C: Number(section80C || 0),
    section80D: Number(section80D || 0),
    homeLoanInterest: Number(homeLoanInterest || 0),
    otherDeductions: Number(otherDeductions || 0),
    submittedAt: new Date(),
    status: 'submitted',
  };

  await payroll.save();

  res.status(200).json({ success: true, data: payroll });
});

module.exports = {
  createPayroll,
  getAllPayrolls,
  getPayroll,
  updatePayroll,
  updatePayrollStatus,
  submitTaxDeclaration,
};
