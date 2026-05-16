const jwt = require('jsonwebtoken');
const { Server } = require('socket.io');

const { buildCorsOptions } = require('../config/cors');
const User = require('../models/User');
const { logSocket } = require('../utils/socketLogger');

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
      logSocket('auth.rejected', { socketId: socket.id, reason: 'missing_token' });
      return next(new Error('Authentication required'));
    }

    try {
      const decoded = jwt.verify(token, process.env.JWT_SECRET);
      const user = await User.findById(decoded.id)
        .select('email role employeeId isActive')
        .populate('employeeId', 'firstName lastName employeeCode designation department profilePicture');

      if (!user || !user.isActive) {
        logSocket('auth.rejected', { socketId: socket.id, reason: 'inactive_or_missing_user' });
        return next(new Error('Unauthorized'));
      }

      socket.user = user;
      socket.userId = user._id.toString();
      logSocket('auth.ok', {
        socketId: socket.id,
        userId: socket.userId,
        email: user.email,
        role: user.role,
      });
      next();
    } catch (error) {
      logSocket('auth.rejected', {
        socketId: socket.id,
        reason: 'invalid_token',
        message: error.message,
      });
      next(new Error('Unauthorized'));
    }
  });

  io.on('connection', (socket) => {
    if (socket.userId) {
      socket.join(`user:${socket.userId}`);

      const existing = onlineUsers.get(socket.userId);
      if (existing) {
        existing.socketIds.add(socket.id);
        logSocket('connection.duplicate_tab', {
          socketId: socket.id,
          userId: socket.userId,
          tabs: existing.socketIds.size,
        });
      } else {
        onlineUsers.set(socket.userId, {
          socketIds: new Set([socket.id]),
          user: buildPresencePayload(socket.user),
        });
        logSocket('connection.online', {
          socketId: socket.id,
          userId: socket.userId,
          email: socket.user?.email,
          onlineCount: onlineUsers.size,
        });
      }
    }

    userLastActive.delete(socket.userId);

    socket.on('conversation:join', (conversationId) => {
      const roomId = String(conversationId || '').trim();
      if (!roomId) return;
      socket.join(`conversation:${roomId}`);
      logSocket('conversation.join', { socketId: socket.id, userId: socket.userId, conversationId: roomId });
    });

    socket.on('conversation:leave', (conversationId) => {
      const roomId = String(conversationId || '').trim();
      if (!roomId) return;
      socket.leave(`conversation:${roomId}`);
      logSocket('conversation.leave', { socketId: socket.id, userId: socket.userId, conversationId: roomId });
    });

    socket.on('tracker:status', (payload) => {
      const entry = onlineUsers.get(socket.userId);
      if (!entry) return;

      const tracker = cleanTrackerStatus(payload);
      entry.user.tracker = tracker;
      logSocket('tracker.status', {
        userId: socket.userId,
        socketId: socket.id,
        status: tracker.status,
        running: tracker.running,
        inactive: tracker.inactive,
        elapsedMs: tracker.elapsedMs,
        sessionId: tracker.sessionId,
      });
      emitPresence();
    });

    emitPresence();

    socket.on('disconnect', (reason) => {
      const entry = onlineUsers.get(socket.userId);
      if (!entry) return;

      entry.socketIds.delete(socket.id);
      if (entry.socketIds.size === 0) {
        onlineUsers.delete(socket.userId);
        userLastActive.set(socket.userId, new Date().toISOString());
        logSocket('connection.offline', {
          socketId: socket.id,
          userId: socket.userId,
          reason,
          onlineCount: onlineUsers.size,
        });
      } else {
        logSocket('connection.tab_closed', {
          socketId: socket.id,
          userId: socket.userId,
          reason,
          tabs: entry.socketIds.size,
        });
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
