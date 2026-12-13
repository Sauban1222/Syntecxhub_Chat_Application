export interface PublicUser {
  id: string;
  name: string;
  username: string;
  avatar: string;
  bio: string;
  isOnline: boolean;
  lastSeen: string | null;
  createdAt: string;
}

export interface SelfUser extends PublicUser {
  email: string;
  privacy: {
    showOnlineStatus: boolean;
    showLastSeen: boolean;
    readReceipts: boolean;
  };
  themePreference: 'light' | 'dark';
  updatedAt: string;
}

export interface Attachment {
  url: string;
  name: string;
  mimeType: string;
  size: number;
}

export interface MessageReplyPreview {
  id: string;
  content: string;
  senderName: string;
  deleted: boolean;
}

export interface Message {
  id: string;
  sender: PublicUser;
  conversationId: string;
  content: string;
  messageType: 'text' | 'image' | 'file' | 'system';
  attachments: Attachment[];
  status: 'sent' | 'delivered' | 'read';
  readBy: string[];
  replyTo: MessageReplyPreview | null;
  editedAt: string | null;
  deletedAt: string | null;
  createdAt: string;
  clientTempId?: string;
  pending?: boolean;
}

export interface ConversationGroupMeta {
  id: string;
  name: string;
  description: string;
  image: string;
  adminId: string;
  memberCount: number;
}

export interface ConversationRoomMeta {
  id: string;
  name: string;
  description: string;
  topic: string;
  memberCount: number;
  isMember: boolean;
}

export interface Conversation {
  id: string;
  conversationType: 'private' | 'group' | 'room';
  participants: PublicUser[];
  unreadCount: number;
  lastMessage: Message | null;
  group: ConversationGroupMeta | null;
  room: ConversationRoomMeta | null;
  updatedAt: string;
  createdAt: string;
}

export interface GroupDetail {
  id: string;
  name: string;
  description: string;
  image: string;
  admin: PublicUser | null;
  members: PublicUser[];
  conversationId: string;
  createdAt: string;
}

export interface ChatRoom {
  id: string;
  name: string;
  description: string;
  topic: string;
  conversationId: string;
  memberCount: number;
  isMember: boolean;
  members: PublicUser[];
  createdAt: string;
}

export interface NotificationItem {
  id: string;
  type: 'message' | 'group_invite' | 'group_message' | 'room_activity' | 'system';
  message: string;
  relatedConversationId: string | null;
  isRead: boolean;
  sender: PublicUser | null;
  createdAt: string;
}

export interface GlobalSearchResults {
  users: PublicUser[];
  conversations: Conversation[];
  rooms: ChatRoom[];
  messages: Message[];
}
