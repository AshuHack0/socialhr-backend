const jwt = require('jsonwebtoken');
const { Server } = require('socket.io');

const { buildCorsOptions } = require('../config/cors');
const User = require('../models/User');

let io;
const onlineUsers = new Map();
const userLastActive = new Map();
const TRACKER_STATUSES = new Set(['ONLINE', 'TRACKING', 'INACTIVE', 'STOPPED']);

const cleanTrackerStatus = (payload = {}) => {
  const status = TRACKER_STATUSES.has(payload.status) ? payload.status : 'ONLINE';
  const elapsedMs = Number(payload.elapsedMs);

  return {
    status,
    running: Boolean(payload.running),
    inactive: Boolean(payload.inactive),
    elapsedMs: Number.isFinite(elapsedMs) && elapsedMs >= 0 ? elapsedMs : 0,
    durationLabel: String(payload.durationLabel || '00:00:00').slice(0, 20),
    note: String(payload.note || '').trim().slice(0, 160),
    deviceId: String(payload.deviceId || '').trim().slice(0, 120),
    sessionId: String(payload.sessionId || '').trim().slice(0, 120),
    updatedAt: new Date().toISOString(),
  };
};

const buildPresencePayload = (user) => ({
  userId: user._id.toString(),
  email: user.email,
  role: user.role,
  employee: user.employeeId
    ? {
        id: user.employeeId._id.toString(),
        firstName: user.employeeId.firstName,
        lastName: user.employeeId.lastName,
        employeeCode: user.employeeId.employeeCode,
        designation: user.employeeId.designation,
        department: user.employeeId.department,
        profilePicture: user.employeeId.profilePicture,
      }
    : null,
  connectedAt: new Date().toISOString(),
  tracker: cleanTrackerStatus(),
});

const getOnlineUsers = () =>
  Array.from(onlineUsers.values())
    .map((entry) => entry.user)
    .sort((left, right) => {
      const leftName = `${left.employee?.firstName || ''} ${left.employee?.lastName || ''}`.trim() || left.email;
      const rightName = `${right.employee?.firstName || ''} ${right.employee?.lastName || ''}`.trim() || right.email;
      return leftName.localeCompare(rightName);
    });

const emitPresence = () => {
  if (!io) return;
  io.emit('presence:online-users', {
    users: getOnlineUsers(),
    count: onlineUsers.size,
    lastActiveByUserId: Object.fromEntries(userLastActive),
  });
};

const initializeSocket = (server) => {
  io = new Server(server, {
    cors: buildCorsOptions(),
  });

  io.use(async (socket, next) => {
    const token = socket.handshake.auth && socket.handshake.auth.token;

    if (!token) {
      return next(new Error('Authentication required'));
    }

    try {
      const decoded = jwt.verify(token, process.env.JWT_SECRET);
      const user = await User.findById(decoded.id)
        .select('email role employeeId isActive')
        .populate('employeeId', 'firstName lastName employeeCode designation department profilePicture');

      if (!user || !user.isActive) {
        return next(new Error('Unauthorized'));
      }

      socket.user = user;
      socket.userId = user._id.toString();
      next();
    } catch (error) {
      next(new Error('Unauthorized'));
    }
  });

  io.on('connection', (socket) => {
    if (socket.userId) {
      socket.join(`user:${socket.userId}`);

      const existing = onlineUsers.get(socket.userId);
      if (existing) {
        existing.socketIds.add(socket.id);
      } else {
        onlineUsers.set(socket.userId, {
          socketIds: new Set([socket.id]),
          user: buildPresencePayload(socket.user),
        });
      }
    }

    userLastActive.delete(socket.userId);

    socket.on('conversation:join', (conversationId) => {
      socket.join(`conversation:${conversationId}`);
    });

    socket.on('conversation:leave', (conversationId) => {
      socket.leave(`conversation:${conversationId}`);
    });

    socket.on('tracker:status', (payload) => {
      const entry = onlineUsers.get(socket.userId);
      if (!entry) return;

      entry.user.tracker = cleanTrackerStatus(payload);
      emitPresence();
    });

    emitPresence();

    socket.on('disconnect', () => {
      const entry = onlineUsers.get(socket.userId);
      if (!entry) return;

      entry.socketIds.delete(socket.id);
      if (entry.socketIds.size === 0) {
        onlineUsers.delete(socket.userId);
        userLastActive.set(socket.userId, new Date().toISOString());
      }

      emitPresence();
    });
  });

  return io;
};

const getIO = () => io;

const getLiveTrackerByUserId = (userId) => {
  if (!userId) {
    return { connected: false, tracker: null };
  }

  const entry = onlineUsers.get(userId.toString());
  if (!entry) {
    return { connected: false, tracker: null };
  }

  return {
    connected: true,
    tracker: entry.user.tracker || cleanTrackerStatus(),
  };
};

const emitToUser = (userId, event, payload) => {
  if (!io || !userId) return false;
  io.to(`user:${userId.toString()}`).emit(event, payload);
  return true;
};

module.exports = {
  emitToUser,
  getLiveTrackerByUserId,
  getOnlineUsers,
  getIO,
  initializeSocket,
};
