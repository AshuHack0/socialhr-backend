const express = require('express');

const { createTask, deleteTask, getAllTasks, getTask, updateTask } = require('../controllers/taskController');
const { protect } = require('../middleware/auth');
const { checkPermission } = require('../middleware/rbac');
const validate = require('../middleware/validation');
const { createTaskValidation } = require('../validators/taskValidators');

const router = express.Router();

router.get('/', protect, checkPermission('tasks.read'), getAllTasks);
router.get('/:id', protect, checkPermission('tasks.read'), getTask);
router.post('/', protect, checkPermission('tasks.create'), createTaskValidation, validate, createTask);
router.put('/:id', protect, checkPermission('tasks.update'), updateTask);
router.delete('/:id', protect, checkPermission('tasks.delete'), deleteTask);

module.exports = router;
