import fs from 'node:fs';
import path from 'node:path';
import bcrypt from 'bcryptjs';
import mongoose from 'mongoose';
import { isMongoConnected } from '../config/db.ts';
import { UserModel } from '../models/User.ts';
import { ConversationModel } from '../models/Conversation.ts';
import { MessageModel } from '../models/Message.ts';
import { GroupModel } from '../models/Group.ts';
import { ChatRoomModel } from '../models/ChatRoom.ts';
import { NotificationModel } from '../models/Notification.ts';
import { AppError, isValidObjectId } from '../utils/errors.ts';
import { escapeRegex, sanitizePublicUser } from '../utils/sanitize.ts';
import type { PublicUserDTO } from '../utils/sanitize.ts';

export interface StoredUser {
  _id: string;
  name: string;
  username: string;
  email: string;
  password: string;
  avatar: string;
  bio: string;
  isOnline: boolean;
  lastSeen: string;
  privacy: {
    showOnlineStatus: boolean;
    showLastSeen: boolean;
    readReceipts: boolean;
  };
  themePreference: 'light' | 'dark';
  resetTokenHash: string | null;
  resetTokenExpires: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface StoredAttachment {
  url: string;
  name: string;
  mimeType: string;
  size: number;
}

export interface StoredMessage {
  _id: string;
  sender: string;
  conversation: string;
  content: string;
  messageType: 'text' | 'image' | 'file' | 'system';
  attachments: StoredAttachment[];
  status: 'sent' | 'delivered' | 'read';
  readBy: string[];
  replyTo: string | null;
  editedAt: string | null;
  deletedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface StoredConversation {
  _id: string;
  participants: string[];
  conversationType: 'private' | 'group' | 'room';
  group: string | null;
  room: string | null;
  lastMessage: string | null;
  unreadCounts: Record<string, number>;
  typingUsers?: { userId: string; name: string; expiresAt: string }[];
  createdAt: string;
  updatedAt: string;
}

export interface StoredGroup {
  _id: string;
  name: string;
  description: string;
  image: string;
  admin: string;
  members: string[];
  conversation: string;
  createdAt: string;
  updatedAt: string;
}

export interface StoredChatRoom {
  _id: string;
  name: string;
  description: string;
  topic: string;
  createdBy: string | null;
  members: string[];
  conversation: string;
  createdAt: string;
  updatedAt: string;
}

export interface StoredNotification {
  _id: string;
  recipient: string;
  sender: string | null;
  type: 'message' | 'group_invite' | 'group_message' | 'room_activity' | 'system';
  message: string;
  relatedConversation: string | null;
  isRead: boolean;
  createdAt: string;
  updatedAt: string;
}

interface LocalDatabaseState {
  users: StoredUser[];
  conversations: StoredConversation[];
  messages: StoredMessage[];
  groups: StoredGroup[];
  rooms: StoredChatRoom[];
  notifications: StoredNotification[];
}

export interface HydratedMessageDTO {
  id: string;
  sender: PublicUserDTO;
  conversationId: string;
  content: string;
  messageType: 'text' | 'image' | 'file' | 'system';
  attachments: StoredAttachment[];
  status: 'sent' | 'delivered' | 'read';
  readBy: string[];
  replyTo: {
    id: string;
    content: string;
    senderName: string;
    deleted: boolean;
  } | null;
  editedAt: string | null;
  deletedAt: string | null;
  createdAt: string;
}

export interface HydratedConversationDTO {
  id: string;
  conversationType: 'private' | 'group' | 'room';
  participants: PublicUserDTO[];
  unreadCount: number;
  lastMessage: HydratedMessageDTO | null;
  group: {
    id: string;
    name: string;
    description: string;
    image: string;
    adminId: string;
    memberCount: number;
  } | null;
  room: {
    id: string;
    name: string;
    description: string;
    topic: string;
    memberCount: number;
    isMember: boolean;
  } | null;
  updatedAt: string;
  createdAt: string;
}

function newId(): string {
  return new mongoose.Types.ObjectId().toString();
}

function getStoreFilePath(): string {
  return (
    process.env.LOCAL_STORE_PATH ||
    path.resolve(process.cwd(), '.data', 'syntecx-db.json')
  );
}

let cachedState: LocalDatabaseState | null = null;
let cachedPath: string | null = null;

function createEmptyState(): LocalDatabaseState {
  return {
    users: [],
    conversations: [],
    messages: [],
    groups: [],
    rooms: [],
    notifications: [],
  };
}

function loadLocalState(): LocalDatabaseState {
  const filePath = getStoreFilePath();
  if (cachedState && cachedPath === filePath) {
    return cachedState;
  }
  const dir = path.dirname(filePath);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  if (fs.existsSync(filePath)) {
    try {
      const raw = fs.readFileSync(filePath, 'utf8');
      const parsed = JSON.parse(raw) as Partial<LocalDatabaseState>;
      cachedState = {
        users: Array.isArray(parsed.users) ? parsed.users : [],
        conversations: Array.isArray(parsed.conversations) ? parsed.conversations : [],
        messages: Array.isArray(parsed.messages) ? parsed.messages : [],
        groups: Array.isArray(parsed.groups) ? parsed.groups : [],
        rooms: Array.isArray(parsed.rooms) ? parsed.rooms : [],
        notifications: Array.isArray(parsed.notifications) ? parsed.notifications : [],
      };
      cachedPath = filePath;
      return cachedState;
    } catch {
      cachedState = createEmptyState();
      cachedPath = filePath;
      return cachedState;
    }
  }
  cachedState = createEmptyState();
  cachedPath = filePath;
  saveLocalState(cachedState);
  return cachedState;
}

function saveLocalState(state: LocalDatabaseState): void {
  const filePath = getStoreFilePath();
  const dir = path.dirname(filePath);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  const tmpPath = `${filePath}.${process.pid}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(state, null, 2), 'utf8');
  fs.renameSync(tmpPath, filePath);
}

export function resetLocalStoreCache(): void {
  cachedState = null;
  cachedPath = null;
}

function unreadCountForUser(unreadCounts: any, userId: string): number {
  if (!unreadCounts) return 0;
  if (typeof unreadCounts.get === 'function') {
    return Number(unreadCounts.get(userId) || 0);
  }
  return Number(unreadCounts[userId] || 0);
}

async function hydrateMessageFromMongo(msgDoc: any): Promise<HydratedMessageDTO> {
  const senderObj =
    msgDoc.sender && typeof msgDoc.sender === 'object' && msgDoc.sender.username
      ? msgDoc.sender
      : await UserModel.findById(msgDoc.sender).lean();

  let replyPayload: HydratedMessageDTO['replyTo'] = null;
  if (msgDoc.replyTo) {
    const replyDoc: any =
      typeof msgDoc.replyTo === 'object' && msgDoc.replyTo.createdAt
        ? msgDoc.replyTo
        : await MessageModel.findById(msgDoc.replyTo).populate('sender', 'name').lean();
    if (replyDoc) {
      replyPayload = {
        id: String(replyDoc._id),
        content: replyDoc.deletedAt ? 'Message deleted' : String(replyDoc.content || ''),
        senderName: String(replyDoc.sender?.name || 'Member'),
        deleted: Boolean(replyDoc.deletedAt),
      };
    }
  }

  return {
    id: String(msgDoc._id),
    sender: senderObj
      ? sanitizePublicUser(senderObj)
      : {
          id: String(msgDoc.sender),
          name: 'Deleted User',
          username: 'deleted',
          avatar: '',
          bio: '',
          isOnline: false,
          lastSeen: null,
          createdAt: new Date().toISOString(),
        },
    conversationId: String(msgDoc.conversation),
    content: msgDoc.deletedAt ? 'This message was deleted' : String(msgDoc.content || ''),
    messageType: msgDoc.messageType || 'text',
    attachments: msgDoc.deletedAt ? [] : (msgDoc.attachments || []),
    status: msgDoc.status || 'sent',
    readBy: (msgDoc.readBy || []).map((id: any) => String(id)),
    replyTo: replyPayload,
    editedAt: msgDoc.editedAt ? new Date(msgDoc.editedAt).toISOString() : null,
    deletedAt: msgDoc.deletedAt ? new Date(msgDoc.deletedAt).toISOString() : null,
    createdAt: new Date(msgDoc.createdAt).toISOString(),
  };
}

function hydrateMessageFromLocal(msg: StoredMessage, state: LocalDatabaseState): HydratedMessageDTO {
  const sender = state.users.find((u) => u._id === msg.sender);
  let replyPayload: HydratedMessageDTO['replyTo'] = null;
  if (msg.replyTo) {
    const replyMsg = state.messages.find((m) => m._id === msg.replyTo);
    if (replyMsg) {
      const replySender = state.users.find((u) => u._id === replyMsg.sender);
      replyPayload = {
        id: replyMsg._id,
        content: replyMsg.deletedAt ? 'Message deleted' : replyMsg.content,
        senderName: replySender?.name || 'Member',
        deleted: Boolean(replyMsg.deletedAt),
      };
    }
  }

  return {
    id: msg._id,
    sender: sender
      ? sanitizePublicUser(sender)
      : {
          id: msg.sender,
          name: 'Member',
          username: 'member',
          avatar: '',
          bio: '',
          isOnline: false,
          lastSeen: null,
          createdAt: msg.createdAt,
        },
    conversationId: msg.conversation,
    content: msg.deletedAt ? 'This message was deleted' : msg.content,
    messageType: msg.messageType,
    attachments: msg.deletedAt ? [] : msg.attachments,
    status: msg.status,
    readBy: msg.readBy,
    replyTo: replyPayload,
    editedAt: msg.editedAt,
    deletedAt: msg.deletedAt,
    createdAt: msg.createdAt,
  };
}

export const dataStore = {
  async ensureDefaultRooms(): Promise<void> {
    const defaultRooms = [
      {
        name: 'General Lobby',
        topic: 'Community',
        description: 'Open workspace channel for team introductions, updates, and general discussion.',
      },
      {
        name: 'Engineering Hub',
        topic: 'Engineering',
        description: 'Architecture discussions, deployment workflows, and real-time troubleshooting.',
      },
      {
        name: 'Product & Design',
        topic: 'Design',
        description: 'UI reviews, design systems, usability feedback, and feature planning.',
      },
    ];

    if (isMongoConnected()) {
      const count = await ChatRoomModel.countDocuments();
      if (count > 0) return;
      for (const room of defaultRooms) {
        const conv = await ConversationModel.create({
          participants: [],
          conversationType: 'room',
          unreadCounts: {},
        });
        const createdRoom = await ChatRoomModel.create({
          name: room.name,
          topic: room.topic,
          description: room.description,
          createdBy: null,
          members: [],
          conversation: conv._id,
        });
        conv.room = createdRoom._id;
        await conv.save();
      }
      return;
    }

    const state = loadLocalState();
    if (state.rooms.length > 0) return;
    const now = new Date().toISOString();
    for (const room of defaultRooms) {
      const convId = newId();
      const roomId = newId();
      state.conversations.push({
        _id: convId,
        participants: [],
        conversationType: 'room',
        group: null,
        room: roomId,
        lastMessage: null,
        unreadCounts: {},
        createdAt: now,
        updatedAt: now,
      });
      state.rooms.push({
        _id: roomId,
        name: room.name,
        topic: room.topic,
        description: room.description,
        createdBy: null,
        members: [],
        conversation: convId,
        createdAt: now,
        updatedAt: now,
      });
    }
    saveLocalState(state);
  },

  async ensureStarterUsers(): Promise<void> {
    const starterMembers = [
      {
        name: 'Maya Lin',
        username: 'maya_lin',
        email: 'maya.lin@syntecx.dev',
        bio: 'Frontend Architect · UI Systems & Accessibility',
      },
      {
        name: 'Daniel Okafor',
        username: 'daniel_okafor',
        email: 'daniel.okafor@syntecx.dev',
        bio: 'Backend Engineer · Distributed APIs & Socket.io',
      },
      {
        name: 'Priya Nair',
        username: 'priya_nair',
        email: 'priya.nair@syntecx.dev',
        bio: 'Product Designer · Interaction & Design Systems',
      },
      {
        name: 'Lucas Silva',
        username: 'lucas_silva',
        email: 'lucas.silva@syntecx.dev',
        bio: 'Platform Engineer · Cloud Infrastructure & Reliability',
      },
    ];

    const starterPassword = process.env.STARTER_USER_PASSWORD || 'SyntecxMember#2026';

    if (isMongoConnected()) {
      const existingDocs = await UserModel.find({
        $or: [
          { username: { $in: starterMembers.map((m) => m.username) } },
          { email: { $in: starterMembers.map((m) => m.email) } },
        ],
      })
        .select('username email')
        .lean();

      const existingUsernames = new Set(existingDocs.map((d: any) => String(d.username).toLowerCase()));
      const existingEmails = new Set(existingDocs.map((d: any) => String(d.email).toLowerCase()));

      const missing = starterMembers.filter(
        (m) => !existingUsernames.has(m.username) && !existingEmails.has(m.email)
      );

      if (missing.length === 0) return;

      const passwordHash = await bcrypt.hash(starterPassword, 10);
      await UserModel.insertMany(
        missing.map((member) => ({
          name: member.name,
          username: member.username,
          email: member.email,
          password: passwordHash,
          avatar: '',
          bio: member.bio,
          isOnline: false,
          lastSeen: new Date(),
        }))
      );
      return;
    }

    const state = loadLocalState();
    const missingLocal = starterMembers.filter(
      (m) =>
        !state.users.some(
          (u) => u.username.toLowerCase() === m.username || u.email.toLowerCase() === m.email
        )
    );
    if (missingLocal.length === 0) return;

    const passwordHash = await bcrypt.hash(starterPassword, 10);
    const now = new Date().toISOString();
    for (const member of missingLocal) {
      state.users.push({
        _id: newId(),
        name: member.name,
        username: member.username,
        email: member.email,
        password: passwordHash,
        avatar: '',
        bio: member.bio,
        isOnline: false,
        lastSeen: now,
        privacy: {
          showOnlineStatus: true,
          showLastSeen: true,
          readReceipts: true,
        },
        themePreference: 'light',
        resetTokenHash: null,
        resetTokenExpires: null,
        createdAt: now,
        updatedAt: now,
      });
    }
    saveLocalState(state);
  },

  async findUserByEmailOrUsername(email: string, username: string): Promise<StoredUser | null> {
    if (isMongoConnected()) {
      const doc: any = await UserModel.findOne({
        $or: [{ email: email.toLowerCase() }, { username: username.toLowerCase() }],
      }).lean();
      return doc ? { ...doc, _id: String(doc._id) } : null;
    }
    const state = loadLocalState();
    return (
      state.users.find(
        (u) =>
          u.email.toLowerCase() === email.toLowerCase() ||
          u.username.toLowerCase() === username.toLowerCase()
      ) || null
    );
  },

  async findUserForLogin(identifier: string): Promise<StoredUser | null> {
    const clean = identifier.trim().toLowerCase();
    if (isMongoConnected()) {
      const doc: any = await UserModel.findOne({
        $or: [{ email: clean }, { username: clean }],
      })
        .select('+password')
        .lean();
      return doc ? { ...doc, _id: String(doc._id) } : null;
    }
    const state = loadLocalState();
    return (
      state.users.find(
        (u) => u.email.toLowerCase() === clean || u.username.toLowerCase() === clean
      ) || null
    );
  },

  async findUserById(userId: string, includeSecret = false): Promise<StoredUser | null> {
    if (!isValidObjectId(userId)) return null;
    if (isMongoConnected()) {
      const query = UserModel.findById(userId);
      if (includeSecret) query.select('+password +resetTokenHash +resetTokenExpires');
      const doc: any = await query.lean();
      return doc ? { ...doc, _id: String(doc._id) } : null;
    }
    const state = loadLocalState();
    return state.users.find((u) => u._id === userId) || null;
  },

  async findUserByEmail(email: string, includeReset = false): Promise<StoredUser | null> {
    const clean = email.trim().toLowerCase();
    if (isMongoConnected()) {
      const query = UserModel.findOne({ email: clean });
      if (includeReset) query.select('+resetTokenHash +resetTokenExpires');
      const doc: any = await query.lean();
      return doc ? { ...doc, _id: String(doc._id) } : null;
    }
    const state = loadLocalState();
    return state.users.find((u) => u.email.toLowerCase() === clean) || null;
  },

  async createUser(input: {
    name: string;
    username: string;
    email: string;
    passwordHash: string;
    avatar?: string;
  }): Promise<StoredUser> {
    if (isMongoConnected()) {
      const doc: any = await UserModel.create({
        name: input.name,
        username: input.username.toLowerCase(),
        email: input.email.toLowerCase(),
        password: input.passwordHash,
        avatar: input.avatar || '',
        isOnline: true,
        lastSeen: new Date(),
      });
      const obj = doc.toObject();
      return { ...obj, _id: String(obj._id) };
    }

    const state = loadLocalState();
    const now = new Date().toISOString();
    const user: StoredUser = {
      _id: newId(),
      name: input.name,
      username: input.username.toLowerCase(),
      email: input.email.toLowerCase(),
      password: input.passwordHash,
      avatar: input.avatar || '',
      bio: 'Available on Syntecx Chat',
      isOnline: true,
      lastSeen: now,
      privacy: {
        showOnlineStatus: true,
        showLastSeen: true,
        readReceipts: true,
      },
      themePreference: 'light',
      resetTokenHash: null,
      resetTokenExpires: null,
      createdAt: now,
      updatedAt: now,
    };
    state.users.push(user);
    saveLocalState(state);
    return user;
  },

  async updateUser(
    userId: string,
    patch: Partial<{
      name: string;
      bio: string;
      avatar: string;
      password: string;
      isOnline: boolean;
      lastSeen: Date | string;
      themePreference: 'light' | 'dark';
      privacy: Partial<StoredUser['privacy']>;
      resetTokenHash: string | null;
      resetTokenExpires: Date | string | null;
    }>
  ): Promise<StoredUser | null> {
    if (!isValidObjectId(userId)) return null;
    if (isMongoConnected()) {
      const update: Record<string, any> = {};
      if (patch.name !== undefined) update.name = patch.name;
      if (patch.bio !== undefined) update.bio = patch.bio;
      if (patch.avatar !== undefined) update.avatar = patch.avatar;
      if (patch.password !== undefined) update.password = patch.password;
      if (patch.isOnline !== undefined) update.isOnline = patch.isOnline;
      if (patch.lastSeen !== undefined) update.lastSeen = new Date(patch.lastSeen);
      if (patch.themePreference !== undefined) update.themePreference = patch.themePreference;
      if (patch.resetTokenHash !== undefined) update.resetTokenHash = patch.resetTokenHash;
      if (patch.resetTokenExpires !== undefined) {
        update.resetTokenExpires = patch.resetTokenExpires ? new Date(patch.resetTokenExpires) : null;
      }
      if (patch.privacy) {
        if (patch.privacy.showOnlineStatus !== undefined) {
          update['privacy.showOnlineStatus'] = patch.privacy.showOnlineStatus;
        }
        if (patch.privacy.showLastSeen !== undefined) {
          update['privacy.showLastSeen'] = patch.privacy.showLastSeen;
        }
        if (patch.privacy.readReceipts !== undefined) {
          update['privacy.readReceipts'] = patch.privacy.readReceipts;
        }
      }
      const doc: any = await UserModel.findByIdAndUpdate(
        userId,
        { $set: update },
        { new: true }
      ).lean();
      return doc ? { ...doc, _id: String(doc._id) } : null;
    }

    const state = loadLocalState();
    const user = state.users.find((u) => u._id === userId);
    if (!user) return null;
    if (patch.name !== undefined) user.name = patch.name;
    if (patch.bio !== undefined) user.bio = patch.bio;
    if (patch.avatar !== undefined) user.avatar = patch.avatar;
    if (patch.password !== undefined) user.password = patch.password;
    if (patch.isOnline !== undefined) user.isOnline = patch.isOnline;
    if (patch.lastSeen !== undefined) user.lastSeen = new Date(patch.lastSeen).toISOString();
    if (patch.themePreference !== undefined) user.themePreference = patch.themePreference;
    if (patch.resetTokenHash !== undefined) user.resetTokenHash = patch.resetTokenHash;
    if (patch.resetTokenExpires !== undefined) {
      user.resetTokenExpires = patch.resetTokenExpires
        ? new Date(patch.resetTokenExpires).toISOString()
        : null;
    }
    if (patch.privacy) {
      user.privacy = { ...user.privacy, ...patch.privacy };
    }
    user.updatedAt = new Date().toISOString();
    saveLocalState(state);
    return user;
  },

  async listUsers(options: {
    excludeUserId: string;
    search?: string;
    onlineOnly?: boolean;
    limit?: number;
  }): Promise<PublicUserDTO[]> {
    const limit = Math.min(Math.max(options.limit || 40, 1), 100);
    const search = (options.search || '').trim();

    if (isMongoConnected()) {
      const filter: Record<string, any> = {
        _id: { $ne: new mongoose.Types.ObjectId(options.excludeUserId) },
      };
      if (options.onlineOnly) {
        filter.isOnline = true;
        filter['privacy.showOnlineStatus'] = { $ne: false };
      }
      if (search) {
        const regex = new RegExp(escapeRegex(search), 'i');
        filter.$or = [{ name: regex }, { username: regex }];
      }
      const docs: any[] = await UserModel.find(filter)
        .sort({ isOnline: -1, name: 1 })
        .limit(limit)
        .lean();
      return docs.map(sanitizePublicUser);
    }

    const state = loadLocalState();
    const lower = search.toLowerCase();
    return state.users
      .filter((u) => {
        if (u._id === options.excludeUserId) return false;
        if (options.onlineOnly && (!u.isOnline || u.privacy.showOnlineStatus === false)) {
          return false;
        }
        if (lower) {
          return (
            u.name.toLowerCase().includes(lower) ||
            u.username.toLowerCase().includes(lower)
          );
        }
        return true;
      })
      .sort((a, b) => Number(b.isOnline) - Number(a.isOnline) || a.name.localeCompare(b.name))
      .slice(0, limit)
      .map(sanitizePublicUser);
  },

  async getOrCreatePrivateConversation(
    currentUserId: string,
    participantId: string
  ): Promise<HydratedConversationDTO> {
    if (!isValidObjectId(participantId)) {
      throw new AppError('Invalid participant ID', 400);
    }
    if (currentUserId === participantId) {
      throw new AppError('Cannot start a private conversation with yourself', 400);
    }
    const targetUser = await this.findUserById(participantId);
    if (!targetUser) {
      throw new AppError('User not found', 404);
    }

    if (isMongoConnected()) {
      let conv: any = await ConversationModel.findOne({
        conversationType: 'private',
        participants: { $all: [currentUserId, participantId], $size: 2 },
      }).lean();

      if (!conv) {
        const created = await ConversationModel.create({
          participants: [currentUserId, participantId],
          conversationType: 'private',
          unreadCounts: { [currentUserId]: 0, [participantId]: 0 },
        });
        conv = created.toObject();
      }
      return this.hydrateConversationById(String(conv._id), currentUserId);
    }

    const state = loadLocalState();
    let conv = state.conversations.find(
      (c) =>
        c.conversationType === 'private' &&
        c.participants.length === 2 &&
        c.participants.includes(currentUserId) &&
        c.participants.includes(participantId)
    );
    if (!conv) {
      const now = new Date().toISOString();
      conv = {
        _id: newId(),
        participants: [currentUserId, participantId],
        conversationType: 'private',
        group: null,
        room: null,
        lastMessage: null,
        unreadCounts: { [currentUserId]: 0, [participantId]: 0 },
        createdAt: now,
        updatedAt: now,
      };
      state.conversations.push(conv);
      saveLocalState(state);
    }
    return this.hydrateConversationById(conv._id, currentUserId);
  },

  async isUserInConversation(conversationId: string, userId: string): Promise<boolean> {
    if (!isValidObjectId(conversationId) || !isValidObjectId(userId)) return false;
    if (isMongoConnected()) {
      const exists = await ConversationModel.exists({
        _id: conversationId,
        participants: userId,
      });
      return Boolean(exists);
    }
    const state = loadLocalState();
    const conv = state.conversations.find((c) => c._id === conversationId);
    return Boolean(conv && conv.participants.includes(userId));
  },

  async hydrateConversationById(
    conversationId: string,
    viewerUserId: string
  ): Promise<HydratedConversationDTO> {
    if (!isValidObjectId(conversationId)) {
      throw new AppError('Invalid conversation ID', 400);
    }

    if (isMongoConnected()) {
      const conv: any = await ConversationModel.findById(conversationId)
        .populate('participants')
        .populate('group')
        .populate('room')
        .populate({ path: 'lastMessage', populate: { path: 'sender' } })
        .lean();
      if (!conv) throw new AppError('Conversation not found', 404);

      const lastMessage = conv.lastMessage
        ? await hydrateMessageFromMongo(conv.lastMessage)
        : null;

      return {
        id: String(conv._id),
        conversationType: conv.conversationType,
        participants: (conv.participants || []).map(sanitizePublicUser),
        unreadCount: unreadCountForUser(conv.unreadCounts, viewerUserId),
        lastMessage,
        group: conv.group
          ? {
              id: String(conv.group._id),
              name: conv.group.name,
              description: conv.group.description || '',
              image: conv.group.image || '',
              adminId: String(conv.group.admin),
              memberCount: (conv.group.members || []).length,
            }
          : null,
        room: conv.room
          ? {
              id: String(conv.room._id),
              name: conv.room.name,
              description: conv.room.description || '',
              topic: conv.room.topic || 'General',
              memberCount: (conv.room.members || []).length,
              isMember: (conv.room.members || []).some(
                (m: any) => String(m) === viewerUserId
              ),
            }
          : null,
        updatedAt: new Date(conv.updatedAt).toISOString(),
        createdAt: new Date(conv.createdAt).toISOString(),
      };
    }

    const state = loadLocalState();
    const conv = state.conversations.find((c) => c._id === conversationId);
    if (!conv) throw new AppError('Conversation not found', 404);

    const participants = conv.participants
      .map((pid) => state.users.find((u) => u._id === pid))
      .filter((u): u is StoredUser => Boolean(u))
      .map(sanitizePublicUser);

    const lastMsg = conv.lastMessage
      ? state.messages.find((m) => m._id === conv.lastMessage)
      : null;

    const grp = conv.group ? state.groups.find((g) => g._id === conv.group) : null;
    const rm = conv.room ? state.rooms.find((r) => r._id === conv.room) : null;

    return {
      id: conv._id,
      conversationType: conv.conversationType,
      participants,
      unreadCount: unreadCountForUser(conv.unreadCounts, viewerUserId),
      lastMessage: lastMsg ? hydrateMessageFromLocal(lastMsg, state) : null,
      group: grp
        ? {
            id: grp._id,
            name: grp.name,
            description: grp.description,
            image: grp.image,
            adminId: grp.admin,
            memberCount: grp.members.length,
          }
        : null,
      room: rm
        ? {
            id: rm._id,
            name: rm.name,
            description: rm.description,
            topic: rm.topic,
            memberCount: rm.members.length,
            isMember: rm.members.includes(viewerUserId),
          }
        : null,
      updatedAt: conv.updatedAt,
      createdAt: conv.createdAt,
    };
  },

  async listConversationsForUser(
    userId: string,
    typeFilter?: 'private' | 'group' | 'room'
  ): Promise<HydratedConversationDTO[]> {
    if (isMongoConnected()) {
      const filter: Record<string, any> = { participants: userId };
      if (typeFilter) filter.conversationType = typeFilter;
      const docs: any[] = await ConversationModel.find(filter)
        .sort({ updatedAt: -1 })
        .limit(100)
        .lean();
      return Promise.all(
        docs.map((c) => this.hydrateConversationById(String(c._id), userId))
      );
    }

    const state = loadLocalState();
    const convs = state.conversations
      .filter((c) => {
        if (!c.participants.includes(userId)) return false;
        if (typeFilter && c.conversationType !== typeFilter) return false;
        return true;
      })
      .sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime());

    return Promise.all(convs.map((c) => this.hydrateConversationById(c._id, userId)));
  },

  async getConversationParticipantIds(conversationId: string): Promise<string[]> {
    if (!isValidObjectId(conversationId)) return [];
    if (isMongoConnected()) {
      const conv: any = await ConversationModel.findById(conversationId)
        .select('participants')
        .lean();
      return conv ? conv.participants.map((id: any) => String(id)) : [];
    }
    const state = loadLocalState();
    const conv = state.conversations.find((c) => c._id === conversationId);
    return conv ? [...conv.participants] : [];
  },

  async getMessages(
    conversationId: string,
    userId: string,
    options: { page?: number; limit?: number; search?: string }
  ): Promise<{ messages: HydratedMessageDTO[]; hasMore: boolean; total: number }> {
    const allowed = await this.isUserInConversation(conversationId, userId);
    if (!allowed) {
      throw new AppError('You do not have access to this conversation', 403, 'FORBIDDEN');
    }

    const page = Math.max(options.page || 1, 1);
    const limit = Math.min(Math.max(options.limit || 40, 1), 100);
    const search = (options.search || '').trim();

    if (isMongoConnected()) {
      const filter: Record<string, any> = { conversation: conversationId };
      if (search) {
        filter.content = new RegExp(escapeRegex(search), 'i');
        filter.deletedAt = null;
      }
      const total = await MessageModel.countDocuments(filter);
      const skip = (page - 1) * limit;
      const docs: any[] = await MessageModel.find(filter)
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .populate('sender')
        .lean();

      const ordered = docs.reverse();
      const hydrated = await Promise.all(ordered.map(hydrateMessageFromMongo));
      return {
        messages: hydrated,
        hasMore: skip + docs.length < total,
        total,
      };
    }

    const state = loadLocalState();
    const lower = search.toLowerCase();
    const matching = state.messages
      .filter((m) => {
        if (m.conversation !== conversationId) return false;
        if (lower && (m.deletedAt || !m.content.toLowerCase().includes(lower))) {
          return false;
        }
        return true;
      })
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

    const total = matching.length;
    const skip = (page - 1) * limit;
    const slice = matching.slice(skip, skip + limit).reverse();
    return {
      messages: slice.map((m) => hydrateMessageFromLocal(m, state)),
      hasMore: skip + slice.length < total,
      total,
    };
  },

  async createMessage(input: {
    senderId: string;
    conversationId: string;
    content: string;
    messageType?: 'text' | 'image' | 'file' | 'system';
    attachments?: StoredAttachment[];
    replyTo?: string | null;
  }): Promise<{
    message: HydratedMessageDTO;
    participantIds: string[];
    conversationType: 'private' | 'group' | 'room';
  }> {
    const allowed = await this.isUserInConversation(input.conversationId, input.senderId);
    if (!allowed) {
      throw new AppError(
        'You must be a member of this conversation to send messages',
        403,
        'FORBIDDEN'
      );
    }

    const content = input.content.trim();
    const attachments = input.attachments || [];
    if (!content && attachments.length === 0) {
      throw new AppError('Message content or attachment is required', 400);
    }

    if (isMongoConnected()) {
      const conv: any = await ConversationModel.findById(input.conversationId);
      if (!conv) throw new AppError('Conversation not found', 404);

      let validReplyId: string | null = null;
      if (input.replyTo && isValidObjectId(input.replyTo)) {
        const replyExists = await MessageModel.exists({
          _id: input.replyTo,
          conversation: input.conversationId,
        });
        if (replyExists) validReplyId = input.replyTo;
      }

      const msgType =
        input.messageType ||
        (attachments.length > 0
          ? attachments[0].mimeType.startsWith('image/')
            ? 'image'
            : 'file'
          : 'text');

      const created: any = await MessageModel.create({
        sender: input.senderId,
        conversation: input.conversationId,
        content,
        messageType: msgType,
        attachments,
        status: 'sent',
        readBy: [input.senderId],
        replyTo: validReplyId,
      });

      conv.lastMessage = created._id;
      const participantIds = conv.participants.map((p: any) => String(p));
      for (const pid of participantIds) {
        if (pid !== input.senderId) {
          const prev = Number(conv.unreadCounts.get(pid) || 0);
          conv.unreadCounts.set(pid, prev + 1);
        }
      }
      await conv.save();

      const populated: any = await MessageModel.findById(created._id)
        .populate('sender')
        .lean();
      return {
        message: await hydrateMessageFromMongo(populated),
        participantIds,
        conversationType: conv.conversationType,
      };
    }

    const state = loadLocalState();
    const conv = state.conversations.find((c) => c._id === input.conversationId);
    if (!conv) throw new AppError('Conversation not found', 404);

    let validReplyId: string | null = null;
    if (input.replyTo) {
      const replyExists = state.messages.some(
        (m) => m._id === input.replyTo && m.conversation === input.conversationId
      );
      if (replyExists) validReplyId = input.replyTo;
    }

    const now = new Date().toISOString();
    const msgType =
      input.messageType ||
      (attachments.length > 0
        ? attachments[0].mimeType.startsWith('image/')
          ? 'image'
          : 'file'
        : 'text');

    const msg: StoredMessage = {
      _id: newId(),
      sender: input.senderId,
      conversation: input.conversationId,
      content,
      messageType: msgType,
      attachments,
      status: 'sent',
      readBy: [input.senderId],
      replyTo: validReplyId,
      editedAt: null,
      deletedAt: null,
      createdAt: now,
      updatedAt: now,
    };

    state.messages.push(msg);
    conv.lastMessage = msg._id;
    conv.updatedAt = now;
    for (const pid of conv.participants) {
      if (pid !== input.senderId) {
        conv.unreadCounts[pid] = Number(conv.unreadCounts[pid] || 0) + 1;
      }
    }
    saveLocalState(state);

    return {
      message: hydrateMessageFromLocal(msg, state),
      participantIds: [...conv.participants],
      conversationType: conv.conversationType,
    };
  },

  async editMessage(
    messageId: string,
    userId: string,
    content: string
  ): Promise<HydratedMessageDTO> {
    if (!isValidObjectId(messageId)) throw new AppError('Invalid message ID', 400);

    if (isMongoConnected()) {
      const msg: any = await MessageModel.findById(messageId);
      if (!msg) throw new AppError('Message not found', 404);
      if (String(msg.sender) !== userId) {
        throw new AppError('You can only edit your own messages', 403, 'FORBIDDEN');
      }
      if (msg.deletedAt) throw new AppError('Cannot edit a deleted message', 400);
      msg.content = content.trim();
      msg.editedAt = new Date();
      await msg.save();
      const populated: any = await MessageModel.findById(msg._id).populate('sender').lean();
      return hydrateMessageFromMongo(populated);
    }

    const state = loadLocalState();
    const msg = state.messages.find((m) => m._id === messageId);
    if (!msg) throw new AppError('Message not found', 404);
    if (msg.sender !== userId) {
      throw new AppError('You can only edit your own messages', 403, 'FORBIDDEN');
    }
    if (msg.deletedAt) throw new AppError('Cannot edit a deleted message', 400);
    msg.content = content.trim();
    msg.editedAt = new Date().toISOString();
    msg.updatedAt = msg.editedAt;
    saveLocalState(state);
    return hydrateMessageFromLocal(msg, state);
  },

  async deleteMessage(messageId: string, userId: string): Promise<HydratedMessageDTO> {
    if (!isValidObjectId(messageId)) throw new AppError('Invalid message ID', 400);

    if (isMongoConnected()) {
      const msg: any = await MessageModel.findById(messageId);
      if (!msg) throw new AppError('Message not found', 404);
      if (String(msg.sender) !== userId) {
        throw new AppError('You can only delete your own messages', 403, 'FORBIDDEN');
      }
      msg.content = '';
      msg.attachments = [];
      msg.deletedAt = new Date();
      await msg.save();
      const populated: any = await MessageModel.findById(msg._id).populate('sender').lean();
      return hydrateMessageFromMongo(populated);
    }

    const state = loadLocalState();
    const msg = state.messages.find((m) => m._id === messageId);
    if (!msg) throw new AppError('Message not found', 404);
    if (msg.sender !== userId) {
      throw new AppError('You can only delete your own messages', 403, 'FORBIDDEN');
    }
    msg.content = '';
    msg.attachments = [];
    msg.deletedAt = new Date().toISOString();
    msg.updatedAt = msg.deletedAt;
    saveLocalState(state);
    return hydrateMessageFromLocal(msg, state);
  },

  async markConversationRead(
    conversationId: string,
    userId: string
  ): Promise<{ updatedMessageIds: string[] }> {
    const allowed = await this.isUserInConversation(conversationId, userId);
    if (!allowed) {
      throw new AppError('Forbidden', 403, 'FORBIDDEN');
    }

    const user = await this.findUserById(userId);
    const allowReadReceipts = user?.privacy?.readReceipts !== false;

    if (isMongoConnected()) {
      await ConversationModel.updateOne(
        { _id: conversationId },
        { $set: { [`unreadCounts.${userId}`]: 0 } }
      );

      if (!allowReadReceipts) {
        return { updatedMessageIds: [] };
      }

      const unreadMsgs: any[] = await MessageModel.find({
        conversation: conversationId,
        sender: { $ne: userId },
        readBy: { $ne: userId },
      })
        .select('_id')
        .lean();

      const ids = unreadMsgs.map((m) => String(m._id));
      if (ids.length > 0) {
        await MessageModel.updateMany(
          { _id: { $in: ids } },
          { $addToSet: { readBy: userId }, $set: { status: 'read' } }
        );
      }
      return { updatedMessageIds: ids };
    }

    const state = loadLocalState();
    const conv = state.conversations.find((c) => c._id === conversationId);
    if (conv) {
      conv.unreadCounts[userId] = 0;
    }

    const updatedMessageIds: string[] = [];
    if (allowReadReceipts) {
      for (const msg of state.messages) {
        if (
          msg.conversation === conversationId &&
          msg.sender !== userId &&
          !msg.readBy.includes(userId)
        ) {
          msg.readBy.push(userId);
          msg.status = 'read';
          updatedMessageIds.push(msg._id);
        }
      }
    }
    saveLocalState(state);
    return { updatedMessageIds };
  },

  async setTypingStatus(
    conversationId: string,
    userId: string,
    name: string,
    isTyping: boolean
  ): Promise<void> {
    const allowed = await this.isUserInConversation(conversationId, userId);
    if (!allowed) {
      throw new AppError('Forbidden', 403, 'FORBIDDEN');
    }

    const now = Date.now();
    const expiresAt = new Date(now + 5000);

    if (isMongoConnected()) {
      const conv: any = await ConversationModel.findById(conversationId).select('typingUsers');
      if (!conv) return;
      const active = (conv.typingUsers || []).filter(
        (t: any) => String(t.userId) !== userId && new Date(t.expiresAt).getTime() > now
      );
      if (isTyping) {
        active.push({ userId, name, expiresAt });
      }
      conv.typingUsers = active;
      await conv.save();
      return;
    }

    const state = loadLocalState();
    const conv = state.conversations.find((c) => c._id === conversationId);
    if (!conv) return;
    const active = (conv.typingUsers || []).filter(
      (t) => t.userId !== userId && new Date(t.expiresAt).getTime() > now
    );
    if (isTyping) {
      active.push({ userId, name, expiresAt: expiresAt.toISOString() });
    }
    conv.typingUsers = active;
    saveLocalState(state);
  },

  async getTypingUsers(
    conversationId: string,
    excludeUserId: string
  ): Promise<{ userId: string; name: string; expiresAt: number }[]> {
    if (!isValidObjectId(conversationId)) return [];
    const now = Date.now();

    if (isMongoConnected()) {
      const conv: any = await ConversationModel.findById(conversationId)
        .select('typingUsers')
        .lean();
      if (!conv || !Array.isArray(conv.typingUsers)) return [];
      return conv.typingUsers
        .map((t: any) => ({
          userId: String(t.userId),
          name: String(t.name || 'Member'),
          expiresAt: new Date(t.expiresAt).getTime(),
        }))
        .filter((t: any) => t.userId !== excludeUserId && t.expiresAt > now);
    }

    const state = loadLocalState();
    const conv = state.conversations.find((c) => c._id === conversationId);
    if (!conv || !Array.isArray(conv.typingUsers)) return [];
    return conv.typingUsers
      .map((t) => ({
        userId: t.userId,
        name: t.name,
        expiresAt: new Date(t.expiresAt).getTime(),
      }))
      .filter((t) => t.userId !== excludeUserId && t.expiresAt > now);
  },

  async createGroup(input: {
    name: string;
    description: string;
    image: string;
    adminId: string;
    memberIds: string[];
  }): Promise<any> {
    const uniqueMemberIds = Array.from(
      new Set([input.adminId, ...input.memberIds.filter((id) => isValidObjectId(id))])
    );

    if (isMongoConnected()) {
      const validUsers: any[] = await UserModel.find({ _id: { $in: uniqueMemberIds } })
        .select('_id')
        .lean();
      const verifiedIds = Array.from(
        new Set([input.adminId, ...validUsers.map((u) => String(u._id))])
      );

      const unreadCounts: Record<string, number> = {};
      for (const id of verifiedIds) unreadCounts[id] = 0;

      const conv = await ConversationModel.create({
        participants: verifiedIds,
        conversationType: 'group',
        unreadCounts,
      });

      const grp = await GroupModel.create({
        name: input.name,
        description: input.description,
        image: input.image,
        admin: input.adminId,
        members: verifiedIds,
        conversation: conv._id,
      });

      conv.group = grp._id;
      await conv.save();

      return this.getGroupById(String(grp._id), input.adminId);
    }

    const state = loadLocalState();
    const verifiedIds = Array.from(
      new Set([
        input.adminId,
        ...uniqueMemberIds.filter((id) => state.users.some((u) => u._id === id)),
      ])
    );

    const now = new Date().toISOString();
    const convId = newId();
    const grpId = newId();
    const unreadCounts: Record<string, number> = {};
    for (const id of verifiedIds) unreadCounts[id] = 0;

    state.conversations.push({
      _id: convId,
      participants: verifiedIds,
      conversationType: 'group',
      group: grpId,
      room: null,
      lastMessage: null,
      unreadCounts,
      createdAt: now,
      updatedAt: now,
    });

    state.groups.push({
      _id: grpId,
      name: input.name,
      description: input.description,
      image: input.image,
      admin: input.adminId,
      members: verifiedIds,
      conversation: convId,
      createdAt: now,
      updatedAt: now,
    });
    saveLocalState(state);
    return this.getGroupById(grpId, input.adminId);
  },

  async listGroupsForUser(userId: string): Promise<any[]> {
    if (isMongoConnected()) {
      const groups: any[] = await GroupModel.find({ members: userId })
        .populate('admin')
        .populate('members')
        .sort({ updatedAt: -1 })
        .lean();
      return groups.map((g) => ({
        id: String(g._id),
        name: g.name,
        description: g.description || '',
        image: g.image || '',
        admin: sanitizePublicUser(g.admin),
        members: (g.members || []).map(sanitizePublicUser),
        conversationId: String(g.conversation),
        createdAt: new Date(g.createdAt).toISOString(),
      }));
    }

    const state = loadLocalState();
    return state.groups
      .filter((g) => g.members.includes(userId))
      .sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime())
      .map((g) => {
        const admin = state.users.find((u) => u._id === g.admin);
        const members = g.members
          .map((mId) => state.users.find((u) => u._id === mId))
          .filter((u): u is StoredUser => Boolean(u));
        return {
          id: g._id,
          name: g.name,
          description: g.description,
          image: g.image,
          admin: admin ? sanitizePublicUser(admin) : null,
          members: members.map(sanitizePublicUser),
          conversationId: g.conversation,
          createdAt: g.createdAt,
        };
      });
  },

  async getGroupById(groupId: string, viewerId: string): Promise<any> {
    if (!isValidObjectId(groupId)) throw new AppError('Invalid group ID', 400);

    if (isMongoConnected()) {
      const g: any = await GroupModel.findById(groupId)
        .populate('admin')
        .populate('members')
        .lean();
      if (!g) throw new AppError('Group not found', 404);
      const isMember = (g.members || []).some((m: any) => String(m._id) === viewerId);
      if (!isMember) throw new AppError('You are not a member of this group', 403, 'FORBIDDEN');
      return {
        id: String(g._id),
        name: g.name,
        description: g.description || '',
        image: g.image || '',
        admin: sanitizePublicUser(g.admin),
        members: (g.members || []).map(sanitizePublicUser),
        conversationId: String(g.conversation),
        createdAt: new Date(g.createdAt).toISOString(),
      };
    }

    const state = loadLocalState();
    const g = state.groups.find((item) => item._id === groupId);
    if (!g) throw new AppError('Group not found', 404);
    if (!g.members.includes(viewerId)) {
      throw new AppError('You are not a member of this group', 403, 'FORBIDDEN');
    }
    const admin = state.users.find((u) => u._id === g.admin);
    const members = g.members
      .map((mId) => state.users.find((u) => u._id === mId))
      .filter((u): u is StoredUser => Boolean(u));
    return {
      id: g._id,
      name: g.name,
      description: g.description,
      image: g.image,
      admin: admin ? sanitizePublicUser(admin) : null,
      members: members.map(sanitizePublicUser),
      conversationId: g.conversation,
      createdAt: g.createdAt,
    };
  },

  async updateGroup(
    groupId: string,
    actorId: string,
    patch: { name?: string; description?: string; image?: string }
  ): Promise<any> {
    if (!isValidObjectId(groupId)) throw new AppError('Invalid group ID', 400);

    if (isMongoConnected()) {
      const g: any = await GroupModel.findById(groupId);
      if (!g) throw new AppError('Group not found', 404);
      if (String(g.admin) !== actorId) {
        throw new AppError('Only group admins can edit group details', 403, 'FORBIDDEN');
      }
      if (patch.name !== undefined) g.name = patch.name;
      if (patch.description !== undefined) g.description = patch.description;
      if (patch.image !== undefined) g.image = patch.image;
      await g.save();
      return this.getGroupById(groupId, actorId);
    }

    const state = loadLocalState();
    const g = state.groups.find((item) => item._id === groupId);
    if (!g) throw new AppError('Group not found', 404);
    if (g.admin !== actorId) {
      throw new AppError('Only group admins can edit group details', 403, 'FORBIDDEN');
    }
    if (patch.name !== undefined) g.name = patch.name;
    if (patch.description !== undefined) g.description = patch.description;
    if (patch.image !== undefined) g.image = patch.image;
    g.updatedAt = new Date().toISOString();
    saveLocalState(state);
    return this.getGroupById(groupId, actorId);
  },

  async addGroupMembers(
    groupId: string,
    actorId: string,
    memberIds: string[]
  ): Promise<{ group: any; addedUserIds: string[] }> {
    if (!isValidObjectId(groupId)) throw new AppError('Invalid group ID', 400);
    const validIds = memberIds.filter((id) => isValidObjectId(id));

    if (isMongoConnected()) {
      const g: any = await GroupModel.findById(groupId);
      if (!g) throw new AppError('Group not found', 404);
      if (String(g.admin) !== actorId) {
        throw new AppError('Only group admins can add members', 403, 'FORBIDDEN');
      }
      const existing = new Set(g.members.map((m: any) => String(m)));
      const usersFound: any[] = await UserModel.find({ _id: { $in: validIds } })
        .select('_id')
        .lean();
      const addedUserIds = usersFound
        .map((u) => String(u._id))
        .filter((id) => !existing.has(id));

      if (addedUserIds.length > 0) {
        g.members.push(...addedUserIds);
        await g.save();
        await ConversationModel.updateOne(
          { _id: g.conversation },
          { $addToSet: { participants: { $each: addedUserIds } } }
        );
      }
      return {
        group: await this.getGroupById(groupId, actorId),
        addedUserIds,
      };
    }

    const state = loadLocalState();
    const g = state.groups.find((item) => item._id === groupId);
    if (!g) throw new AppError('Group not found', 404);
    if (g.admin !== actorId) {
      throw new AppError('Only group admins can add members', 403, 'FORBIDDEN');
    }
    const addedUserIds = validIds.filter(
      (id) => !g.members.includes(id) && state.users.some((u) => u._id === id)
    );
    if (addedUserIds.length > 0) {
      g.members.push(...addedUserIds);
      g.updatedAt = new Date().toISOString();
      const conv = state.conversations.find((c) => c._id === g.conversation);
      if (conv) {
        for (const id of addedUserIds) {
          if (!conv.participants.includes(id)) conv.participants.push(id);
        }
        conv.updatedAt = g.updatedAt;
      }
      saveLocalState(state);
    }
    return {
      group: await this.getGroupById(groupId, actorId),
      addedUserIds,
    };
  },

  async removeGroupMember(
    groupId: string,
    actorId: string,
    targetUserId: string
  ): Promise<{ left: boolean; group: any | null; conversationId: string }> {
    if (!isValidObjectId(groupId) || !isValidObjectId(targetUserId)) {
      throw new AppError('Invalid ID', 400);
    }

    const isSelfLeave = actorId === targetUserId;

    if (isMongoConnected()) {
      const g: any = await GroupModel.findById(groupId);
      if (!g) throw new AppError('Group not found', 404);
      if (!isSelfLeave && String(g.admin) !== actorId) {
        throw new AppError('Only group admins can remove members', 403, 'FORBIDDEN');
      }
      if (!g.members.some((m: any) => String(m) === targetUserId)) {
        throw new AppError('User is not a group member', 404);
      }

      g.members = g.members.filter((m: any) => String(m) !== targetUserId);
      const convId = String(g.conversation);

      await ConversationModel.updateOne(
        { _id: convId },
        { $pull: { participants: targetUserId } }
      );

      if (g.members.length === 0) {
        await GroupModel.deleteOne({ _id: groupId });
        await ConversationModel.deleteOne({ _id: convId });
        return { left: isSelfLeave, group: null, conversationId: convId };
      }

      if (String(g.admin) === targetUserId) {
        g.admin = g.members[0];
      }
      await g.save();

      return {
        left: isSelfLeave,
        group: isSelfLeave ? null : await this.getGroupById(groupId, actorId),
        conversationId: convId,
      };
    }

    const state = loadLocalState();
    const g = state.groups.find((item) => item._id === groupId);
    if (!g) throw new AppError('Group not found', 404);
    if (!isSelfLeave && g.admin !== actorId) {
      throw new AppError('Only group admins can remove members', 403, 'FORBIDDEN');
    }
    if (!g.members.includes(targetUserId)) {
      throw new AppError('User is not a group member', 404);
    }

    g.members = g.members.filter((id) => id !== targetUserId);
    const conv = state.conversations.find((c) => c._id === g.conversation);
    if (conv) {
      conv.participants = conv.participants.filter((id) => id !== targetUserId);
    }

    if (g.members.length === 0) {
      state.groups = state.groups.filter((item) => item._id !== groupId);
      state.conversations = state.conversations.filter((c) => c._id !== g.conversation);
      saveLocalState(state);
      return { left: isSelfLeave, group: null, conversationId: g.conversation };
    }

    if (g.admin === targetUserId) {
      g.admin = g.members[0];
    }
    g.updatedAt = new Date().toISOString();
    saveLocalState(state);

    return {
      left: isSelfLeave,
      group: isSelfLeave ? null : await this.getGroupById(groupId, actorId),
      conversationId: g.conversation,
    };
  },

  async listRooms(viewerId: string, search?: string): Promise<any[]> {
    await this.ensureDefaultRooms();
    const q = (search || '').trim();

    if (isMongoConnected()) {
      const filter: Record<string, any> = {};
      if (q) {
        const regex = new RegExp(escapeRegex(q), 'i');
        filter.$or = [{ name: regex }, { description: regex }, { topic: regex }];
      }
      const rooms: any[] = await ChatRoomModel.find(filter)
        .populate('members')
        .sort({ createdAt: 1 })
        .lean();
      return rooms.map((r) => ({
        id: String(r._id),
        name: r.name,
        description: r.description || '',
        topic: r.topic || 'General',
        conversationId: String(r.conversation),
        memberCount: (r.members || []).length,
        isMember: (r.members || []).some((m: any) => String(m._id) === viewerId),
        members: (r.members || []).map(sanitizePublicUser),
        createdAt: new Date(r.createdAt).toISOString(),
      }));
    }

    const state = loadLocalState();
    const lower = q.toLowerCase();
    return state.rooms
      .filter((r) => {
        if (!lower) return true;
        return (
          r.name.toLowerCase().includes(lower) ||
          r.description.toLowerCase().includes(lower) ||
          r.topic.toLowerCase().includes(lower)
        );
      })
      .map((r) => {
        const members = r.members
          .map((mId) => state.users.find((u) => u._id === mId))
          .filter((u): u is StoredUser => Boolean(u));
        return {
          id: r._id,
          name: r.name,
          description: r.description,
          topic: r.topic,
          conversationId: r.conversation,
          memberCount: r.members.length,
          isMember: r.members.includes(viewerId),
          members: members.map(sanitizePublicUser),
          createdAt: r.createdAt,
        };
      });
  },

  async createRoom(input: {
    name: string;
    description: string;
    topic: string;
    creatorId: string;
  }): Promise<any> {
    if (isMongoConnected()) {
      const existing = await ChatRoomModel.exists({
        name: new RegExp(`^${escapeRegex(input.name)}$`, 'i'),
      });
      if (existing) {
        throw new AppError('A chat room with this name already exists', 409);
      }

      const conv = await ConversationModel.create({
        participants: [input.creatorId],
        conversationType: 'room',
        unreadCounts: { [input.creatorId]: 0 },
      });

      const room = await ChatRoomModel.create({
        name: input.name,
        description: input.description,
        topic: input.topic,
        createdBy: input.creatorId,
        members: [input.creatorId],
        conversation: conv._id,
      });
      conv.room = room._id;
      await conv.save();

      const rooms = await this.listRooms(input.creatorId);
      return rooms.find((r) => r.id === String(room._id));
    }

    const state = loadLocalState();
    const duplicate = state.rooms.some(
      (r) => r.name.toLowerCase() === input.name.toLowerCase()
    );
    if (duplicate) {
      throw new AppError('A chat room with this name already exists', 409);
    }

    const now = new Date().toISOString();
    const convId = newId();
    const roomId = newId();

    state.conversations.push({
      _id: convId,
      participants: [input.creatorId],
      conversationType: 'room',
      group: null,
      room: roomId,
      lastMessage: null,
      unreadCounts: { [input.creatorId]: 0 },
      createdAt: now,
      updatedAt: now,
    });

    state.rooms.push({
      _id: roomId,
      name: input.name,
      description: input.description,
      topic: input.topic,
      createdBy: input.creatorId,
      members: [input.creatorId],
      conversation: convId,
      createdAt: now,
      updatedAt: now,
    });

    saveLocalState(state);
    const rooms = await this.listRooms(input.creatorId);
    return rooms.find((r) => r.id === roomId);
  },

  async joinRoom(roomId: string, userId: string): Promise<any> {
    if (!isValidObjectId(roomId)) throw new AppError('Invalid room ID', 400);

    if (isMongoConnected()) {
      const room: any = await ChatRoomModel.findById(roomId);
      if (!room) throw new AppError('Chat room not found', 404);
      await ChatRoomModel.updateOne(
        { _id: roomId },
        { $addToSet: { members: userId } }
      );
      await ConversationModel.updateOne(
        { _id: room.conversation },
        { $addToSet: { participants: userId } }
      );
      const rooms = await this.listRooms(userId);
      return rooms.find((r) => r.id === roomId);
    }

    const state = loadLocalState();
    const room = state.rooms.find((r) => r._id === roomId);
    if (!room) throw new AppError('Chat room not found', 404);
    if (!room.members.includes(userId)) {
      room.members.push(userId);
    }
    const conv = state.conversations.find((c) => c._id === room.conversation);
    if (conv && !conv.participants.includes(userId)) {
      conv.participants.push(userId);
    }
    saveLocalState(state);
    const rooms = await this.listRooms(userId);
    return rooms.find((r) => r.id === roomId);
  },

  async leaveRoom(roomId: string, userId: string): Promise<any> {
    if (!isValidObjectId(roomId)) throw new AppError('Invalid room ID', 400);

    if (isMongoConnected()) {
      const room: any = await ChatRoomModel.findById(roomId);
      if (!room) throw new AppError('Chat room not found', 404);
      await ChatRoomModel.updateOne({ _id: roomId }, { $pull: { members: userId } });
      await ConversationModel.updateOne(
        { _id: room.conversation },
        { $pull: { participants: userId } }
      );
      const rooms = await this.listRooms(userId);
      return rooms.find((r) => r.id === roomId);
    }

    const state = loadLocalState();
    const room = state.rooms.find((r) => r._id === roomId);
    if (!room) throw new AppError('Chat room not found', 404);
    room.members = room.members.filter((id) => id !== userId);
    const conv = state.conversations.find((c) => c._id === room.conversation);
    if (conv) {
      conv.participants = conv.participants.filter((id) => id !== userId);
    }
    saveLocalState(state);
    const rooms = await this.listRooms(userId);
    return rooms.find((r) => r.id === roomId);
  },

  async createNotification(input: {
    recipientId: string;
    senderId?: string | null;
    type: StoredNotification['type'];
    message: string;
    relatedConversationId?: string | null;
  }): Promise<any> {
    if (input.recipientId === input.senderId) return null;

    if (isMongoConnected()) {
      const doc: any = await NotificationModel.create({
        recipient: input.recipientId,
        sender: input.senderId || null,
        type: input.type,
        message: input.message,
        relatedConversation: input.relatedConversationId || null,
      });
      const populated: any = await NotificationModel.findById(doc._id)
        .populate('sender')
        .lean();
      return {
        id: String(populated._id),
        type: populated.type,
        message: populated.message,
        relatedConversationId: populated.relatedConversation
          ? String(populated.relatedConversation)
          : null,
        isRead: Boolean(populated.isRead),
        sender: populated.sender ? sanitizePublicUser(populated.sender) : null,
        createdAt: new Date(populated.createdAt).toISOString(),
      };
    }

    const state = loadLocalState();
    const now = new Date().toISOString();
    const notif: StoredNotification = {
      _id: newId(),
      recipient: input.recipientId,
      sender: input.senderId || null,
      type: input.type,
      message: input.message,
      relatedConversation: input.relatedConversationId || null,
      isRead: false,
      createdAt: now,
      updatedAt: now,
    };
    state.notifications.unshift(notif);
    if (state.notifications.length > 500) {
      state.notifications = state.notifications.slice(0, 500);
    }
    saveLocalState(state);

    const sender = notif.sender ? state.users.find((u) => u._id === notif.sender) : null;
    return {
      id: notif._id,
      type: notif.type,
      message: notif.message,
      relatedConversationId: notif.relatedConversation,
      isRead: notif.isRead,
      sender: sender ? sanitizePublicUser(sender) : null,
      createdAt: notif.createdAt,
    };
  },

  async listNotifications(userId: string): Promise<{ notifications: any[]; unreadCount: number }> {
    if (isMongoConnected()) {
      const docs: any[] = await NotificationModel.find({ recipient: userId })
        .populate('sender')
        .sort({ createdAt: -1 })
        .limit(50)
        .lean();
      const unreadCount = await NotificationModel.countDocuments({
        recipient: userId,
        isRead: false,
      });
      return {
        notifications: docs.map((n) => ({
          id: String(n._id),
          type: n.type,
          message: n.message,
          relatedConversationId: n.relatedConversation
            ? String(n.relatedConversation)
            : null,
          isRead: Boolean(n.isRead),
          sender: n.sender ? sanitizePublicUser(n.sender) : null,
          createdAt: new Date(n.createdAt).toISOString(),
        })),
        unreadCount,
      };
    }

    const state = loadLocalState();
    const mine = state.notifications.filter((n) => n.recipient === userId);
    return {
      notifications: mine.slice(0, 50).map((n) => {
        const sender = n.sender ? state.users.find((u) => u._id === n.sender) : null;
        return {
          id: n._id,
          type: n.type,
          message: n.message,
          relatedConversationId: n.relatedConversation,
          isRead: n.isRead,
          sender: sender ? sanitizePublicUser(sender) : null,
          createdAt: n.createdAt,
        };
      }),
      unreadCount: mine.filter((n) => !n.isRead).length,
    };
  },

  async markNotificationRead(notificationId: string, userId: string): Promise<void> {
    if (!isValidObjectId(notificationId)) throw new AppError('Invalid notification ID', 400);
    if (isMongoConnected()) {
      const updated = await NotificationModel.findOneAndUpdate(
        { _id: notificationId, recipient: userId },
        { $set: { isRead: true } }
      );
      if (!updated) throw new AppError('Notification not found', 404);
      return;
    }

    const state = loadLocalState();
    const notif = state.notifications.find(
      (n) => n._id === notificationId && n.recipient === userId
    );
    if (!notif) throw new AppError('Notification not found', 404);
    notif.isRead = true;
    saveLocalState(state);
  },

  async markAllNotificationsRead(userId: string): Promise<void> {
    if (isMongoConnected()) {
      await NotificationModel.updateMany(
        { recipient: userId, isRead: false },
        { $set: { isRead: true } }
      );
      return;
    }
    const state = loadLocalState();
    for (const n of state.notifications) {
      if (n.recipient === userId) n.isRead = true;
    }
    saveLocalState(state);
  },

  async searchGlobal(
    userId: string,
    query: string
  ): Promise<{
    users: PublicUserDTO[];
    conversations: HydratedConversationDTO[];
    rooms: any[];
    messages: HydratedMessageDTO[];
  }> {
    const q = query.trim();
    if (!q) {
      return { users: [], conversations: [], rooms: [], messages: [] };
    }
    const lower = q.toLowerCase();

    const [users, allConvs, rooms] = await Promise.all([
      this.listUsers({ excludeUserId: userId, search: q, limit: 15 }),
      this.listConversationsForUser(userId),
      this.listRooms(userId, q),
    ]);

    const conversations = allConvs.filter((c) => {
      if (c.group && c.group.name.toLowerCase().includes(lower)) return true;
      if (c.room && c.room.name.toLowerCase().includes(lower)) return true;
      return c.participants.some(
        (p) =>
          p.id !== userId &&
          (p.name.toLowerCase().includes(lower) ||
            p.username.toLowerCase().includes(lower))
      );
    });

    let messages: HydratedMessageDTO[] = [];
    const userConvIds = allConvs.map((c) => c.id);
    if (userConvIds.length > 0) {
      if (isMongoConnected()) {
        const docs: any[] = await MessageModel.find({
          conversation: { $in: userConvIds },
          deletedAt: null,
          content: new RegExp(escapeRegex(q), 'i'),
        })
          .sort({ createdAt: -1 })
          .limit(20)
          .populate('sender')
          .lean();
        messages = await Promise.all(docs.map(hydrateMessageFromMongo));
      } else {
        const state = loadLocalState();
        messages = state.messages
          .filter(
            (m) =>
              userConvIds.includes(m.conversation) &&
              !m.deletedAt &&
              m.content.toLowerCase().includes(lower)
          )
          .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
          .slice(0, 20)
          .map((m) => hydrateMessageFromLocal(m, state));
      }
    }

    return { users, conversations, rooms, messages };
  },
};
