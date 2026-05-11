const { body } = require('express-validator');

const { DEPARTMENTS, TASK_PRIORITIES, TASK_STATUSES } = require('../config/constants');

const createTaskValidation = [
  body('title').trim().notEmpty().withMessage('Title is required'),
  body('description').trim().notEmpty().withMessage('Description is required'),
  body('assignedTo').optional().isArray().withMessage('assignedTo must be an array'),
  body('assignedTo.*').optional().isMongoId().withMessage('Each assignee must be a valid employee id'),
  body('department').optional().isIn(DEPARTMENTS).withMessage('Invalid department'),
  body('priority').optional().isIn(TASK_PRIORITIES).withMessage('Invalid priority'),
  body('status').optional().isIn(TASK_STATUSES).withMessage('Invalid status'),
  body('dueDate').optional().isISO8601().withMessage('Due date must be valid'),
];

module.exports = {
  createTaskValidation,
};
