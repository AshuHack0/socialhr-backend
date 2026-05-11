const express = require('express');

const { listNotifications, markNotificationRead } = require('../controllers/notificationController');
const { protect } = require('../middleware/auth');
const { checkPermission } = require('../middleware/rbac');

const router = express.Router();

router.get('/', protect, checkPermission('notifications.read'), listNotifications);
router.put('/:id/read', protect, checkPermission('notifications.read'), markNotificationRead);

module.exports = router;
