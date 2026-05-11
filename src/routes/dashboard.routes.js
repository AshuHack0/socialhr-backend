const express = require('express');

const { getOverview } = require('../controllers/dashboardController');
const { protect } = require('../middleware/auth');
const { checkPermission } = require('../middleware/rbac');

const router = express.Router();

router.get('/overview', protect, checkPermission('dashboard.read'), getOverview);

module.exports = router;
