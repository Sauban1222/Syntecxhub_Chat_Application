export interface PublicUserDTO {
  id: string;
  name: string;
  username: string;
  avatar: string;
  bio: string;
  isOnline: boolean;
  lastSeen: string | null;
  createdAt: string;
}

export interface SelfUserDTO extends PublicUserDTO {
  email: string;
  privacy: {
    showOnlineStatus: boolean;
    showLastSeen: boolean;
    readReceipts: boolean;
  };
  themePreference: 'light' | 'dark';
  updatedAt: string;
}

export function escapeRegex(input: string): string {
  return input.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function isSafeMediaUrl(url: string): boolean {
  if (!url) return true;
  if (url.startsWith('/api/uploads/') || url.startsWith('/src/assets/')) return true;
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function sanitizePublicUser(user: any): PublicUserDTO {
  const id = String(user._id || user.id);
  const showOnline = user.privacy?.showOnlineStatus !== false;
  const showLastSeen = user.privacy?.showLastSeen !== false;
  return {
    id,
    name: String(user.name || ''),
    username: String(user.username || ''),
    avatar: String(user.avatar || ''),
    bio: String(user.bio || ''),
    isOnline: showOnline ? Boolean(user.isOnline) : false,
    lastSeen: showLastSeen && user.lastSeen ? new Date(user.lastSeen).toISOString() : null,
    createdAt: user.createdAt ? new Date(user.createdAt).toISOString() : new Date().toISOString(),
  };
}

export function sanitizeSelfUser(user: any): SelfUserDTO {
  const id = String(user._id || user.id);
  return {
    id,
    name: String(user.name || ''),
    username: String(user.username || ''),
    email: String(user.email || ''),
    avatar: String(user.avatar || ''),
    bio: String(user.bio || ''),
    isOnline: Boolean(user.isOnline),
    lastSeen: user.lastSeen ? new Date(user.lastSeen).toISOString() : null,
    privacy: {
      showOnlineStatus: user.privacy?.showOnlineStatus !== false,
      showLastSeen: user.privacy?.showLastSeen !== false,
      readReceipts: user.privacy?.readReceipts !== false,
    },
    themePreference: user.themePreference === 'dark' ? 'dark' : 'light',
    createdAt: user.createdAt ? new Date(user.createdAt).toISOString() : new Date().toISOString(),
    updatedAt: user.updatedAt ? new Date(user.updatedAt).toISOString() : new Date().toISOString(),
  };
}
