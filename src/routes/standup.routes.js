const express = require('express');

const { getStandup, updateStandup } = require('../controllers/standupController');
const { protect } = require('../middleware/auth');
const { checkPermission } = require('../middleware/rbac');

const router = express.Router();

router.get('/', protect, checkPermission('standup.read'), getStandup);
router.put('/', protect, checkPermission('standup.manage'), updateStandup);

module.exports = router;
