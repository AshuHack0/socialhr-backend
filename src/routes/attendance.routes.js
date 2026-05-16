const express = require('express');

const {
  addManualSession,
  checkInAttendance,
  checkOutAttendance,
  getAttendanceLeaderboard,
  getTodayAttendanceStatus,
  listAttendance,
  pauseAttendanceSession,
  startAttendanceSession,
  stopAttendanceSession,
  updateAttendanceManually,
} = require('../controllers/attendanceController');
const { protect } = require('../middleware/auth');
const { checkPermission } = require('../middleware/rbac');

const router = express.Router();

// ── Session-based tracking (new) ──────────────────────────────────────────────
// Literal routes must be declared before parameterised ones.

router.get('/today', protect, checkPermission('attendance.read'), getTodayAttendanceStatus);
router.get('/leaderboard', protect, checkPermission('attendance.read'), getAttendanceLeaderboard);
router.post('/session/start', protect, checkPermission('attendance.checkin'), startAttendanceSession);
router.post('/session/pause', protect, checkPermission('attendance.checkout'), pauseAttendanceSession);
router.post('/session/stop', protect, checkPermission('attendance.checkout'), stopAttendanceSession);
router.post('/:id/session/manual', protect, checkPermission('attendance.manual'), addManualSession);

// ── Legacy endpoints (kept for backward compatibility) ────────────────────────
router.post('/check-in', protect, checkPermission('attendance.checkin'), checkInAttendance);
router.post('/check-out', protect, checkPermission('attendance.checkout'), checkOutAttendance);

// ── Shared list + manual-correction endpoints ─────────────────────────────────
router.get('/', protect, checkPermission('attendance.read'), listAttendance);
router.put('/:id/manual', protect, checkPermission('attendance.manual'), updateAttendanceManually);

module.exports = router;
