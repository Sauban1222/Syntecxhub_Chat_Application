import type { Server as HttpServer } from 'node:http';
import { Server } from 'socket.io';
import { isOriginAllowed } from '../app.ts';
import { AUTH_COOKIE_NAME } from '../middleware/auth.ts';
import { dataStore } from '../services/dataStore.ts';
import { setSocketServer } from '../services/socketEmitter.ts';
import { verifyToken } from '../utils/jwt.ts';
import { isSafeMediaUrl } from '../utils/sanitize.ts';
import { sendMessageSchema } from '../validators/schemas.ts';

const onlineUserSockets = new Map<string, Set<string>>();

function parseCookies(cookieHeader: string | undefined): Record<string, string> {
  const result: Record<string, string> = {};
  if (!cookieHeader) return result;
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx > 0) {
      const key = part.slice(0, idx).trim();
      const val = decodeURIComponent(part.slice(idx + 1).trim());
      result[key] = val;
    }
  }
  return result;
}

export function isUserSocketOnline(userId: string): boolean {
  const sockets = onlineUserSockets.get(userId);
  return Boolean(sockets && sockets.size > 0);
}

export function initializeSocketIO(httpServer: HttpServer): Server {
  const io = new Server(httpServer, {
    cors: {
      origin(origin, callback) {
        if (isOriginAllowed(origin)) {
          callback(null, true);
          return;
        }
        callback(new Error('Socket origin not allowed'));
      },
      credentials: true,
    },
    pingTimeout: 20000,
    pingInterval: 25000,
  });

  io.use(async (socket, next) => {
    try {
      let token = '';
      if (typeof socket.handshake.auth?.token === 'string' && socket.handshake.auth.token) {
        token = socket.handshake.auth.token;
      } else if (
        typeof socket.handshake.headers.authorization === 'string' &&
        socket.handshake.headers.authorization.startsWith('Bearer ')
      ) {
        token = socket.handshake.headers.authorization.slice(7).trim();
      } else {
        const cookies = parseCookies(socket.handshake.headers.cookie);
        token = cookies[AUTH_COOKIE_NAME] || '';
      }

      if (!token) {
        next(new Error('Authentication required'));
        return;
      }

      const payload = verifyToken(token);
      const user = await dataStore.findUserById(payload.userId);
      if (!user) {
        next(new Error('Account not found'));
        return;
      }

      socket.data.userId = user._id;
      socket.data.username = user.username;
      socket.data.name = user.name;
      next();
    } catch {
      next(new Error('Invalid or expired session token'));
    }
  });

  io.on('connection', async (socket) => {
    const userId = String(socket.data.userId);
    const username = String(socket.data.username);

    let socketsSet = onlineUserSockets.get(userId);
    const wasOffline = !socketsSet || socketsSet.size === 0;
    if (!socketsSet) {
      socketsSet = new Set();
      onlineUserSockets.set(userId, socketsSet);
    }
    socketsSet.add(socket.id);

    socket.join(`user:${userId}`);

    try {
      const userConvs = await dataStore.listConversationsForUser(userId);
      for (const conv of userConvs) {
        socket.join(`conv:${conv.id}`);
      }

      const selfUser = await dataStore.findUserById(userId);
      if (wasOffline) {
        await dataStore.updateUser(userId, { isOnline: true, lastSeen: new Date() });
        if (selfUser?.privacy?.showOnlineStatus !== false) {
          io.emit('user_online', {
            userId,
            lastSeen: new Date().toISOString(),
          });
        }
      }

      const visibleOnlineIds: string[] = [];
      for (const [uid, set] of onlineUserSockets.entries()) {
        if (set.size > 0) visibleOnlineIds.push(uid);
      }
      socket.emit('online_users_sync', { userIds: visibleOnlineIds });
    } catch (err) {
      console.error('[Socket] Connection setup error:', err);
    }

    socket.on('join_conversation', async (payload: { conversationId?: string }, ack) => {
      try {
        const conversationId = String(payload?.conversationId || '');
        const allowed = await dataStore.isUserInConversation(conversationId, userId);
        if (!allowed) {
          if (typeof ack === 'function') {
            ack({ ok: false, error: 'Access denied to this conversation' });
          }
          socket.emit('socket_error', { message: 'Access denied to this conversation' });
          return;
        }
        socket.join(`conv:${conversationId}`);
        if (typeof ack === 'function') ack({ ok: true, conversationId });
      } catch {
        if (typeof ack === 'function') ack({ ok: false, error: 'Failed to join room' });
      }
    });

    socket.on('leave_conversation', (payload: { conversationId?: string }) => {
      const conversationId = String(payload?.conversationId || '');
      if (conversationId) {
        socket.leave(`conv:${conversationId}`);
      }
    });

    socket.on('send_message', async (payload: any, ack) => {
      try {
        const parsed = sendMessageSchema.parse(payload);
        for (const att of parsed.attachments) {
          if (!isSafeMediaUrl(att.url)) {
            throw new Error('Invalid attachment URL');
          }
        }

        const result = await dataStore.createMessage({
          senderId: userId,
          conversationId: parsed.conversationId,
          content: parsed.content,
          messageType:
            parsed.attachments.length > 0
              ? parsed.attachments[0].mimeType.startsWith('image/')
                ? 'image'
                : 'file'
              : parsed.messageType,
          attachments: parsed.attachments,
          replyTo: parsed.replyTo || null,
        });

        socket.join(`conv:${parsed.conversationId}`);

        const messageWithClientRef = {
          ...result.message,
          clientTempId: typeof payload?.clientTempId === 'string' ? payload.clientTempId : undefined,
        };

        io.to(`conv:${parsed.conversationId}`).emit('receive_message', {
          message: messageWithClientRef,
        });

        for (const pid of result.participantIds) {
          io.to(`user:${pid}`).emit('conversation_updated', {
            conversationId: parsed.conversationId,
            lastMessage: result.message,
            senderId: userId,
          });

          if (pid !== userId) {
            const notifType =
              result.conversationType === 'group'
                ? 'group_message'
                : result.conversationType === 'room'
                  ? 'room_activity'
                  : 'message';
            const preview = result.message.content
              ? result.message.content.slice(0, 80)
              : 'Sent an attachment';
            const notification = await dataStore.createNotification({
              recipientId: pid,
              senderId: userId,
              type: notifType,
              message: `${result.message.sender.name}: ${preview}`,
              relatedConversationId: parsed.conversationId,
            });
            if (notification) {
              io.to(`user:${pid}`).emit('notification_received', { notification });
            }
          }
        }

        if (typeof ack === 'function') {
          ack({ ok: true, message: messageWithClientRef });
        }
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Unable to send message';
        if (typeof ack === 'function') {
          ack({ ok: false, error: message });
        }
        socket.emit('socket_error', { message });
      }
    });

    socket.on('typing_start', async (payload: { conversationId?: string }) => {
      const conversationId = String(payload?.conversationId || '');
      if (!conversationId) return;
      const allowed = await dataStore.isUserInConversation(conversationId, userId);
      if (!allowed) return;
      socket.to(`conv:${conversationId}`).emit('typing_start', {
        conversationId,
        userId,
        username,
        name: String(socket.data.name || username),
      });
    });

    socket.on('typing_stop', async (payload: { conversationId?: string }) => {
      const conversationId = String(payload?.conversationId || '');
      if (!conversationId) return;
      const allowed = await dataStore.isUserInConversation(conversationId, userId);
      if (!allowed) return;
      socket.to(`conv:${conversationId}`).emit('typing_stop', {
        conversationId,
        userId,
      });
    });

    socket.on('message_read', async (payload: { conversationId?: string }) => {
      try {
        const conversationId = String(payload?.conversationId || '');
        if (!conversationId) return;
        const { updatedMessageIds } = await dataStore.markConversationRead(
          conversationId,
          userId
        );
        if (updatedMessageIds.length > 0) {
          io.to(`conv:${conversationId}`).emit('message_read', {
            conversationId,
            readerId: userId,
            messageIds: updatedMessageIds,
          });
        }
      } catch {
        // ignore invalid room reads
      }
    });

    socket.on('disconnect', async () => {
      const set = onlineUserSockets.get(userId);
      if (set) {
        set.delete(socket.id);
        if (set.size === 0) {
          onlineUserSockets.delete(userId);
          const now = new Date();
          try {
            const selfUser = await dataStore.updateUser(userId, {
              isOnline: false,
              lastSeen: now,
            });
            if (selfUser?.privacy?.showOnlineStatus !== false) {
              io.emit('user_offline', {
                userId,
                lastSeen: now.toISOString(),
              });
            }
          } catch {
            // ignore disconnect cleanup error
          }
        }
      }
    });
  });

  setSocketServer(io);
  return io;
}
