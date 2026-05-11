const { body } = require('express-validator');

const { DOCUMENT_ACCESS_LEVELS, DOCUMENT_STATUSES, DOCUMENT_TYPES } = require('../config/constants');
const { ROLES } = require('../config/roles');

const createDocumentValidation = [
  body('title').trim().notEmpty().withMessage('Title is required'),
  body('fileUrl').trim().notEmpty().withMessage('File URL is required'),
  body('fileName').trim().notEmpty().withMessage('File name is required'),
  body('accessLevel').optional().isIn(DOCUMENT_ACCESS_LEVELS).withMessage('Invalid access level'),
  body('allowedRoles').optional().isArray().withMessage('allowedRoles must be an array'),
  body('allowedRoles.*').optional().isIn(Object.values(ROLES)).withMessage('Invalid role in allowedRoles'),
];

const createEmployeeDocumentValidation = [
  body('title').trim().notEmpty().withMessage('Title is required'),
  body('fileUrl').trim().notEmpty().withMessage('File URL is required'),
  body('fileName').trim().notEmpty().withMessage('File name is required'),
  body('employeeId').notEmpty().withMessage('Employee ID is required').isMongoId().withMessage('Invalid employee ID'),
  body('documentType').notEmpty().withMessage('Document type is required').isIn(DOCUMENT_TYPES).withMessage('Invalid document type'),
  body('status').optional().isIn(DOCUMENT_STATUSES).withMessage('Invalid status'),
  body('description').optional().trim(),
];

const updateEmployeeDocumentValidation = [
  body('title').optional().trim().notEmpty().withMessage('Title cannot be empty'),
  body('fileUrl').optional().trim().notEmpty().withMessage('File URL cannot be empty'),
  body('fileName').optional().trim().notEmpty().withMessage('File name cannot be empty'),
  body('documentType').optional().isIn(DOCUMENT_TYPES).withMessage('Invalid document type'),
  body('status').optional().isIn(DOCUMENT_STATUSES).withMessage('Invalid status'),
  body('description').optional().trim(),
];

const updateDocumentStatusValidation = [
  body('status').notEmpty().withMessage('Status is required').isIn(DOCUMENT_STATUSES).withMessage('Invalid status'),
];

module.exports = {
  createDocumentValidation,
  createEmployeeDocumentValidation,
  updateDocumentStatusValidation,
  updateEmployeeDocumentValidation,
};
