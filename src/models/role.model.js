const mongoose = require('mongoose');

const permissionSchema = new mongoose.Schema(
  {
    feature: {
      type: String,
      required: [true, 'Permission feature is required'],
      trim: true,
    },
    access: {
      type: String,
      enum: ['read', 'write', 'both'],
      required: [true, 'Permission access is required'],
    },
  },
  {
    _id: false,
  }
);

const roleSchema = new mongoose.Schema(
  {
    roleName: {
      type: String,
      required: [true, 'Role name is required'],
      unique: true,
      trim: true,
    },
    permissions: {
      type: [permissionSchema],
      default: [],
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
  },
  {
    timestamps: true,
  }
);

roleSchema.virtual('employees', {
  ref: 'Employee',
  localField: '_id',
  foreignField: 'customRole',
});

roleSchema.set('toJSON', { virtuals: true });
roleSchema.set('toObject', { virtuals: true });

module.exports = mongoose.model('Role', roleSchema);
