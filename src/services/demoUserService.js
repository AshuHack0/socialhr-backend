const Employee = require('../models/Employee');
const User = require('../models/User');
const { ROLES } = require('../config/roles');

const DEMO_PASSWORD = 'password';

const DEMO_USERS = [
  {
    email: 'hr@socialhr.com',
    role: ROLES.HR,
    employee: {
      firstName: 'Demo',
      lastName: 'HR',
      employeeCode: 'HR0001',
      designation: 'HR Manager',
      department: 'hr',
      phoneNumber: '+91-9000000001',
      dateOfJoining: new Date('2024-01-15T00:00:00.000Z'),
    },
  },
  {
    email: 'employee@socialhr.com',
    role: ROLES.EMPLOYEE,
    employee: {
      firstName: 'Demo',
      lastName: 'Employee',
      employeeCode: 'EMP0002',
      designation: 'Software Engineer',
      department: 'developer',
      phoneNumber: '+91-9000000002',
      dateOfJoining: new Date('2024-02-01T00:00:00.000Z'),
    },
  },
];

const ensureDemoUser = async ({ email, role, employee: employeePayload }) => {
  let user = await User.findOne({ email }).select('+password');

  if (!user) {
    user = new User({
      email,
      password: DEMO_PASSWORD,
      role,
      isActive: true,
    });
  } else {
    user.role = role;
    user.isActive = true;

    const hasExpectedPassword = user.password
      ? await user.comparePassword(DEMO_PASSWORD)
      : false;

    if (!hasExpectedPassword) {
      user.password = DEMO_PASSWORD;
    }
  }

  await user.save();

  let employee = user.employeeId ? await Employee.findById(user.employeeId) : null;

  if (!employee) {
    employee = await Employee.findOne({ userId: user._id });
  }

  if (!employee) {
    employee = new Employee({ userId: user._id });
  }

  employee.userId = user._id;
  employee.firstName = employeePayload.firstName;
  employee.lastName = employeePayload.lastName;
  employee.employeeCode = employeePayload.employeeCode;
  employee.designation = employeePayload.designation;
  employee.department = employeePayload.department;
  employee.phoneNumber = employeePayload.phoneNumber;
  employee.dateOfJoining = employeePayload.dateOfJoining;
  employee.isActive = true;

  await employee.save();

  if (!user.employeeId || user.employeeId.toString() !== employee._id.toString()) {
    user.employeeId = employee._id;
    await user.save();
  }

  return user.email;
};

const ensureDemoUsers = async () => {
  if (process.env.NODE_ENV !== 'development') {
    return;
  }

  const ensuredUsers = [];

  for (const demoUser of DEMO_USERS) {
    const ensuredEmail = await ensureDemoUser(demoUser);
    ensuredUsers.push(ensuredEmail);
  }

  console.log(`Demo users ready: ${ensuredUsers.join(', ')}`);
};

module.exports = {
  ensureDemoUsers,
};
