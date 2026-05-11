const Employee = require('../models/Employee');
const Task = require('../models/Task');
const catchAsync = require('../utils/catchAsync');
const createHttpError = require('../utils/httpError');

const getCurrentEmployee = async (userId) => {
  const employee = await Employee.findOne({ userId });

  if (!employee) {
    throw createHttpError(404, 'Employee profile not found');
  }

  return employee;
};

const canManageTask = (task, currentEmployeeId, role) => {
  const privilegedRoles = ['superadmin', 'admin', 'hr'];
  if (privilegedRoles.includes(role)) {
    return true;
  }

  return task.assignedTo.some((assignee) => assignee.toString() === currentEmployeeId.toString());
};

const getAllTasks = catchAsync(async (req, res) => {
  const query = {};

  if (req.query.status) {
    query.status = req.query.status;
  }

  if (req.query.priority) {
    query.priority = req.query.priority;
  }

  if (req.query.department) {
    query.department = req.query.department;
  }

  if (!['superadmin', 'admin', 'hr'].includes(req.user.role)) {
    const employee = await getCurrentEmployee(req.user._id);
    query.$or = [{ assignedTo: employee._id }, { department: employee.department }];
  }

  const tasks = await Task.find(query)
    .populate('assignedTo', 'firstName lastName employeeCode designation department')
    .populate('assignedBy', 'firstName lastName employeeCode')
    .populate('comments.userId', 'email role')
    .sort({ dueDate: 1, createdAt: -1 });

  res.status(200).json({
    success: true,
    count: tasks.length,
    data: tasks,
  });
});

const getTask = catchAsync(async (req, res) => {
  const task = await Task.findById(req.params.id)
    .populate('assignedTo', 'firstName lastName employeeCode designation department')
    .populate('assignedBy', 'firstName lastName employeeCode')
    .populate('comments.userId', 'email role');

  if (!task) {
    throw createHttpError(404, 'Task not found');
  }

  if (!['superadmin', 'admin', 'hr'].includes(req.user.role)) {
    const employee = await getCurrentEmployee(req.user._id);
    if (!canManageTask(task, employee._id, req.user.role)) {
      throw createHttpError(403, 'Not authorized to view this task');
    }
  }

  res.status(200).json({
    success: true,
    data: task,
  });
});

const createTask = catchAsync(async (req, res) => {
  const creatorEmployee = await getCurrentEmployee(req.user._id);

  const task = await Task.create({
    ...req.body,
    assignedBy: creatorEmployee._id,
  });

  const populatedTask = await Task.findById(task._id)
    .populate('assignedTo', 'firstName lastName employeeCode designation department')
    .populate('assignedBy', 'firstName lastName employeeCode');

  res.status(201).json({
    success: true,
    data: populatedTask,
  });
});

const updateTask = catchAsync(async (req, res) => {
  const task = await Task.findById(req.params.id);

  if (!task) {
    throw createHttpError(404, 'Task not found');
  }

  const currentEmployee = await getCurrentEmployee(req.user._id);

  if (!canManageTask(task, currentEmployee._id, req.user.role)) {
    throw createHttpError(403, 'Not authorized to update this task');
  }

  const { comment, ...updates } = req.body;
  delete updates.assignedBy;

  Object.assign(task, updates);

  if (comment) {
    task.comments.push({
      userId: req.user._id,
      comment,
    });
  }

  await task.save();

  const populatedTask = await Task.findById(task._id)
    .populate('assignedTo', 'firstName lastName employeeCode designation department')
    .populate('assignedBy', 'firstName lastName employeeCode')
    .populate('comments.userId', 'email role');

  res.status(200).json({
    success: true,
    data: populatedTask,
  });
});

const deleteTask = catchAsync(async (req, res) => {
  const task = await Task.findById(req.params.id);

  if (!task) {
    throw createHttpError(404, 'Task not found');
  }

  await task.deleteOne();

  res.status(200).json({
    success: true,
    message: 'Task deleted successfully',
  });
});

module.exports = {
  createTask,
  deleteTask,
  getAllTasks,
  getTask,
  updateTask,
};
