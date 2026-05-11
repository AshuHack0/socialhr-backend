const express = require('express');

const { createRole, deleteRole, getAllRoles, updateRole } = require('../controllers/role.controller');
const { protect } = require('../middleware/auth');
const { checkPermission } = require('../middleware/rbac');

const router = express.Router();

router.use(protect);

router.get('/', checkPermission('roles.read'), getAllRoles);
router.post('/', checkPermission('roles.create'), createRole);
router.put('/:id', checkPermission('roles.update'), updateRole);
router.delete('/:id', checkPermission('roles.delete'), deleteRole);

module.exports = router;
