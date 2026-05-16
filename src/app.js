const compression = require('compression');
const cookieParser = require('cookie-parser');
const cors = require('cors');
const express = require('express');
const rateLimit = require('express-rate-limit');
const helmet = require('helmet');
const morgan = require('morgan');
const path = require('path');

const { initializeApp } = require('./config/bootstrap');
const { buildCorsOptions } = require('./config/cors');
const errorHandler = require('./middleware/errorHandler');

const authRoutes = require('./routes/auth.routes');
const attendanceRoutes = require('./routes/attendance.routes');
const dashboardRoutes = require('./routes/dashboard.routes');
const documentRoutes = require('./routes/document.routes');
const employeeDocumentRoutes = require('./routes/employeeDocument.routes');
const employeeRoutes = require('./routes/employee.routes');
const holidayRoutes = require('./routes/holiday.routes');
const leaveRoutes = require('./routes/leave.routes');
const leavePolicyRoutes = require('./routes/leavePolicy.routes');
const leaveRequestRoutes = require('./routes/leaveRequest.routes');
const leaveTypeRoutes = require('./routes/leaveType.routes');
const messageRoutes = require('./routes/message.routes');
const noticeboardRoutes = require('./routes/noticeboard.routes');
const notificationRoutes = require('./routes/notification.routes');
const payrollRoutes = require('./routes/payroll.routes');
const reportRoutes = require('./routes/report.routes');
const roleRoutes = require('./routes/role.routes');
const shiftRoutes = require('./routes/shift.routes');
const standupRoutes = require('./routes/standup.routes');
const trackerRoutes = require('./routes/tracker.routes');
const taskRoutes = require('./routes/task.routes');
const timesheetRoutes = require('./routes/timesheet.routes');

const app = express();

app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));
if (process.env.NODE_ENV !== 'test' && !process.env.JEST_WORKER_ID) {
  app.use(morgan('dev'));
}
app.use(cors(buildCorsOptions()));

// const limiter = rateLimit({
//   windowMs: Number(process.env.RATE_LIMIT_WINDOW_MS) || 15 * 60 * 1000,
//   max: Number(process.env.RATE_LIMIT_MAX_REQUESTS) || 100,
//   standardHeaders: true,
//   legacyHeaders: false,
//   message: {
//     success: false,
//     message: 'Too many requests from this IP, please try again later.',
//   },
// });

// app.use('/api', limiter);
app.use('/api', (req, res, next) => {
  if (req.method === 'OPTIONS') {
    return next();
  }

  initializeApp()
    .then(() => next())
    .catch(next);
});
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));
app.use(cookieParser());
app.use(compression());

app.get('/health', (req, res) => {
  res.status(200).json({
    success: true,
    status: 'OK',
    message: 'Server is running',
  });
});

app.use('/uploads', express.static(path.join(__dirname, '../uploads')));

app.use('/api/auth', authRoutes);
app.use('/api/attendance', attendanceRoutes);
app.use('/api/dashboard', dashboardRoutes);
app.use('/api/employees', employeeRoutes);
app.use('/api/holidays', holidayRoutes);
app.use('/api/leaves', leaveRoutes);
app.use('/api/leave-policies', leavePolicyRoutes);
app.use('/api/leave-requests', leaveRequestRoutes);
app.use('/api/leave-types', leaveTypeRoutes);
app.use('/api/tasks', taskRoutes);
app.use('/api/timesheets', timesheetRoutes);
app.use('/api/documents', documentRoutes);
app.use('/api/employee-documents', employeeDocumentRoutes);
app.use('/api/roles', roleRoutes);
app.use('/api/payroll', payrollRoutes);
app.use('/api/messages', messageRoutes);
app.use('/api/noticeboard', noticeboardRoutes);
app.use('/api/notifications', notificationRoutes);
app.use('/api/reports', reportRoutes);
app.use('/api/shifts', shiftRoutes);
app.use('/api/standup', standupRoutes);
app.use('/api/tracker', trackerRoutes);

app.use((req, res) => {
  res.status(404).json({
    success: false,
    message: 'Route not found',
  });
});

app.use(errorHandler);

module.exports = app;
