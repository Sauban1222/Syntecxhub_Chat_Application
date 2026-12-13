import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import {
  conversationsApi,
  messagesApi,
  notificationsApi,
  usersApi,
} from '../services/api';
import { connectSocket, disconnectSocket, getSocket } from '../socket/socketClient';
import type {
  Attachment,
  Conversation,
  Message,
  NotificationItem,
} from '../types/chat';
import { useAuth } from './AuthContext';

interface TypingUser {
  userId: string;
  name: string;
  expiresAt: number;
}

interface ChatContextValue {
  conversations: Conversation[];
  loadingConversations: boolean;
  activeConversationId: string | null;
  setActiveConversationId: (id: string | null) => void;
  messagesByConv: Record<string, Message[]>;
  hasMoreByConv: Record<string, boolean>;
  loadingMessages: boolean;
  onlineUserIds: Set<string>;
  typingByConv: Record<string, TypingUser[]>;
  notifications: NotificationItem[];
  unreadNotificationCount: number;
  socketConnected: boolean;
  refreshConversations: () => Promise<void>;
  refreshNotifications: () => Promise<void>;
  loadMessages: (conversationId: string, page?: number) => Promise<void>;
  sendMessage: (payload: {
    conversationId: string;
    content: string;
    attachments?: Attachment[];
    replyTo?: Message | null;
  }) => Promise<void>;
  editMessage: (messageId: string, content: string) => Promise<void>;
  deleteMessage: (messageId: string) => Promise<void>;
  markConversationRead: (conversationId: string) => Promise<void>;
  openPrivateConversation: (participantId: string) => Promise<Conversation>;
  emitTypingStart: (conversationId: string) => void;
  emitTypingStop: (conversationId: string) => void;
  markNotificationRead: (id: string) => Promise<void>;
  markAllNotificationsRead: () => Promise<void>;
}

const ChatContext = createContext<ChatContextValue | null>(null);

export function ChatProvider({ children }: { children: ReactNode }) {
  const { user, token } = useAuth();
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [loadingConversations, setLoadingConversations] = useState(false);
  const [activeConversationId, setActiveConversationIdState] = useState<string | null>(null);
  const [messagesByConv, setMessagesByConv] = useState<Record<string, Message[]>>({});
  const [hasMoreByConv, setHasMoreByConv] = useState<Record<string, boolean>>({});
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [onlineUserIds, setOnlineUserIds] = useState<Set<string>>(new Set());
  const [typingByConv, setTypingByConv] = useState<Record<string, TypingUser[]>>({});
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [unreadNotificationCount, setUnreadNotificationCount] = useState(0);
  const [socketConnected, setSocketConnected] = useState(false);

  const activeConvRef = useRef<string | null>(null);
  activeConvRef.current = activeConversationId;
  const lastTypingPingRef = useRef<Record<string, number>>({});

  const refreshConversations = useCallback(async (silent = false) => {
    if (!user) return;
    if (!silent) setLoadingConversations(true);
    try {
      const list = await conversationsApi.list();
      setConversations(list);
    } catch {
      // ignore background refresh error
    } finally {
      if (!silent) setLoadingConversations(false);
    }
  }, [user]);

  const refreshNotifications = useCallback(async () => {
    if (!user) return;
    try {
      const data = await notificationsApi.list();
      setNotifications(data.notifications);
      setUnreadNotificationCount(data.unreadCount);
    } catch {
      // ignore background error
    }
  }, [user]);

  const markConversationRead = useCallback(
    async (conversationId: string) => {
      if (!user) return;
      setConversations((prev) => {
        const target = prev.find((c) => c.id === conversationId);
        if (!target || target.unreadCount === 0) return prev;
        return prev.map((c) =>
          c.id === conversationId ? { ...c, unreadCount: 0 } : c
        );
      });
      try {
        const socket = getSocket();
        if (socket.connected) {
          socket.emit('message_read', { conversationId });
        } else {
          await conversationsApi.markRead(conversationId);
        }
      } catch {
        // ignore read sync error
      }
    },
    [user]
  );

  const setActiveConversationId = useCallback(
    (id: string | null) => {
      if (activeConvRef.current === id) return;
      setActiveConversationIdState(id);
      if (id) {
        const socket = getSocket();
        if (socket.connected) {
          socket.emit('join_conversation', { conversationId: id });
        }
        markConversationRead(id);
      }
    },
    [markConversationRead]
  );

  const loadMessages = useCallback(
    async (conversationId: string, page = 1) => {
      setLoadingMessages(true);
      try {
        const data = await conversationsApi.getMessages(conversationId, {
          page,
          limit: 40,
        });
        setMessagesByConv((prev) => {
          const existing = page === 1 ? [] : prev[conversationId] || [];
          const seen = new Set<string>();
          const merged =
            page === 1
              ? data.messages
              : [...data.messages, ...existing];
          const deduped = merged.filter((m) => {
            if (seen.has(m.id)) return false;
            seen.add(m.id);
            return true;
          });
          return { ...prev, [conversationId]: deduped };
        });
        setHasMoreByConv((prev) => ({ ...prev, [conversationId]: data.hasMore }));
      } finally {
        setLoadingMessages(false);
      }
    },
    []
  );

  useEffect(() => {
    if (!user) {
      disconnectSocket();
      setConversations([]);
      setMessagesByConv({});
      setHasMoreByConv({});
      setOnlineUserIds(new Set());
      setTypingByConv({});
      setNotifications([]);
      setUnreadNotificationCount(0);
      setActiveConversationIdState(null);
      setSocketConnected(false);
      return;
    }

    refreshConversations();
    refreshNotifications();

    const socket = connectSocket(token);

    const onConnect = () => {
      setSocketConnected(true);
      if (activeConvRef.current) {
        socket.emit('join_conversation', { conversationId: activeConvRef.current });
      }
      refreshConversations();
    };

    const onDisconnect = () => {
      setSocketConnected(false);
    };

    const onOnlineSync = (payload: { userIds: string[] }) => {
      setOnlineUserIds(new Set(payload.userIds || []));
    };

    const onUserOnline = (payload: { userId: string }) => {
      setOnlineUserIds((prev) => {
        const next = new Set(prev);
        next.add(payload.userId);
        return next;
      });
      setConversations((prev) =>
        prev.map((c) => ({
          ...c,
          participants: c.participants.map((p) =>
            p.id === payload.userId ? { ...p, isOnline: true } : p
          ),
        }))
      );
    };

    const onUserOffline = (payload: { userId: string; lastSeen: string }) => {
      setOnlineUserIds((prev) => {
        const next = new Set(prev);
        next.delete(payload.userId);
        return next;
      });
      setConversations((prev) =>
        prev.map((c) => ({
          ...c,
          participants: c.participants.map((p) =>
            p.id === payload.userId
              ? { ...p, isOnline: false, lastSeen: payload.lastSeen }
              : p
          ),
        }))
      );
    };

    const onReceiveMessage = (payload: { message: Message }) => {
      const incoming = payload.message;
      const convId = incoming.conversationId;

      setMessagesByConv((prev) => {
        const list = prev[convId] || [];
        if (list.some((m) => m.id === incoming.id)) {
          return prev;
        }
        if (incoming.clientTempId) {
          const idx = list.findIndex((m) => m.clientTempId === incoming.clientTempId);
          if (idx !== -1) {
            const copy = [...list];
            copy[idx] = incoming;
            return { ...prev, [convId]: copy };
          }
        }
        return { ...prev, [convId]: [...list, incoming] };
      });

      setTypingByConv((prev) => {
        const existing = prev[convId] || [];
        if (!existing.some((t) => t.userId === incoming.sender.id)) return prev;
        return {
          ...prev,
          [convId]: existing.filter((t) => t.userId !== incoming.sender.id),
        };
      });

      if (activeConvRef.current === convId && incoming.sender.id !== user.id) {
        socket.emit('message_read', { conversationId: convId });
      }
    };

    const onConversationUpdated = (payload: {
      conversationId: string;
      lastMessage: Message;
      senderId: string;
    }) => {
      setConversations((prev) => {
        const idx = prev.findIndex((c) => c.id === payload.conversationId);
        if (idx === -1) {
          refreshConversations();
          return prev;
        }
        const target = prev[idx];
        const isCurrentlyOpen = activeConvRef.current === payload.conversationId;
        const shouldIncrement =
          payload.senderId !== user.id && !isCurrentlyOpen;

        const updated: Conversation = {
          ...target,
          lastMessage: payload.lastMessage,
          updatedAt: payload.lastMessage.createdAt,
          unreadCount: shouldIncrement ? target.unreadCount + 1 : 0,
        };
        const rest = prev.filter((c) => c.id !== payload.conversationId);
        return [updated, ...rest];
      });
    };

    const onMessageUpdated = (payload: { message: Message }) => {
      const updated = payload.message;
      setMessagesByConv((prev) => {
        const list = prev[updated.conversationId];
        if (!list) return prev;
        return {
          ...prev,
          [updated.conversationId]: list.map((m) => (m.id === updated.id ? updated : m)),
        };
      });
    };

    const onMessageDeleted = (payload: { message: Message }) => {
      const deleted = payload.message;
      setMessagesByConv((prev) => {
        const list = prev[deleted.conversationId];
        if (!list) return prev;
        return {
          ...prev,
          [deleted.conversationId]: list.map((m) => (m.id === deleted.id ? deleted : m)),
        };
      });
    };

    const onMessageRead = (payload: {
      conversationId: string;
      readerId: string;
      messageIds: string[];
    }) => {
      const idSet = new Set(payload.messageIds);
      setMessagesByConv((prev) => {
        const list = prev[payload.conversationId];
        if (!list) return prev;
        return {
          ...prev,
          [payload.conversationId]: list.map((m) =>
            idSet.has(m.id)
              ? {
                  ...m,
                  status: 'read',
                  readBy: m.readBy.includes(payload.readerId)
                    ? m.readBy
                    : [...m.readBy, payload.readerId],
                }
              : m
          ),
        };
      });
    };

    const onTypingStart = (payload: {
      conversationId: string;
      userId: string;
      name: string;
    }) => {
      if (payload.userId === user.id) return;
      setTypingByConv((prev) => {
        const list = (prev[payload.conversationId] || []).filter(
          (t) => t.userId !== payload.userId
        );
        return {
          ...prev,
          [payload.conversationId]: [
            ...list,
            {
              userId: payload.userId,
              name: payload.name,
              expiresAt: Date.now() + 3500,
            },
          ],
        };
      });
    };

    const onTypingStop = (payload: { conversationId: string; userId: string }) => {
      setTypingByConv((prev) => ({
        ...prev,
        [payload.conversationId]: (prev[payload.conversationId] || []).filter(
          (t) => t.userId !== payload.userId
        ),
      }));
    };

    const onNotification = (payload: { notification: NotificationItem }) => {
      if (
        payload.notification.relatedConversationId &&
        payload.notification.relatedConversationId === activeConvRef.current
      ) {
        return;
      }
      setNotifications((prev) => {
        if (prev.some((n) => n.id === payload.notification.id)) return prev;
        return [payload.notification, ...prev].slice(0, 50);
      });
      setUnreadNotificationCount((prev) => prev + 1);
    };

    const onGroupOrRoomSync = () => {
      refreshConversations();
    };

    socket.on('connect', onConnect);
    socket.on('disconnect', onDisconnect);
    socket.on('online_users_sync', onOnlineSync);
    socket.on('user_online', onUserOnline);
    socket.on('user_offline', onUserOffline);
    socket.on('receive_message', onReceiveMessage);
    socket.on('conversation_updated', onConversationUpdated);
    socket.on('message_updated', onMessageUpdated);
    socket.on('message_deleted', onMessageDeleted);
    socket.on('message_read', onMessageRead);
    socket.on('typing_start', onTypingStart);
    socket.on('typing_stop', onTypingStop);
    socket.on('notification_received', onNotification);
    socket.on('group_updated', onGroupOrRoomSync);
    socket.on('group_removed', onGroupOrRoomSync);
    socket.on('room_updated', onGroupOrRoomSync);

    const typingGc = window.setInterval(() => {
      const now = Date.now();
      setTypingByConv((prev) => {
        let changed = false;
        const next: Record<string, TypingUser[]> = {};
        for (const [cid, list] of Object.entries(prev)) {
          const filtered = list.filter((t) => t.expiresAt > now);
          if (filtered.length !== list.length) changed = true;
          next[cid] = filtered;
        }
        return changed ? next : prev;
      });
    }, 1000);

    return () => {
      window.clearInterval(typingGc);
      socket.off('connect', onConnect);
      socket.off('disconnect', onDisconnect);
      socket.off('online_users_sync', onOnlineSync);
      socket.off('user_online', onUserOnline);
      socket.off('user_offline', onUserOffline);
      socket.off('receive_message', onReceiveMessage);
      socket.off('conversation_updated', onConversationUpdated);
      socket.off('message_updated', onMessageUpdated);
      socket.off('message_deleted', onMessageDeleted);
      socket.off('message_read', onMessageRead);
      socket.off('typing_start', onTypingStart);
      socket.off('typing_stop', onTypingStop);
      socket.off('notification_received', onNotification);
      socket.off('group_updated', onGroupOrRoomSync);
      socket.off('group_removed', onGroupOrRoomSync);
      socket.off('room_updated', onGroupOrRoomSync);
    };
  }, [user, token, refreshConversations, refreshNotifications]);

  // Cross-instance MongoDB sync fallback when running across stateless serverless instances
  // or whenever Socket.io is temporarily disconnected / reconnecting.
  useEffect(() => {
    if (!user || socketConnected) return;

    let cancelled = false;

    const syncActiveConversation = async () => {
      const convId = activeConvRef.current;
      if (!convId || document.visibilityState !== 'visible') return;
      try {
        const data = await conversationsApi.getMessages(convId, { page: 1, limit: 40 });
        if (cancelled || activeConvRef.current !== convId) return;

        let hasIncomingUnread = false;
        setMessagesByConv((prev) => {
          const existing = prev[convId] || [];
          const incomingIds = new Set(data.messages.map((m) => m.id));
          const pending = existing.filter((m) => m.pending);
          const olderPages = existing.filter((m) => !m.pending && !incomingIds.has(m.id));
          const merged = [...olderPages, ...data.messages, ...pending];
          return { ...prev, [convId]: merged };
        });

        for (const m of data.messages) {
          if (m.sender.id !== user.id && !m.readBy.includes(user.id)) {
            hasIncomingUnread = true;
            break;
          }
        }
        if (hasIncomingUnread) {
          markConversationRead(convId);
        }

        if (Array.isArray(data.typingUsers)) {
          setTypingByConv((prev) => ({
            ...prev,
            [convId]: data.typingUsers!.filter((t) => t.userId !== user.id),
          }));
        }
      } catch {
        // ignore transient polling errors
      }
    };

    const syncWorkspaceMeta = async () => {
      if (document.visibilityState !== 'visible') return;
      try {
        await Promise.all([
          refreshConversations(true),
          refreshNotifications(),
          usersApi.list({ onlineOnly: true, limit: 50 }).then((onlineUsers) => {
            if (!cancelled) {
              setOnlineUserIds(new Set(onlineUsers.map((u) => u.id)));
            }
          }),
        ]);
      } catch {
        // ignore transient metadata sync errors
      }
    };

    const messageInterval = window.setInterval(syncActiveConversation, 2500);
    const metaInterval = window.setInterval(syncWorkspaceMeta, 5000);

    return () => {
      cancelled = true;
      window.clearInterval(messageInterval);
      window.clearInterval(metaInterval);
    };
  }, [user, socketConnected, markConversationRead, refreshConversations, refreshNotifications]);

  const sendMessage = useCallback(
    async (payload: {
      conversationId: string;
      content: string;
      attachments?: Attachment[];
      replyTo?: Message | null;
    }) => {
      if (!user) return;
      const clientTempId = `tmp-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
      const attachments = payload.attachments || [];
      const optimistic: Message = {
        id: clientTempId,
        clientTempId,
        pending: true,
        sender: {
          id: user.id,
          name: user.name,
          username: user.username,
          avatar: user.avatar,
          bio: user.bio,
          isOnline: true,
          lastSeen: null,
          createdAt: user.createdAt,
        },
        conversationId: payload.conversationId,
        content: payload.content,
        messageType:
          attachments.length > 0
            ? attachments[0].mimeType.startsWith('image/')
              ? 'image'
              : 'file'
            : 'text',
        attachments,
        status: 'sent',
        readBy: [user.id],
        replyTo: payload.replyTo
          ? {
              id: payload.replyTo.id,
              content: payload.replyTo.content,
              senderName: payload.replyTo.sender.name,
              deleted: Boolean(payload.replyTo.deletedAt),
            }
          : null,
        editedAt: null,
        deletedAt: null,
        createdAt: new Date().toISOString(),
      };

      setMessagesByConv((prev) => ({
        ...prev,
        [payload.conversationId]: [...(prev[payload.conversationId] || []), optimistic],
      }));

      const socket = getSocket();
      if (socket.connected) {
        await new Promise<void>((resolve, reject) => {
          socket.emit(
            'send_message',
            {
              conversationId: payload.conversationId,
              content: payload.content,
              attachments,
              replyTo: payload.replyTo?.id || null,
              clientTempId,
            },
            (ack: { ok: boolean; error?: string; message?: Message }) => {
              if (!ack?.ok) {
                setMessagesByConv((prev) => ({
                  ...prev,
                  [payload.conversationId]: (prev[payload.conversationId] || []).filter(
                    (m) => m.clientTempId !== clientTempId
                  ),
                }));
                reject(new Error(ack?.error || 'Failed to send message'));
                return;
              }
              resolve();
            }
          );
        });
      } else {
        try {
          const saved = await messagesApi.send({
            conversationId: payload.conversationId,
            content: payload.content,
            attachments,
            replyTo: payload.replyTo?.id || null,
          });
          setMessagesByConv((prev) => ({
            ...prev,
            [payload.conversationId]: (prev[payload.conversationId] || []).map((m) =>
              m.clientTempId === clientTempId ? saved : m
            ),
          }));
          refreshConversations();
        } catch (err) {
          setMessagesByConv((prev) => ({
            ...prev,
            [payload.conversationId]: (prev[payload.conversationId] || []).filter(
              (m) => m.clientTempId !== clientTempId
            ),
          }));
          throw err;
        }
      }
    },
    [user, refreshConversations]
  );

  const editMessage = useCallback(async (messageId: string, content: string) => {
    const updated = await messagesApi.edit(messageId, content);
    setMessagesByConv((prev) => {
      const list = prev[updated.conversationId];
      if (!list) return prev;
      return {
        ...prev,
        [updated.conversationId]: list.map((m) => (m.id === updated.id ? updated : m)),
      };
    });
  }, []);

  const deleteMessage = useCallback(async (messageId: string) => {
    const deleted = await messagesApi.remove(messageId);
    setMessagesByConv((prev) => {
      const list = prev[deleted.conversationId];
      if (!list) return prev;
      return {
        ...prev,
        [deleted.conversationId]: list.map((m) => (m.id === deleted.id ? deleted : m)),
      };
    });
  }, []);

  const openPrivateConversation = useCallback(
    async (participantId: string) => {
      const conv = await conversationsApi.createOrGetPrivate(participantId);
      setConversations((prev) => {
        if (prev.some((c) => c.id === conv.id)) {
          return prev.map((c) => (c.id === conv.id ? conv : c));
        }
        return [conv, ...prev];
      });
      setActiveConversationId(conv.id);
      return conv;
    },
    [setActiveConversationId]
  );

  const emitTypingStart = useCallback((conversationId: string) => {
    const socket = getSocket();
    if (socket.connected) {
      socket.emit('typing_start', { conversationId });
      return;
    }
    const now = Date.now();
    const last = lastTypingPingRef.current[conversationId] || 0;
    if (now - last > 2000) {
      lastTypingPingRef.current[conversationId] = now;
      conversationsApi.setTyping(conversationId, true).catch(() => {});
    }
  }, []);

  const emitTypingStop = useCallback((conversationId: string) => {
    const socket = getSocket();
    if (socket.connected) {
      socket.emit('typing_stop', { conversationId });
      return;
    }
    delete lastTypingPingRef.current[conversationId];
    conversationsApi.setTyping(conversationId, false).catch(() => {});
  }, []);

  const markNotificationRead = useCallback(async (id: string) => {
    await notificationsApi.markRead(id);
    setNotifications((prev) =>
      prev.map((n) => (n.id === id ? { ...n, isRead: true } : n))
    );
    setUnreadNotificationCount((prev) => Math.max(0, prev - 1));
  }, []);

  const markAllNotificationsRead = useCallback(async () => {
    await notificationsApi.markAllRead();
    setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
    setUnreadNotificationCount(0);
  }, []);

  return (
    <ChatContext.Provider
      value={{
        conversations,
        loadingConversations,
        activeConversationId,
        setActiveConversationId,
        messagesByConv,
        hasMoreByConv,
        loadingMessages,
        onlineUserIds,
        typingByConv,
        notifications,
        unreadNotificationCount,
        socketConnected,
        refreshConversations,
        refreshNotifications,
        loadMessages,
        sendMessage,
        editMessage,
        deleteMessage,
        markConversationRead,
        openPrivateConversation,
        emitTypingStart,
        emitTypingStop,
        markNotificationRead,
        markAllNotificationsRead,
      }}
    >
      {children}
    </ChatContext.Provider>
  );
}

export function useChat(): ChatContextValue {
  const ctx = useContext(ChatContext);
  if (!ctx) {
    throw new Error('useChat must be used inside ChatProvider');
  }
  return ctx;
}
