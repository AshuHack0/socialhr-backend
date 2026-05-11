const Conversation = require('../models/Conversation');
const Message = require('../models/Message');
const User = require('../models/User');
const { getIO } = require('../services/socketService');
const catchAsync = require('../utils/catchAsync');
const createHttpError = require('../utils/httpError');

const GROUP_CREATOR_ROLES = new Set(['superadmin', 'admin', 'hr_manager', 'hr_officer', 'hr']);
const CHAT_ATTACHMENT_TYPES = new Set(['image', 'video', 'file']);

const ensureConversationAccess = async (conversationId, userId) => {
  const conversation = await Conversation.findById(conversationId);

  if (!conversation) {
    throw createHttpError(404, 'Conversation not found');
  }

  const isParticipant = conversation.participants.some(
    (participant) => participant.toString() === userId.toString()
  );

  if (!isParticipant) {
    throw createHttpError(403, 'Not authorized to access this conversation');
  }

  return conversation;
};

const getAttachmentType = (mimeType = '') => {
  if (mimeType.startsWith('image/')) return 'image';
  if (mimeType.startsWith('video/')) return 'video';
  return 'file';
};

const normalizeMessageAttachments = (attachments = []) =>
  attachments
    .filter(Boolean)
    .map((attachment) => {
      if (typeof attachment === 'string') {
        return {
          url: attachment,
          name: attachment.split('/').pop() || 'Attachment',
          type: 'file',
        };
      }
      const url = String(attachment.url || attachment.fileUrl || '').trim();
      const name = String(attachment.name || attachment.fileName || 'Attachment').trim();
      const mimeType = String(attachment.mimeType || attachment.fileType || '').trim();
      const size = Number(attachment.size || attachment.fileSize || 0);
      const type = CHAT_ATTACHMENT_TYPES.has(attachment.type) ? attachment.type : getAttachmentType(mimeType);
      if (!url || !name) return null;
      return {
        url,
        name,
        mimeType,
        size: Number.isFinite(size) && size > 0 ? size : undefined,
        type,
      };
    })
    .filter(Boolean)
    .slice(0, 8);

const populateMessageForChat = (query) =>
  query
    .populate({
      path: 'senderId',
      select: 'email role employeeId',
      populate: {
        path: 'employeeId',
        select: 'firstName lastName employeeCode',
      },
    })
    .populate({
      path: 'replyTo',
      select: 'message attachments senderId createdAt',
      populate: {
        path: 'senderId',
        select: 'email role employeeId',
        populate: {
          path: 'employeeId',
          select: 'firstName lastName employeeCode',
        },
      },
    })
    .populate({
      path: 'readBy.userId',
      select: 'email role employeeId',
      populate: {
        path: 'employeeId',
        select: 'firstName lastName employeeCode',
      },
    });

const getConversations = catchAsync(async (req, res) => {
  const conversations = await Conversation.find({ participants: req.user._id })
    .populate({
      path: 'participants',
      select: 'email role employeeId',
      populate: {
        path: 'employeeId',
        select: 'firstName lastName employeeCode designation',
      },
    })
    .populate({
      path: 'lastMessage',
      populate: {
        path: 'senderId',
        select: 'email role employeeId',
      },
    })
    .sort({ updatedAt: -1 });

  res.status(200).json({
    success: true,
    count: conversations.length,
    data: conversations,
  });
});

const createConversation = catchAsync(async (req, res) => {
  const { participantIds = [], isGroup = false, groupName } = req.body;
  const participants = Array.from(new Set([req.user._id.toString(), ...participantIds.map((id) => id.toString())]));

  if (participants.length < 2) {
    throw createHttpError(400, 'At least two participants are required');
  }

  const usersCount = await User.countDocuments({ _id: { $in: participants }, isActive: true });
  if (usersCount !== participants.length) {
    throw createHttpError(400, 'One or more participants are invalid or inactive');
  }

  if (!isGroup && participants.length !== 2) {
    throw createHttpError(400, 'Direct conversations must include exactly two participants');
  }

  if (isGroup) {
    if (!GROUP_CREATOR_ROLES.has(req.user.role)) {
      throw createHttpError(403, 'Only HR can create group conversations');
    }

    if (participants.length < 3) {
      throw createHttpError(400, 'Group conversation needs at least three participants including you');
    }

    if (!String(groupName || '').trim()) {
      throw createHttpError(400, 'Group name is required');
    }
  }

  if (!isGroup) {
    const existingConversation = await Conversation.findOne({
      isGroup: false,
      participants: { $all: participants },
      $expr: { $eq: [{ $size: '$participants' }, participants.length] },
    }).populate({
      path: 'participants',
      select: 'email role employeeId',
      populate: {
        path: 'employeeId',
        select: 'firstName lastName employeeCode designation',
      },
    });

    if (existingConversation) {
      return res.status(200).json({
        success: true,
        data: existingConversation,
      });
    }
  }

  const conversation = await Conversation.create({
    participants,
    isGroup,
    groupName: isGroup ? String(groupName).trim() : undefined,
  });

  const populatedConversation = await Conversation.findById(conversation._id).populate({
    path: 'participants',
    select: 'email role employeeId',
    populate: {
      path: 'employeeId',
      select: 'firstName lastName employeeCode designation',
    },
  });

  res.status(201).json({
    success: true,
    data: populatedConversation,
  });
});

const getMessages = catchAsync(async (req, res) => {
  await ensureConversationAccess(req.params.conversationId, req.user._id);

  const messages = await Message.find({ conversationId: req.params.conversationId })
    .populate({
      path: 'senderId',
      select: 'email role employeeId',
      populate: {
        path: 'employeeId',
        select: 'firstName lastName employeeCode',
      },
    })
    .populate({
      path: 'replyTo',
      select: 'message attachments senderId createdAt',
      populate: {
        path: 'senderId',
        select: 'email role employeeId',
        populate: {
          path: 'employeeId',
          select: 'firstName lastName employeeCode',
        },
      },
    })
    .populate({
      path: 'readBy.userId',
      select: 'email role employeeId',
      populate: {
        path: 'employeeId',
        select: 'firstName lastName employeeCode',
      },
    })
    .sort({ createdAt: 1 });

  res.status(200).json({
    success: true,
    count: messages.length,
    data: messages,
  });
});

const sendMessage = catchAsync(async (req, res) => {
  const conversation = await ensureConversationAccess(req.params.conversationId, req.user._id);
  const directRecipient =
    conversation.isGroup === false
      ? conversation.participants.find((participant) => participant.toString() !== req.user._id.toString())
      : undefined;

  const attachments = normalizeMessageAttachments(req.body.attachments || []);
  const messageText = String(req.body.message || '').trim();
  if (!messageText && !attachments.length) {
    throw createHttpError(400, 'Message or attachment is required');
  }

  let replyTo = null;
  if (req.body.replyTo) {
    replyTo = await Message.findOne({
      _id: req.body.replyTo,
      conversationId: conversation._id,
    }).select('_id');
    if (!replyTo) {
      throw createHttpError(400, 'Reply message is not part of this conversation');
    }
  }

  const message = await Message.create({
    senderId: req.user._id,
    recipientId: directRecipient,
    conversationId: conversation._id,
    message: messageText,
    attachments,
    replyTo: replyTo?._id || null,
  });

  conversation.lastMessage = message._id;
  await conversation.save();

  const populatedMessage = await populateMessageForChat(Message.findById(message._id));

  const io = getIO();
  if (io) {
    io.to(`conversation:${conversation._id}`).emit('message:new', populatedMessage);
  }

  res.status(201).json({
    success: true,
    data: populatedMessage,
  });
});

const uploadMessageAttachment = catchAsync(async (req, res) => {
  if (!req.file) throw createHttpError(400, 'Attachment file is required');

  const requestBaseUrl = `${req.protocol}://${req.get('host')}`;
  const baseUrl = process.env.APP_URL || requestBaseUrl;
  const fileUrl = `${baseUrl}/uploads/chat/${req.file.filename}`;

  res.status(201).json({
    success: true,
    data: {
      url: fileUrl,
      name: req.file.originalname,
      mimeType: req.file.mimetype,
      size: req.file.size,
      type: getAttachmentType(req.file.mimetype),
    },
  });
});

const markConversationRead = catchAsync(async (req, res) => {
  const conversation = await ensureConversationAccess(req.params.conversationId, req.user._id);
  const now = new Date();
  const messagesToMark = await Message.find({
    conversationId: req.params.conversationId,
    senderId: { $ne: req.user._id },
    'readBy.userId': { $ne: req.user._id },
  }).select('_id');
  const messageIds = messagesToMark.map((message) => message._id);

  const result = await Message.updateMany(
    {
      _id: { $in: messageIds },
    },
    {
      isRead: true,
      readAt: now,
      $push: {
        readBy: {
          userId: req.user._id,
          readAt: now,
        },
      },
    }
  );

  const io = getIO();
  if (io && messageIds.length) {
    io.to(`conversation:${conversation._id}`).emit('messages:read', {
      conversationId: conversation._id,
      messageIds,
      readerId: req.user._id,
      readAt: now,
    });
  }

  res.status(200).json({
    success: true,
    data: {
      modifiedCount: result.modifiedCount,
      messageIds,
    },
  });
});

module.exports = {
  createConversation,
  getConversations,
  getMessages,
  markConversationRead,
  sendMessage,
  uploadMessageAttachment,
};
