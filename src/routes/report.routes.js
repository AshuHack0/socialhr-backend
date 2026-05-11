const express = require('express');

const {
  exportAttendanceReport,
  exportLeaveReport,
  getAttendanceSummaryReport,
  getLeaveCalendarReport,
  getLeaveSummaryReport,
} = require('../controllers/reportController');
const { protect } = require('../middleware/auth');
const { checkPermission } = require('../middleware/rbac');

const router = express.Router();

router.get('/leave-summary', protect, checkPermission('reports.read'), getLeaveSummaryReport);
router.get('/attendance-summary', protect, checkPermission('reports.read'), getAttendanceSummaryReport);
router.get('/leave-calendar', protect, checkPermission('reports.read'), getLeaveCalendarReport);
router.get('/attendance-export', protect, checkPermission('reports.export'), exportAttendanceReport);
router.get('/leave-export', protect, checkPermission('reports.export'), exportLeaveReport);

module.exports = router;
