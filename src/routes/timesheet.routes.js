const express = require('express');

const {
  getTodayTimesheet,
  listTimesheets,
  upsertTodayTimesheet,
} = require('../controllers/timesheetController');
const { protect } = require('../middleware/auth');
const { checkPermission } = require('../middleware/rbac');

const router = express.Router();

router.get('/today', protect, checkPermission('timesheets.read'), getTodayTimesheet);
router.put('/today', protect, checkPermission('timesheets.write'), upsertTodayTimesheet);
router.get('/', protect, checkPermission('timesheets.read'), listTimesheets);

module.exports = router;
