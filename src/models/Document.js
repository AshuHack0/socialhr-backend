const mongoose = require('mongoose');

const { DOCUMENT_ACCESS_LEVELS, DOCUMENT_STATUSES, DOCUMENT_TYPES } = require('../config/constants');
const { ROLES } = require('../config/roles');

const documentSchema = new mongoose.Schema(
  {
    title: {
      type: String,
      required: true,
      trim: true,
    },
    description: {
      type: String,
      trim: true,
    },
    fileUrl: {
      type: String,
      required: true,
      trim: true,
    },
    fileName: {
      type: String,
      required: true,
      trim: true,
    },
    fileType: String,
    fileSize: Number,
    uploadedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    relatedTo: {
      model: {
        type: String,
        enum: ['Employee', 'Task', 'Leave'],
      },
      id: mongoose.Schema.Types.ObjectId,
    },
    accessLevel: {
      type: String,
      enum: DOCUMENT_ACCESS_LEVELS,
      default: 'private',
    },
    allowedRoles: [
      {
        type: String,
        enum: Object.values(ROLES),
      },
    ],
    tags: [String],
    // --- Enhanced fields (all optional for backward compatibility) ---
    documentType: {
      type: String,
      enum: DOCUMENT_TYPES,
    },
    templateName: {
      type: String,
      trim: true,
    },
    status: {
      type: String,
      enum: DOCUMENT_STATUSES,
      default: 'issued',
    },
    employeeId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Employee',
    },
    version: {
      type: Number,
      default: 1,
    },
    updatedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
    },
    isDeleted: {
      type: Boolean,
      default: false,
    },
  },
  {
    timestamps: true,
  }
);

documentSchema.index({ employeeId: 1, status: 1 });
documentSchema.index({ employeeId: 1, documentType: 1 });

module.exports = mongoose.model('Document', documentSchema);
