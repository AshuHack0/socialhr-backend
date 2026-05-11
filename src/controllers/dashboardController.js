const Conversation = require('../models/Conversation');
const Document = require('../models/Document');
const Employee = require('../models/Employee');
const Leave = require('../models/Leave');
const Message = require('../models/Message');
const Task = require('../models/Task');
const catchAsync = require('../utils/catchAsync');

const startOfDay = (date) => new Date(date.getFullYear(), date.getMonth(), date.getDate());

const getNextRecurringDate = (sourceDate, referenceDate) => {
  const recurringDate = new Date(sourceDate);

  if (Number.isNaN(recurringDate.getTime())) {
    return null;
  }

  let anniversaryDate = new Date(
    referenceDate.getFullYear(),
    recurringDate.getMonth(),
    recurringDate.getDate()
  );

  if (anniversaryDate < referenceDate) {
    anniversaryDate = new Date(
      referenceDate.getFullYear() + 1,
      recurringDate.getMonth(),
      recurringDate.getDate()
    );
  }

  return anniversaryDate;
};

const getOverview = catchAsync(async (req, res) => {
  const conversationIds = await Conversation.find({ participants: req.user._id }).distinct('_id');
  const today = startOfDay(new Date());
  const thirtyDaysFromNow = new Date(today);
  thirtyDaysFromNow.setDate(thirtyDaysFromNow.getDate() + 30);

  const [totalEmployees, pendingLeaves, activeTasks, totalDocuments, unreadMessages, recentEmployees, recentLeaves, recentTasks, anniversaryCandidates, birthdayCandidates] =
    await Promise.all([
      Employee.countDocuments({ isActive: true }),
      Leave.countDocuments({ status: 'PENDING', deletedAt: null }),
      Task.countDocuments({ status: { $ne: 'completed' } }),
      Document.countDocuments(),
      Message.countDocuments({
        conversationId: { $in: conversationIds },
        senderId: { $ne: req.user._id },
        isRead: false,
      }),
      Employee.find({ isActive: true })
        .select('firstName lastName employeeCode designation createdAt')
        .sort({ createdAt: -1 })
        .limit(5),
      Leave.find({ deletedAt: null })
        .populate('employeeId', 'firstName lastName employeeCode')
        .populate('leaveTypeId', 'name code')
        .sort({ createdAt: -1 })
        .limit(5),
      Task.find()
        .select('title status priority dueDate createdAt')
        .sort({ createdAt: -1 })
        .limit(5),
      Employee.find({ isActive: true, dateOfJoining: { $ne: null } })
        .select('firstName lastName employeeCode designation dateOfJoining')
        .sort({ dateOfJoining: 1 }),
      Employee.find({ isActive: true, dateOfBirth: { $ne: null } })
        .select('firstName lastName employeeCode designation dateOfBirth')
        .sort({ dateOfBirth: 1 }),
    ]);

  const upcomingAnniversaries = anniversaryCandidates
    .map((employee) => {
      const nextAnniversary = getNextRecurringDate(employee.dateOfJoining, today);

      if (!nextAnniversary || nextAnniversary > thirtyDaysFromNow) {
        return null;
      }

      return {
        ...employee.toObject(),
        nextAnniversary,
        yearsCompleted: nextAnniversary.getFullYear() - new Date(employee.dateOfJoining).getFullYear(),
      };
    })
    .filter(Boolean)
    .sort((left, right) => new Date(left.nextAnniversary) - new Date(right.nextAnniversary))
    .slice(0, 5);

  const upcomingBirthdays = birthdayCandidates
    .map((employee) => {
      const nextBirthday = getNextRecurringDate(employee.dateOfBirth, today);

      if (!nextBirthday || nextBirthday > thirtyDaysFromNow) {
        return null;
      }

      return {
        ...employee.toObject(),
        nextBirthday,
        ageTurning: nextBirthday.getFullYear() - new Date(employee.dateOfBirth).getFullYear(),
      };
    })
    .filter(Boolean)
    .sort((left, right) => new Date(left.nextBirthday) - new Date(right.nextBirthday))
    .slice(0, 5);

  res.status(200).json({
    success: true,
    data: {
      stats: {
        totalEmployees,
        pendingLeaves,
        activeTasks,
        totalDocuments,
        unreadMessages,
      },
      recent: {
        employees: recentEmployees,
        leaves: recentLeaves,
        tasks: recentTasks,
        anniversaries: upcomingAnniversaries,
        birthdays: upcomingBirthdays,
      },
    },
  });
});

module.exports = {
  getOverview,
};
