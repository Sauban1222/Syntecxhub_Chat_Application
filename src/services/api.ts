import axios from 'axios';
import type {
  Attachment,
  ChatRoom,
  Conversation,
  GlobalSearchResults,
  GroupDetail,
  Message,
  NotificationItem,
  PublicUser,
  SelfUser,
} from '../types/chat';

const SESSION_TOKEN_KEY = 'syntecx_session_token';

function readStoredSessionToken(): string | null {
  try {
    if (typeof window !== 'undefined' && window.sessionStorage) {
      return window.sessionStorage.getItem(SESSION_TOKEN_KEY);
    }
  } catch {
    // ignore restricted storage contexts
  }
  return null;
}

function writeStoredSessionToken(token: string | null): void {
  try {
    if (typeof window !== 'undefined' && window.sessionStorage) {
      if (token) {
        window.sessionStorage.setItem(SESSION_TOKEN_KEY, token);
      } else {
        window.sessionStorage.removeItem(SESSION_TOKEN_KEY);
      }
    }
  } catch {
    // ignore restricted storage contexts
  }
}

let inMemoryAuthToken: string | null = readStoredSessionToken();

export function setInMemoryAuthToken(token: string | null): void {
  inMemoryAuthToken = token;
  writeStoredSessionToken(token);
}

export function getInMemoryAuthToken(): string | null {
  return inMemoryAuthToken;
}

export function resolveApiOrigin(): string {
  const configured = (import.meta.env.VITE_API_URL || '').trim().replace(/\/$/, '');
  if (!configured) return '';

  if (typeof window !== 'undefined') {
    try {
      const parsed = new URL(configured);
      const isLocalTarget =
        parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1';
      const isLocalPage =
        window.location.hostname === 'localhost' ||
        window.location.hostname === '127.0.0.1';
      if (isLocalTarget && (!isLocalPage || parsed.port !== window.location.port)) {
        return '';
      }
      return parsed.origin;
    } catch {
      return '';
    }
  }

  try {
    return new URL(configured).origin;
  } catch {
    return '';
  }
}

function resolveApiBaseUrl(): string {
  const configured = (import.meta.env.VITE_API_URL || '').trim().replace(/\/$/, '');
  if (!configured) return '/api';

  const origin = resolveApiOrigin();
  if (!origin) return '/api';

  return configured.endsWith('/api') ? configured : `${configured}/api`;
}

export const apiClient = axios.create({
  baseURL: resolveApiBaseUrl(),
  withCredentials: true,
  timeout: 15000,
  headers: {
    'Content-Type': 'application/json',
    'X-Requested-With': 'SyntecxChat',
  },
});

apiClient.interceptors.request.use((config) => {
  if (inMemoryAuthToken) {
    config.headers.Authorization = `Bearer ${inMemoryAuthToken}`;
  }
  return config;
});

export function extractApiError(err: unknown, fallback = 'Request failed'): string {
  if (axios.isAxiosError(err)) {
    const status = err.response?.status;
    const rawData = err.response?.data;
    const msg =
      rawData && typeof rawData === 'object' && 'message' in rawData
        ? (rawData as { message?: unknown }).message
        : undefined;
    if (typeof msg === 'string' && msg.trim()) return msg;

    const isHtmlResponse =
      typeof rawData === 'string' &&
      (rawData.toLowerCase().includes('<!doctype') || rawData.toLowerCase().includes('<html'));
    if (status === 405 || status === 404 || isHtmlResponse) {
      return `Backend API endpoint not found on this host (HTTP ${status || 404}). Deploy the Node.js Express server and configure VITE_API_URL or Cloudflare BACKEND_URL.`;
    }

    if (!err.response && err.message === 'Network Error') {
      return 'Unable to reach the server. Please check your connection or wait a moment and try again.';
    }
    if (err.message) return err.message;
  }
  if (err instanceof Error && err.message) return err.message;
  return fallback;
}

export const authApi = {
  async register(payload: {
    name: string;
    username: string;
    email: string;
    password: string;
    confirmPassword: string;
    avatar?: string;
  }): Promise<{ user: SelfUser; token: string }> {
    const res = await apiClient.post('/auth/register', payload);
    return res.data;
  },

  async login(payload: {
    identifier: string;
    password: string;
  }): Promise<{ user: SelfUser; token: string }> {
    const res = await apiClient.post('/auth/login', payload);
    return res.data;
  },

  async logout(): Promise<void> {
    await apiClient.post('/auth/logout');
  },

  async me(): Promise<{ user: SelfUser }> {
    const res = await apiClient.get('/auth/me');
    return res.data;
  },

  async session(): Promise<{ authenticated: boolean; user: SelfUser | null; token?: string }> {
    const res = await apiClient.get('/auth/session');
    return res.data;
  },

  async forgotPassword(email: string): Promise<{ message: string }> {
    const res = await apiClient.post('/auth/forgot-password', { email });
    return res.data;
  },

  async resetPassword(payload: {
    email: string;
    resetToken: string;
    newPassword: string;
  }): Promise<{ message: string }> {
    const res = await apiClient.post('/auth/reset-password', payload);
    return res.data;
  },
};

export const usersApi = {
  async list(params?: {
    search?: string;
    onlineOnly?: boolean;
    limit?: number;
  }): Promise<PublicUser[]> {
    const res = await apiClient.get('/users', { params });
    return res.data.users;
  },

  async getById(id: string): Promise<PublicUser> {
    const res = await apiClient.get(`/users/${id}`);
    return res.data.user;
  },

  async updateProfile(payload: {
    name?: string;
    bio?: string;
    avatar?: string;
    themePreference?: 'light' | 'dark';
    privacy?: Partial<SelfUser['privacy']>;
  }): Promise<SelfUser> {
    const res = await apiClient.put('/users/profile', payload);
    return res.data.user;
  },

  async updatePassword(payload: {
    currentPassword: string;
    newPassword: string;
  }): Promise<{ message: string }> {
    const res = await apiClient.put('/users/password', payload);
    return res.data;
  },
};

export const conversationsApi = {
  async list(type?: 'private' | 'group' | 'room'): Promise<Conversation[]> {
    const res = await apiClient.get('/conversations', {
      params: type ? { type } : undefined,
    });
    return res.data.conversations;
  },

  async createOrGetPrivate(participantId: string): Promise<Conversation> {
    const res = await apiClient.post('/conversations', { participantId });
    return res.data.conversation;
  },

  async getById(id: string): Promise<Conversation> {
    const res = await apiClient.get(`/conversations/${id}`);
    return res.data.conversation;
  },

  async getMessages(
    conversationId: string,
    params?: { page?: number; limit?: number; search?: string }
  ): Promise<{
    messages: Message[];
    hasMore: boolean;
    total: number;
    typingUsers?: { userId: string; name: string; expiresAt: number }[];
  }> {
    const res = await apiClient.get(`/conversations/${conversationId}/messages`, {
      params,
    });
    return res.data;
  },

  async markRead(conversationId: string): Promise<{ updatedMessageIds: string[] }> {
    const res = await apiClient.put(`/conversations/${conversationId}/read`);
    return res.data;
  },

  async setTyping(conversationId: string, isTyping: boolean): Promise<void> {
    await apiClient.post(`/conversations/${conversationId}/typing`, { isTyping });
  },
};

export const messagesApi = {
  async send(payload: {
    conversationId: string;
    content: string;
    attachments?: Attachment[];
    replyTo?: string | null;
  }): Promise<Message> {
    const res = await apiClient.post('/messages', payload);
    return res.data.message;
  },

  async edit(messageId: string, content: string): Promise<Message> {
    const res = await apiClient.put(`/messages/${messageId}`, { content });
    return res.data.message;
  },

  async remove(messageId: string): Promise<Message> {
    const res = await apiClient.delete(`/messages/${messageId}`);
    return res.data.message;
  },
};

export const groupsApi = {
  async list(): Promise<GroupDetail[]> {
    const res = await apiClient.get('/groups');
    return res.data.groups;
  },

  async getById(id: string): Promise<GroupDetail> {
    const res = await apiClient.get(`/groups/${id}`);
    return res.data.group;
  },

  async create(payload: {
    name: string;
    description?: string;
    image?: string;
    memberIds: string[];
  }): Promise<GroupDetail> {
    const res = await apiClient.post('/groups', payload);
    return res.data.group;
  },

  async update(
    id: string,
    payload: { name?: string; description?: string; image?: string }
  ): Promise<GroupDetail> {
    const res = await apiClient.put(`/groups/${id}`, payload);
    return res.data.group;
  },

  async addMembers(id: string, memberIds: string[]): Promise<GroupDetail> {
    const res = await apiClient.post(`/groups/${id}/members`, { memberIds });
    return res.data.group;
  },

  async removeMember(id: string, userId: string): Promise<{ left: boolean; group: GroupDetail | null }> {
    const res = await apiClient.delete(`/groups/${id}/members/${userId}`);
    return res.data;
  },
};

export const roomsApi = {
  async list(search?: string): Promise<ChatRoom[]> {
    const res = await apiClient.get('/rooms', {
      params: search ? { search } : undefined,
    });
    return res.data.rooms;
  },

  async create(payload: {
    name: string;
    description: string;
    topic: string;
  }): Promise<ChatRoom> {
    const res = await apiClient.post('/rooms', payload);
    return res.data.room;
  },

  async join(roomId: string): Promise<ChatRoom> {
    const res = await apiClient.post(`/rooms/${roomId}/join`);
    return res.data.room;
  },

  async leave(roomId: string): Promise<ChatRoom> {
    const res = await apiClient.post(`/rooms/${roomId}/leave`);
    return res.data.room;
  },
};

export const notificationsApi = {
  async list(): Promise<{ notifications: NotificationItem[]; unreadCount: number }> {
    const res = await apiClient.get('/notifications');
    return res.data;
  },

  async markRead(id: string): Promise<void> {
    await apiClient.put(`/notifications/${id}/read`);
  },

  async markAllRead(): Promise<void> {
    await apiClient.put('/notifications/read-all');
  },
};

export const uploadsApi = {
  async uploadFile(file: File): Promise<Attachment> {
    const formData = new FormData();
    formData.append('file', file);
    const res = await apiClient.post('/uploads', formData, {
      headers: {
        'Content-Type': 'multipart/form-data',
      },
    });
    return res.data.file;
  },
};

export const searchApi = {
  async search(q: string): Promise<GlobalSearchResults> {
    const res = await apiClient.get('/search', { params: { q } });
    return res.data;
  },
};
