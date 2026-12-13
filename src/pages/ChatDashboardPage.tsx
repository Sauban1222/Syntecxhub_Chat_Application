import {
  Loader2,
  MessageSquarePlus,
  Search,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { Avatar } from '../components/Avatar';
import { BrandMark } from '../components/BrandMark';
import { ChatThread } from '../components/ChatThread';
import { CreateGroupModal } from '../components/CreateGroupModal';
import { NewChatModal } from '../components/NewChatModal';
import { useAuth } from '../context/AuthContext';
import { useChat } from '../context/ChatContext';
import { useDebounce } from '../hooks/useDebounce';
import { WorkspaceLayout } from '../layouts/WorkspaceLayout';
import { conversationsApi, searchApi, usersApi } from '../services/api';
import type {
  Conversation,
  GlobalSearchResults,
  PublicUser,
} from '../types/chat';
import {
  formatConversationTime,
  getConversationTitle,
  getPeerFromConversation,
} from '../utils/formatters';

type TabFilter = 'all' | 'private' | 'group' | 'room' | 'online';

export default function ChatDashboardPage() {
  const { conversationId } = useParams<{ conversationId?: string }>();
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const {
    conversations,
    loadingConversations,
    activeConversationId,
    setActiveConversationId,
    onlineUserIds,
    typingByConv,
    openPrivateConversation,
    refreshConversations,
  } = useChat();

  const initialTab = (searchParams.get('tab') as TabFilter) || 'all';
  const [filter, setFilter] = useState<TabFilter>(
    ['all', 'private', 'group', 'room', 'online'].includes(initialTab)
      ? initialTab
      : 'all'
  );
  const [searchQuery, setSearchQuery] = useState('');
  const debouncedSearch = useDebounce(searchQuery, 250);
  const [searchResults, setSearchResults] = useState<GlobalSearchResults | null>(null);
  const [searching, setSearching] = useState(false);

  const [onlineDirectory, setOnlineDirectory] = useState<PublicUser[]>([]);
  const [loadingOnline, setLoadingOnline] = useState(false);

  const [showNewChat, setShowNewChat] = useState(false);
  const [showCreateGroup, setShowCreateGroup] = useState(false);
  const [directConv, setDirectConv] = useState<Conversation | null>(null);

  useEffect(() => {
    const tabParam = searchParams.get('tab') as TabFilter | null;
    if (tabParam && ['all', 'private', 'group', 'room', 'online'].includes(tabParam)) {
      setFilter(tabParam);
    }
  }, [searchParams]);

  useEffect(() => {
    setActiveConversationId(conversationId || null);
  }, [conversationId, setActiveConversationId]);

  useEffect(() => {
    if (!conversationId) {
      setDirectConv(null);
      return;
    }
    const found = conversations.find((c) => c.id === conversationId);
    if (found) {
      setDirectConv(found);
    } else {
      conversationsApi
        .getById(conversationId)
        .then(setDirectConv)
        .catch(() => setDirectConv(null));
    }
  }, [conversationId, conversations]);

  useEffect(() => {
    if (filter !== 'online') return;
    let active = true;
    setLoadingOnline(true);
    usersApi
      .list({ onlineOnly: true, limit: 50 })
      .then((list) => {
        if (active) setOnlineDirectory(list);
      })
      .catch(() => {
        if (active) setOnlineDirectory([]);
      })
      .finally(() => {
        if (active) setLoadingOnline(false);
      });
    return () => {
      active = false;
    };
  }, [filter, onlineUserIds.size]);

  useEffect(() => {
    const q = debouncedSearch.trim();
    if (!q) {
      setSearchResults(null);
      return;
    }
    let active = true;
    setSearching(true);
    searchApi
      .search(q)
      .then((res) => {
        if (active) setSearchResults(res);
      })
      .catch(() => {
        if (active) setSearchResults(null);
      })
      .finally(() => {
        if (active) setSearching(false);
      });
    return () => {
      active = false;
    };
  }, [debouncedSearch]);

  const filteredConversations = useMemo(() => {
    if (filter === 'online') return [];
    return conversations.filter((c) => {
      if (filter === 'all') return true;
      return c.conversationType === filter;
    });
  }, [conversations, filter]);

  const selectedConversation = useMemo(() => {
    if (!conversationId) return null;
    return conversations.find((c) => c.id === conversationId) || directConv;
  }, [conversationId, conversations, directConv]);

  function handleSelectTab(next: TabFilter) {
    setFilter(next);
    if (next === 'all') {
      setSearchParams({});
    } else {
      setSearchParams({ tab: next });
    }
  }

  async function handleStartPrivateChat(targetUser: PublicUser) {
    const conv = await openPrivateConversation(targetUser.id);
    setSearchQuery('');
    setSearchResults(null);
    navigate(`/chat/${conv.id}`);
  }

  async function handleOpenParticipantChat(participantId: string) {
    const conv = await openPrivateConversation(participantId);
    navigate(`/chat/${conv.id}`);
  }

  const showMiddleList = !selectedConversation;

  return (
    <WorkspaceLayout activeFilter={filter} onSelectFilter={handleSelectTab}>
      <div className="flex h-full min-h-0 overflow-hidden">
        {/* Middle Panel: Conversation List & Search */}
        <section
          aria-label="Conversations"
          className={`${
            showMiddleList ? 'flex' : 'hidden lg:flex'
          } w-full lg:w-80 xl:w-96 shrink-0 flex-col border-r border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] h-full`}
        >
          {/* Mobile Header */}
          <div className="md:hidden h-14 px-4 border-b border-slate-100 dark:border-slate-800/70 flex items-center justify-between shrink-0">
            <BrandMark size="sm" />
          </div>

          {/* Panel Header */}
          <div className="h-16 px-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2 shrink-0">
            <h1 className="font-display text-lg font-bold tracking-tight text-slate-900 dark:text-white">
              {filter === 'online' ? 'Online Users' : 'Messages'}
            </h1>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setShowNewChat(true)}
                title="Start private chat"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-medium transition-colors whitespace-nowrap"
              >
                <MessageSquarePlus className="w-3.5 h-3.5" />
                <span>New Chat</span>
              </button>
              <button
                type="button"
                onClick={() => setShowCreateGroup(true)}
                title="Create group chat"
                aria-label="Create group chat"
                className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
              >
                <Users className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Search & Segmented Filters */}
          <div className="p-3 space-y-2.5 border-b border-slate-200 dark:border-slate-800 shrink-0">
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search users, chats, messages..."
                className="w-full pl-9 pr-8 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery('');
                    setSearchResults(null);
                  }}
                  aria-label="Clear search"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-900 rounded-lg overflow-x-auto">
              {(
                [
                  { id: 'all', label: 'All' },
                  { id: 'private', label: 'Direct' },
                  { id: 'group', label: 'Groups' },
                  { id: 'room', label: 'Rooms' },
                  { id: 'online', label: 'Online' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => handleSelectTab(tab.id)}
                  className={`flex-1 px-2.5 py-1 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                    filter === tab.id
                      ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          {/* List Content */}
          <div className="flex-1 overflow-y-auto pb-16 md:pb-2">
            {searchQuery.trim() ? (
              <div className="p-2 space-y-4">
                {searching ? (
                  <div className="py-8 flex items-center justify-center gap-2 text-xs text-slate-500">
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Searching...</span>
                  </div>
                ) : searchResults ? (
                  <>
                    {searchResults.users.length > 0 && (
                      <div>
                        <div className="px-2 py-1 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                          People ({searchResults.users.length})
                        </div>
                        {searchResults.users.map((u) => (
                          <button
                            key={u.id}
                            type="button"
                            onClick={() => handleStartPrivateChat(u)}
                            className="w-full flex items-center gap-3 px-2.5 py-2 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800/70 text-left"
                          >
                            <Avatar
                              name={u.name}
                              src={u.avatar}
                              size="sm"
                              isOnline={onlineUserIds.has(u.id) || u.isOnline}
                              showPresence={true}
                            />
                            <div className="min-w-0 flex-1">
                              <div className="text-sm font-medium truncate">{u.name}</div>
                              <div className="text-xs text-slate-500 truncate">@{u.username}</div>
                            </div>
                          </button>
                        ))}
                      </div>
                    )}

                    {searchResults.conversations.length > 0 && (
                      <div>
                        <div className="px-2 py-1 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                          Conversations ({searchResults.conversations.length})
                        </div>
                        {searchResults.conversations.map((c) => {
                          const title = user ? getConversationTitle(c, user.id) : 'Chat';
                          return (
                            <button
                              key={c.id}
                              type="button"
                              onClick={() => navigate(`/chat/${c.id}`)}
                              className="w-full flex items-center gap-3 px-2.5 py-2 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800/70 text-left"
                            >
                              <Avatar name={title} size="sm" />
                              <div className="min-w-0 flex-1">
                                <div className="text-sm font-medium truncate">{title}</div>
                                <div className="text-xs text-slate-500 truncate">
                                  {c.conversationType}
                                </div>
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    )}

                    {searchResults.messages.length > 0 && (
                      <div>
                        <div className="px-2 py-1 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                          Messages ({searchResults.messages.length})
                        </div>
                        {searchResults.messages.map((m) => (
                          <button
                            key={m.id}
                            type="button"
                            onClick={() => navigate(`/chat/${m.conversationId}`)}
                            className="w-full px-2.5 py-2 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800/70 text-left"
                          >
                            <div className="flex items-center justify-between text-xs">
                              <span className="font-medium">{m.sender.name}</span>
                              <span className="font-mono text-[10px] text-slate-400">
                                {formatConversationTime(m.createdAt)}
                              </span>
                            </div>
                            <div className="text-xs text-slate-500 truncate mt-0.5">
                              {m.content}
                            </div>
                          </button>
                        ))}
                      </div>
                    )}

                    {searchResults.users.length === 0 &&
                      searchResults.conversations.length === 0 &&
                      searchResults.messages.length === 0 && (
                        <div className="py-10 text-center text-xs text-slate-500">
                          No results found for "{searchQuery}".
                        </div>
                      )}
                  </>
                ) : null}
              </div>
            ) : filter === 'online' ? (
              <div className="p-2 space-y-1">
                {loadingOnline ? (
                  <div className="py-10 flex items-center justify-center gap-2 text-xs text-slate-500">
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Checking online presence...</span>
                  </div>
                ) : onlineDirectory.length === 0 ? (
                  <div className="py-12 px-4 text-center space-y-2">
                    <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
                      No other users online right now
                    </p>
                    <p className="text-xs text-slate-500">
                      Open another browser session or invite a teammate to chat in real time.
                    </p>
                  </div>
                ) : (
                  onlineDirectory.map((u) => (
                    <button
                      key={u.id}
                      type="button"
                      onClick={() => handleStartPrivateChat(u)}
                      className="w-full flex items-center justify-between px-3 py-2.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800/70 text-left transition-colors"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <Avatar
                          name={u.name}
                          src={u.avatar}
                          size="md"
                          isOnline={true}
                          showPresence={true}
                        />
                        <div className="min-w-0">
                          <div className="text-sm font-semibold truncate">{u.name}</div>
                          <div className="text-xs text-emerald-600 dark:text-emerald-400">
                            Online · @{u.username}
                          </div>
                        </div>
                      </div>
                      <UserPlus className="w-4 h-4 text-slate-400 shrink-0" />
                    </button>
                  ))
                )}
              </div>
            ) : loadingConversations && filteredConversations.length === 0 ? (
              <div className="py-12 flex items-center justify-center gap-2 text-xs text-slate-500">
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Loading conversations...</span>
              </div>
            ) : filteredConversations.length === 0 ? (
              <div className="py-12 px-5 text-center space-y-3">
                <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
                  No conversations yet
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Search for registered members or join a public chat room to begin messaging.
                </p>
                <button
                  type="button"
                  onClick={() => setShowNewChat(true)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-medium"
                >
                  <MessageSquarePlus className="w-3.5 h-3.5" />
                  <span>Find someone to message</span>
                </button>
              </div>
            ) : (
              <div className="p-2 space-y-0.5">
                {filteredConversations.map((conv) => {
                  const isActive = conv.id === selectedConversation?.id;
                  const peer = user ? getPeerFromConversation(conv, user.id) : null;
                  const title = user ? getConversationTitle(conv, user.id) : 'Chat';
                  const isOnline = peer
                    ? onlineUserIds.has(peer.id) || peer.isOnline
                    : false;
                  const typingUsers = typingByConv[conv.id] || [];
                  const preview =
                    typingUsers.length > 0
                      ? `${typingUsers[0].name} is typing...`
                      : conv.lastMessage
                        ? conv.lastMessage.deletedAt
                          ? 'Message deleted'
                          : conv.lastMessage.content || 'Sent an attachment'
                        : 'No messages yet';

                  return (
                    <button
                      key={conv.id}
                      type="button"
                      onClick={() => navigate(`/chat/${conv.id}`)}
                      className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-left transition-colors ${
                        isActive
                          ? 'bg-blue-50 dark:bg-blue-950/40'
                          : 'hover:bg-slate-100 dark:hover:bg-slate-800/60'
                      }`}
                    >
                      <Avatar
                        name={title}
                        src={peer?.avatar || conv.group?.image || ''}
                        size="md"
                        isOnline={isOnline}
                        showPresence={conv.conversationType === 'private'}
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <span
                            className={`text-sm font-semibold truncate ${
                              isActive
                                ? 'text-blue-700 dark:text-blue-300'
                                : 'text-slate-900 dark:text-slate-100'
                            }`}
                          >
                            {title}
                          </span>
                          <time className="text-[11px] font-mono tabular-nums text-slate-400 shrink-0">
                            {formatConversationTime(
                              conv.lastMessage?.createdAt || conv.updatedAt
                            )}
                          </time>
                        </div>

                        <div className="flex items-center justify-between gap-2 mt-0.5">
                          <span
                            className={`text-xs truncate ${
                              typingUsers.length > 0
                                ? 'text-blue-600 dark:text-blue-400 font-medium'
                                : 'text-slate-500 dark:text-slate-400'
                            }`}
                          >
                            {preview}
                          </span>
                          {conv.unreadCount > 0 && (
                            <span className="font-mono text-[11px] tabular-nums min-w-[20px] h-5 px-1.5 rounded-md bg-blue-600 text-white flex items-center justify-center shrink-0">
                              {conv.unreadCount > 99 ? '99+' : conv.unreadCount}
                            </span>
                          )}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </section>

        {/* Main Right Chat Area */}
        {selectedConversation ? (
          <ChatThread
            conversation={selectedConversation}
            onBackMobile={() => navigate('/chat')}
            onOpenPrivateChat={handleOpenParticipantChat}
          />
        ) : (
          <div className="hidden lg:flex flex-1 flex-col items-center justify-center p-10 text-center bg-slate-50/70 dark:bg-[#0B1120]">
            <div className="max-w-lg w-full space-y-6">
              <img
                src="/src/assets/images/empty_chat_emblem_1797090407300.jpg"
                alt="Syntecx Chat workspace"
                referrerPolicy="no-referrer"
                className="w-24 h-24 rounded-2xl object-cover border border-slate-200 dark:border-slate-800 mx-auto shadow-xs"
              />
              <div className="space-y-2">
                <h2 className="font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-white [text-wrap:balance]">
                  Select a conversation to start messaging
                </h2>
                <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                  Choose an existing thread on the left, message a workspace member directly, or collaborate inside a topic room.
                </p>
              </div>
              <div className="flex items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={() => setShowNewChat(true)}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-sm font-medium transition-colors whitespace-nowrap"
                >
                  <MessageSquarePlus className="w-4 h-4" />
                  <span>New private chat</span>
                </button>
                <button
                  type="button"
                  onClick={() => navigate('/rooms')}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-sm font-medium transition-colors whitespace-nowrap"
                >
                  <span>Browse chat rooms</span>
                </button>
              </div>
              <div className="grid grid-cols-3 gap-4 pt-6 border-t border-slate-200/80 dark:border-slate-800/80 text-left">
                <div>
                  <div className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                    Direct Messages
                  </div>
                  <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    1-on-1 private threads with read receipts
                  </div>
                </div>
                <div>
                  <div className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                    Team Groups
                  </div>
                  <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Admin-managed member channels
                  </div>
                </div>
                <div>
                  <div className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                    Chat Rooms
                  </div>
                  <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Open topic channels anyone can join
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>

      <NewChatModal
        isOpen={showNewChat}
        onClose={() => setShowNewChat(false)}
        onSelectUser={handleStartPrivateChat}
      />

      <CreateGroupModal
        isOpen={showCreateGroup}
        onClose={() => setShowCreateGroup(false)}
        onCreated={async (grp) => {
          await refreshConversations();
          navigate(`/chat/${grp.conversationId}`);
        }}
      />
    </WorkspaceLayout>
  );
}
