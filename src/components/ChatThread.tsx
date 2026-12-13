import {
  ArrowDown,
  ArrowLeft,
  Check,
  CheckCheck,
  Download,
  Edit3,
  FileText,
  Info,
  Loader2,
  Paperclip,
  Reply,
  Search,
  Send,
  Smile,
  Trash2,
  UserMinus,
  UserPlus,
  X,
} from 'lucide-react';
import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type FormEvent,
  type KeyboardEvent,
} from 'react';
import { useAuth } from '../context/AuthContext';
import { useChat } from '../context/ChatContext';
import { useDebounce } from '../hooks/useDebounce';
import {
  conversationsApi,
  extractApiError,
  groupsApi,
  uploadsApi,
  usersApi,
} from '../services/api';
import type {
  Attachment,
  Conversation,
  GroupDetail,
  Message,
  PublicUser,
} from '../types/chat';
import {
  formatDateSeparator,
  formatFileSize,
  formatLastSeen,
  formatMessageTime,
  getConversationTitle,
  getPeerFromConversation,
  isSafeUrl,
  resolveMediaUrl,
} from '../utils/formatters';
import { Avatar } from './Avatar';

const EMOJIS = [
  '👍', '👏', '🎉', '🔥', '✅', '🚀', '💡', '❤️',
  '😊', '😄', '🙌', '🤝', '👀', '💬', '⚡', '📌',
];

interface ChatThreadProps {
  conversation: Conversation;
  onBackMobile?: () => void;
  onOpenPrivateChat?: (participantId: string) => void;
}

export function ChatThread({
  conversation,
  onBackMobile,
  onOpenPrivateChat,
}: ChatThreadProps) {
  const { user } = useAuth();
  const {
    messagesByConv,
    hasMoreByConv,
    loadingMessages,
    onlineUserIds,
    typingByConv,
    loadMessages,
    sendMessage,
    editMessage,
    deleteMessage,
    emitTypingStart,
    emitTypingStop,
    refreshConversations,
  } = useChat();

  const [page, setPage] = useState(1);
  const [composerText, setComposerText] = useState('');
  const [pendingAttachments, setPendingAttachments] = useState<Attachment[]>([]);
  const [uploading, setUploading] = useState(false);
  const [sending, setSending] = useState(false);
  const [replyTarget, setReplyTarget] = useState<Message | null>(null);
  const [editingMsg, setEditingMsg] = useState<Message | null>(null);
  const [editValue, setEditValue] = useState('');
  const [showEmojiPicker, setShowEmojiPicker] = useState(false);
  const [showInfoPanel, setShowInfoPanel] = useState(false);
  const [showSearchBar, setShowSearchBar] = useState(false);
  const [msgSearch, setMsgSearch] = useState('');
  const debouncedMsgSearch = useDebounce(msgSearch, 250);
  const [searchResults, setSearchResults] = useState<Message[] | null>(null);
  const [composerError, setComposerError] = useState('');

  // Group detail state when viewing a group conversation
  const [groupDetail, setGroupDetail] = useState<GroupDetail | null>(null);
  const [addMemberSearch, setAddMemberSearch] = useState('');
  const [directoryUsers, setDirectoryUsers] = useState<PublicUser[]>([]);
  const [groupActionBusy, setGroupActionBusy] = useState(false);

  const [showScrollBottom, setShowScrollBottom] = useState(false);

  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const composerRef = useRef<HTMLTextAreaElement | null>(null);
  const emojiContainerRef = useRef<HTMLDivElement | null>(null);
  const typingTimeoutRef = useRef<number | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const messages = messagesByConv[conversation.id] || [];
  const hasMore = Boolean(hasMoreByConv[conversation.id]);
  const typingUsers = typingByConv[conversation.id] || [];

  useEffect(() => {
    setPage(1);
    setReplyTarget(null);
    setEditingMsg(null);
    setMsgSearch('');
    setSearchResults(null);
    setShowSearchBar(false);
    setShowEmojiPicker(false);
    setShowScrollBottom(false);
    setComposerError('');
    loadMessages(conversation.id, 1);
  }, [conversation.id, loadMessages]);

  useEffect(() => {
    if (!showEmojiPicker) return;
    function handleOutsideClick(event: MouseEvent) {
      if (
        emojiContainerRef.current &&
        !emojiContainerRef.current.contains(event.target as Node)
      ) {
        setShowEmojiPicker(false);
      }
    }
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, [showEmojiPicker]);

  useEffect(() => {
    function handleWindowKeyDown(e: globalThis.KeyboardEvent) {
      if (e.key !== 'Escape') return;
      if (showEmojiPicker) {
        setShowEmojiPicker(false);
      } else if (editingMsg) {
        setEditingMsg(null);
      } else if (replyTarget) {
        setReplyTarget(null);
      } else if (showInfoPanel) {
        setShowInfoPanel(false);
      }
    }
    window.addEventListener('keydown', handleWindowKeyDown);
    return () => window.removeEventListener('keydown', handleWindowKeyDown);
  }, [showEmojiPicker, editingMsg, replyTarget, showInfoPanel]);

  useEffect(() => {
    if (!showSearchBar || !debouncedMsgSearch.trim()) {
      setSearchResults(null);
      return;
    }
    let active = true;
    conversationsApi
      .getMessages(conversation.id, { page: 1, limit: 40, search: debouncedMsgSearch.trim() })
      .then((res) => {
        if (active) setSearchResults(res.messages);
      })
      .catch(() => {
        if (active) setSearchResults([]);
      });
    return () => {
      active = false;
    };
  }, [conversation.id, debouncedMsgSearch, showSearchBar]);

  useEffect(() => {
    if (showInfoPanel && conversation.conversationType === 'group' && conversation.group) {
      groupsApi
        .getById(conversation.group.id)
        .then(setGroupDetail)
        .catch(() => setGroupDetail(null));
      usersApi
        .list({ search: addMemberSearch, limit: 20 })
        .then(setDirectoryUsers)
        .catch(() => setDirectoryUsers([]));
    }
  }, [showInfoPanel, conversation.conversationType, conversation.group, addMemberSearch]);

  useEffect(() => {
    if (page === 1 && !showScrollBottom) {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages.length, page, showScrollBottom]);

  const peer = user ? getPeerFromConversation(conversation, user.id) : null;
  const title = user ? getConversationTitle(conversation, user.id) : 'Chat';
  const peerOnline = peer ? onlineUserIds.has(peer.id) || peer.isOnline : false;

  const statusText = useMemo(() => {
    if (typingUsers.length > 0) {
      return typingUsers.length === 1
        ? `${typingUsers[0].name} is typing...`
        : `${typingUsers.length} people typing...`;
    }
    if (conversation.conversationType === 'private' && peer) {
      return peerOnline ? 'Online' : formatLastSeen(peer.lastSeen);
    }
    if (conversation.conversationType === 'group' && conversation.group) {
      return `${conversation.group.memberCount} members`;
    }
    if (conversation.conversationType === 'room' && conversation.room) {
      return `${conversation.room.topic} · ${conversation.room.memberCount} members`;
    }
    return '';
  }, [typingUsers, conversation, peer, peerOnline]);

  const sharedMedia = useMemo(() => {
    const items: { id: string; url: string; name: string; mimeType: string; size: number }[] = [];
    for (const m of messages) {
      if (m.deletedAt) continue;
      for (const att of m.attachments) {
        items.push({ id: `${m.id}-${att.url}`, ...att });
      }
    }
    return items;
  }, [messages]);

  const displayedMessages = searchResults !== null ? searchResults : messages;

  async function handleLoadOlder() {
    const nextPage = page + 1;
    setPage(nextPage);
    await loadMessages(conversation.id, nextPage);
  }

  function handleViewportScroll() {
    const el = scrollContainerRef.current;
    if (!el) return;
    const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    setShowScrollBottom(distanceFromBottom > 240);
  }

  function resizeComposer(el?: HTMLTextAreaElement | null) {
    const target = el || composerRef.current;
    if (!target) return;
    target.style.height = 'auto';
    target.style.height = `${Math.min(target.scrollHeight, 128)}px`;
  }

  function handleTypingChange(nextValue: string) {
    setComposerText(nextValue);
    resizeComposer();
    emitTypingStart(conversation.id);
    if (typingTimeoutRef.current) {
      window.clearTimeout(typingTimeoutRef.current);
    }
    typingTimeoutRef.current = window.setTimeout(() => {
      emitTypingStop(conversation.id);
    }, 1800);
  }

  async function handleFileSelect(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setComposerError('');
    setUploading(true);
    try {
      const uploaded = await uploadsApi.uploadFile(file);
      setPendingAttachments((prev) => [...prev, uploaded]);
    } catch (err) {
      setComposerError(extractApiError(err, 'Unable to upload file'));
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  }

  async function handleSend(e?: FormEvent) {
    if (e) e.preventDefault();
    setComposerError('');
    const content = composerText.trim();
    if (!content && pendingAttachments.length === 0) return;

    const attachmentsToSend = [...pendingAttachments];
    const replyToSend = replyTarget;
    setComposerText('');
    if (composerRef.current) {
      composerRef.current.style.height = 'auto';
    }
    setPendingAttachments([]);
    setReplyTarget(null);
    setShowEmojiPicker(false);
    setShowScrollBottom(false);
    emitTypingStop(conversation.id);

    setSending(true);
    try {
      await sendMessage({
        conversationId: conversation.id,
        content,
        attachments: attachmentsToSend,
        replyTo: replyToSend,
      });
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    } catch (err) {
      setComposerText(content);
      setPendingAttachments(attachmentsToSend);
      setComposerError(extractApiError(err, 'Message failed to send. Please retry.'));
    } finally {
      setSending(false);
    }
  }

  function handleKeyDown(e: KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  }

  async function handleSaveEdit(e: FormEvent) {
    e.preventDefault();
    if (!editingMsg || !editValue.trim()) return;
    try {
      await editMessage(editingMsg.id, editValue.trim());
      setEditingMsg(null);
      setEditValue('');
    } catch (err) {
      setComposerError(extractApiError(err, 'Unable to update message'));
    }
  }

  async function handleDeleteMsg(msgId: string) {
    try {
      await deleteMessage(msgId);
    } catch (err) {
      setComposerError(extractApiError(err, 'Unable to delete message'));
    }
  }

  async function handleAddMember(userId: string) {
    if (!groupDetail) return;
    setGroupActionBusy(true);
    try {
      const updated = await groupsApi.addMembers(groupDetail.id, [userId]);
      setGroupDetail(updated);
      await refreshConversations();
    } catch (err) {
      setComposerError(extractApiError(err, 'Could not add member'));
    } finally {
      setGroupActionBusy(false);
    }
  }

  async function handleRemoveMember(targetId: string) {
    if (!groupDetail) return;
    setGroupActionBusy(true);
    try {
      const res = await groupsApi.removeMember(groupDetail.id, targetId);
      if (res.left) {
        await refreshConversations();
        if (onBackMobile) onBackMobile();
      } else if (res.group) {
        setGroupDetail(res.group);
        await refreshConversations();
      }
    } catch (err) {
      setComposerError(extractApiError(err, 'Could not update membership'));
    } finally {
      setGroupActionBusy(false);
    }
  }

  const isRoomNonMember =
    conversation.conversationType === 'room' &&
    conversation.room &&
    !conversation.room.isMember;

  return (
    <div className="flex h-full min-w-0 flex-1 bg-white dark:bg-[#0B1120]">
      {/* Center Thread Column */}
      <div className="flex flex-col flex-1 min-w-0 h-full">
        {/* Thread Header */}
        <header className="h-16 px-4 sm:px-5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3 shrink-0 bg-white dark:bg-[#0F172A]">
          <div className="flex items-center gap-3 min-w-0">
            {onBackMobile && (
              <button
                type="button"
                onClick={onBackMobile}
                aria-label="Back to conversations"
                className="lg:hidden p-2 -ml-2 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <ArrowLeft className="w-5 h-5" />
              </button>
            )}
            <Avatar
              name={title}
              src={
                peer?.avatar ||
                conversation.group?.image ||
                ''
              }
              size="md"
              isOnline={peerOnline}
              showPresence={conversation.conversationType === 'private'}
            />
            <div className="min-w-0">
              <h2 className="font-display text-sm sm:text-base font-semibold text-slate-900 dark:text-white truncate">
                {title}
              </h2>
              <p
                className={`text-xs truncate ${
                  typingUsers.length > 0
                    ? 'text-blue-600 dark:text-blue-400 font-medium'
                    : peerOnline && conversation.conversationType === 'private'
                      ? 'text-emerald-600 dark:text-emerald-400'
                      : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                {statusText}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => setShowSearchBar((prev) => !prev)}
              aria-label="Search messages in conversation"
              className={`p-2 rounded-lg transition-colors ${
                showSearchBar
                  ? 'bg-blue-50 dark:bg-blue-950/50 text-blue-600 dark:text-blue-400'
                  : 'text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              <Search className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setShowInfoPanel((prev) => !prev)}
              aria-label="Toggle conversation info"
              className={`p-2 rounded-lg transition-colors ${
                showInfoPanel
                  ? 'bg-blue-50 dark:bg-blue-950/50 text-blue-600 dark:text-blue-400'
                  : 'text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              <Info className="w-4 h-4" />
            </button>
          </div>
        </header>

        {/* Optional In-Conversation Search Bar */}
        {showSearchBar && (
          <div className="px-4 py-2.5 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/70 flex items-center gap-2">
            <Search className="w-4 h-4 text-slate-400 shrink-0" />
            <input
              type="text"
              autoFocus
              value={msgSearch}
              onChange={(e) => setMsgSearch(e.target.value)}
              placeholder="Search message history..."
              className="flex-1 bg-transparent text-sm text-slate-900 dark:text-slate-100 focus:outline-none"
            />
            {msgSearch && (
              <button
                type="button"
                onClick={() => {
                  setMsgSearch('');
                  setSearchResults(null);
                }}
                className="text-xs text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
              >
                Clear
              </button>
            )}
          </div>
        )}

        {/* Messages Viewport */}
        <div className="relative flex-1 min-h-0 flex flex-col">
          <div
            ref={scrollContainerRef}
            onScroll={handleViewportScroll}
            className="flex-1 overflow-y-auto px-4 sm:px-6 py-4 bg-slate-50/70 dark:bg-[#0B1120]"
          >
            {hasMore && searchResults === null && (
              <div className="text-center pb-3">
                <button
                  type="button"
                  disabled={loadingMessages}
                  onClick={handleLoadOlder}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  {loadingMessages && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>Load older messages</span>
                </button>
              </div>
            )}

            {loadingMessages && displayedMessages.length === 0 ? (
              <div className="h-full flex items-center justify-center text-sm text-slate-500 gap-2">
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Loading conversation history...</span>
              </div>
            ) : displayedMessages.length === 0 ? (
              <div className="h-full flex flex-col items-center justify-center text-center max-w-sm mx-auto py-12">
                <img
                  src="/src/assets/images/empty_chat_emblem_1797090407300.jpg"
                  alt="Start a conversation"
                  referrerPolicy="no-referrer"
                  className="w-24 h-24 rounded-xl object-cover border border-slate-200 dark:border-slate-800 mb-4"
                />
                <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                  {searchResults !== null ? 'No matching messages' : `Say hello in ${title}`}
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1.5 leading-relaxed">
                  {searchResults !== null
                    ? 'Try a different keyword to search this conversation.'
                    : 'Messages sent here are delivered in real time and stored persistently.'}
                </p>
              </div>
            ) : (
              displayedMessages.map((msg, idx) => {
                const prevMsg = idx > 0 ? displayedMessages[idx - 1] : null;
                const currentDay = new Date(msg.createdAt).toDateString();
                const prevDay = prevMsg ? new Date(prevMsg.createdAt).toDateString() : '';
                const showDateDivider = currentDay !== prevDay;
                const withinClusterWindow =
                  prevMsg &&
                  !showDateDivider &&
                  prevMsg.sender.id === msg.sender.id &&
                  Math.abs(
                    new Date(msg.createdAt).getTime() -
                      new Date(prevMsg.createdAt).getTime()
                  ) <
                    5 * 60 * 1000;
                const isGroupedWithPrev = Boolean(withinClusterWindow);
                const isOwn = user ? msg.sender.id === user.id : false;
                const isReadByOther = msg.readBy.some((id) => id !== user?.id);

                return (
                  <div
                    key={msg.id}
                    className={idx === 0 || showDateDivider ? '' : isGroupedWithPrev ? 'mt-1' : 'mt-3.5'}
                  >
                    {showDateDivider && (
                      <div className="flex items-center justify-center my-4">
                        <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 px-2.5 py-1 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-md">
                          {formatDateSeparator(msg.createdAt)}
                        </span>
                      </div>
                    )}

                    <div
                      className={`group flex items-end gap-2 ${
                        isOwn ? 'justify-end' : 'justify-start'
                      }`}
                    >
                      {!isOwn && (
                        isGroupedWithPrev ? (
                          <div className="w-7 shrink-0" aria-hidden="true" />
                        ) : (
                          <Avatar name={msg.sender.name} src={msg.sender.avatar} size="xs" />
                        )
                      )}

                      <div className={`max-w-[82%] sm:max-w-[68%] flex flex-col ${isOwn ? 'items-end' : 'items-start'}`}>
                        {!isOwn && !isGroupedWithPrev && conversation.conversationType !== 'private' && (
                          <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 ml-1 mb-0.5">
                            {msg.sender.name}
                          </span>
                        )}

                        <div className="flex items-center gap-1.5">
                          {isOwn && !msg.deletedAt && !msg.pending && (
                            <div className="opacity-100 md:opacity-0 md:group-hover:opacity-100 md:group-focus-within:opacity-100 transition-opacity flex items-center gap-0.5">
                              <button
                                type="button"
                                onClick={() => setReplyTarget(msg)}
                                aria-label="Reply"
                                className="p-1 rounded text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                              >
                                <Reply className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingMsg(msg);
                                  setEditValue(msg.content);
                                }}
                                aria-label="Edit message"
                                className="p-1 rounded text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                              >
                                <Edit3 className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDeleteMsg(msg.id)}
                                aria-label="Delete message"
                                className="p-1 rounded text-slate-400 hover:text-red-600"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          )}

                          <div
                            className={`rounded-xl px-3.5 py-2 text-sm leading-relaxed border ${
                              msg.deletedAt
                                ? 'bg-slate-100 dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-500 italic'
                                : isOwn
                                  ? 'bg-blue-600 border-blue-600 text-white shadow-xs'
                                  : 'bg-white dark:bg-[#131C31] border-slate-200 dark:border-slate-800 text-slate-900 dark:text-slate-100 shadow-xs'
                            }`}
                          >
                          {msg.replyTo && !msg.deletedAt && (
                            <div
                              className={`mb-2 px-2.5 py-1.5 rounded-lg text-xs border ${
                                isOwn
                                  ? 'bg-blue-700/70 border-blue-500/60 text-blue-50'
                                  : 'bg-slate-100 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                              }`}
                            >
                              <div className="font-semibold">{msg.replyTo.senderName}</div>
                              <div className="truncate max-w-xs">{msg.replyTo.content}</div>
                            </div>
                          )}

                          {editingMsg?.id === msg.id ? (
                            <form onSubmit={handleSaveEdit} className="space-y-2 min-w-[220px]">
                              <input
                                type="text"
                                autoFocus
                                value={editValue}
                                onChange={(e) => setEditValue(e.target.value)}
                                className="w-full px-2 py-1 rounded bg-white text-slate-900 text-sm focus:outline-none"
                              />
                              <div className="flex justify-end gap-1.5 text-xs">
                                <button
                                  type="button"
                                  onClick={() => setEditingMsg(null)}
                                  className="px-2 py-0.5 rounded bg-blue-700 text-white"
                                >
                                  Cancel
                                </button>
                                <button
                                  type="submit"
                                  className="px-2 py-0.5 rounded bg-white text-blue-700 font-medium"
                                >
                                  Save
                                </button>
                              </div>
                            </form>
                          ) : (
                            <>
                              {msg.attachments.length > 0 && (
                                <div className="space-y-2 mb-1.5">
                                  {msg.attachments.map((att) => {
                                    const safeHref = resolveMediaUrl(att.url);
                                    if (!safeHref) return null;
                                    return att.mimeType.startsWith('image/') && isSafeUrl(att.url) ? (
                                      <a
                                        key={att.url}
                                        href={safeHref}
                                        target="_blank"
                                        rel="noreferrer"
                                        className="block rounded-lg overflow-hidden border border-black/10"
                                      >
                                        <img
                                          src={safeHref}
                                          alt={att.name}
                                          referrerPolicy="no-referrer"
                                          className="max-h-60 w-auto object-cover"
                                        />
                                      </a>
                                    ) : (
                                      <a
                                        key={att.url}
                                        href={safeHref}
                                        download={att.name}
                                        className={`flex items-center gap-2.5 p-2 rounded-lg border text-xs ${
                                          isOwn
                                            ? 'bg-blue-700/60 border-blue-500/50 text-white'
                                            : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200'
                                        }`}
                                      >
                                        <FileText className="w-4 h-4 shrink-0" />
                                        <div className="min-w-0 flex-1">
                                          <div className="font-medium truncate">{att.name}</div>
                                          <div className="opacity-75 font-mono text-[10px]">
                                            {formatFileSize(att.size)}
                                          </div>
                                        </div>
                                        <Download className="w-3.5 h-3.5 shrink-0" />
                                      </a>
                                    );
                                  })}
                                </div>
                              )}

                              {msg.content && (
                                <p className="whitespace-pre-wrap break-words">{msg.content}</p>
                              )}
                            </>
                          )}

                          <div
                            className={`mt-1 flex items-center justify-end gap-1.5 text-[10px] font-mono tabular-nums ${
                              msg.deletedAt
                                ? 'text-slate-400'
                                : isOwn
                                  ? 'text-blue-100'
                                  : 'text-slate-400 dark:text-slate-500'
                            }`}
                          >
                            {msg.editedAt && !msg.deletedAt && <span>edited</span>}
                            <time dateTime={msg.createdAt}>
                              {formatMessageTime(msg.createdAt)}
                            </time>
                            {isOwn && !msg.deletedAt && (
                              <span title={isReadByOther ? 'Read' : 'Delivered'}>
                                {msg.pending ? (
                                  <Loader2 className="w-3 h-3 animate-spin" />
                                ) : isReadByOther || msg.status === 'read' ? (
                                  <CheckCheck className="w-3.5 h-3.5 text-white" />
                                ) : (
                                  <Check className="w-3.5 h-3.5 text-blue-200" />
                                )}
                              </span>
                            )}
                          </div>
                        </div>

                        {!isOwn && !msg.deletedAt && (
                          <button
                            type="button"
                            onClick={() => setReplyTarget(msg)}
                            aria-label="Reply to message"
                            className="opacity-100 md:opacity-0 md:group-hover:opacity-100 md:focus:opacity-100 transition-opacity p-1 rounded text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                          >
                            <Reply className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              );
            })
          )}
            <div ref={messagesEndRef} />
          </div>

          {showScrollBottom && (
            <button
              type="button"
              onClick={() => {
                setShowScrollBottom(false);
                messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
              }}
              aria-label="Jump to latest messages"
              className="absolute bottom-4 right-5 z-10 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-md text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              <ArrowDown className="w-3.5 h-3.5 text-blue-600" />
              <span>Latest</span>
            </button>
          )}
        </div>

        {/* Message Composer */}
        <footer className="border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] px-4 py-3 pb-16 md:pb-3 shrink-0">
          {composerError && (
            <div className="mb-2 text-xs text-red-600 dark:text-red-400">
              {composerError}
            </div>
          )}

          {replyTarget && (
            <div className="mb-2 flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-slate-100 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 text-xs">
              <div className="min-w-0">
                <span className="font-semibold text-blue-600 dark:text-blue-400">
                  Replying to {replyTarget.sender.name}:
                </span>{' '}
                <span className="text-slate-600 dark:text-slate-300 truncate">
                  {replyTarget.content || 'Attachment'}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setReplyTarget(null)}
                aria-label="Cancel reply"
                className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {pendingAttachments.length > 0 && (
            <div className="mb-2 flex flex-wrap gap-2">
              {pendingAttachments.map((att, idx) => (
                <div
                  key={`${att.url}-${idx}`}
                  className="inline-flex items-center gap-2 px-2.5 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs"
                >
                  <FileText className="w-3.5 h-3.5 text-blue-600" />
                  <span className="max-w-[160px] truncate">{att.name}</span>
                  <button
                    type="button"
                    onClick={() =>
                      setPendingAttachments((prev) => prev.filter((_, i) => i !== idx))
                    }
                    className="text-slate-400 hover:text-red-500"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}

          {isRoomNonMember ? (
            <div className="text-center py-2 text-xs text-slate-500 dark:text-slate-400">
              Join this chat room from the rooms directory to send messages.
            </div>
          ) : (
            <form onSubmit={handleSend} className="relative flex items-end gap-2">
              {showEmojiPicker && (
                <div
                  ref={emojiContainerRef}
                  className="absolute bottom-14 left-0 z-20 p-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-lg grid grid-cols-8 gap-1"
                >
                  {EMOJIS.map((em) => (
                    <button
                      key={em}
                      type="button"
                      onClick={() => {
                        setComposerText((prev) => prev + em);
                        composerRef.current?.focus();
                      }}
                      className="w-8 h-8 rounded hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center text-base"
                    >
                      {em}
                    </button>
                  ))}
                </div>
              )}

              <input
                ref={fileInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp,image/gif,application/pdf,text/plain,.doc,.docx"
                onChange={handleFileSelect}
                className="hidden"
              />

              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                disabled={uploading}
                aria-label="Attach file"
                className="p-2.5 rounded-lg text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors shrink-0"
              >
                {uploading ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Paperclip className="w-4 h-4" />
                )}
              </button>

              <button
                type="button"
                onClick={() => setShowEmojiPicker((prev) => !prev)}
                aria-label="Insert emoji"
                aria-expanded={showEmojiPicker}
                className={`p-2.5 rounded-lg transition-colors shrink-0 ${
                  showEmojiPicker
                    ? 'bg-blue-50 dark:bg-blue-950/50 text-blue-600 dark:text-blue-400'
                    : 'text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                <Smile className="w-4 h-4" />
              </button>

              <textarea
                ref={composerRef}
                rows={1}
                value={composerText}
                onChange={(e) => handleTypingChange(e.target.value)}
                onKeyDown={handleKeyDown}
                placeholder={`Message ${title}...`}
                className="flex-1 min-h-[42px] max-h-32 px-3.5 py-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600 resize-none overflow-y-auto"
              />

              <button
                type="submit"
                disabled={
                  sending || (!composerText.trim() && pendingAttachments.length === 0)
                }
                aria-label="Send message"
                className="p-2.5 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-40 text-white transition-colors shrink-0"
              >
                {sending ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Send className="w-4 h-4" />
                )}
              </button>
            </form>
          )}
        </footer>
      </div>

      {/* Right Information Panel (Responsive Slide-over on < xl, Docked on xl+) */}
      {showInfoPanel && (
        <>
          <div
            onClick={() => setShowInfoPanel(false)}
            className="xl:hidden fixed inset-0 z-30 bg-slate-950/50 backdrop-blur-[1px]"
            aria-hidden="true"
          />
          <aside
            aria-label="Conversation details"
            className="fixed inset-y-0 right-0 z-40 xl:static xl:z-auto flex w-80 max-w-[85vw] shrink-0 flex-col border-l border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] h-full overflow-y-auto shadow-2xl xl:shadow-none"
          >
            <div className="h-16 px-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between shrink-0">
              <h3 className="font-display text-sm font-semibold">Conversation Details</h3>
              <button
                type="button"
                onClick={() => setShowInfoPanel(false)}
                aria-label="Close details"
                className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

          <div className="p-5 space-y-6">
            <div className="flex flex-col items-center text-center">
              <Avatar
                name={title}
                src={peer?.avatar || conversation.group?.image || ''}
                size="xl"
                isOnline={peerOnline}
                showPresence={conversation.conversationType === 'private'}
              />
              <h4 className="font-display text-base font-semibold mt-3">{title}</h4>
              {peer && (
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  @{peer.username}
                </p>
              )}
              <p className="text-xs text-slate-600 dark:text-slate-300 mt-2">
                {peer?.bio ||
                  conversation.group?.description ||
                  conversation.room?.description ||
                  'Active conversation'}
              </p>
            </div>

            {/* Participants */}
            <div>
              <h5 className="text-xs font-semibold text-slate-500 dark:text-slate-400 mb-2.5">
                Participants ({conversation.participants.length})
              </h5>
              <div className="space-y-1.5">
                {conversation.participants.map((p) => {
                  const isAdmin = groupDetail?.admin?.id === p.id;
                  const canManage =
                    groupDetail &&
                    groupDetail.admin?.id === user?.id &&
                    p.id !== user?.id;
                  const online = onlineUserIds.has(p.id) || p.isOnline;

                  return (
                    <div
                      key={p.id}
                      className="flex items-center justify-between gap-2 p-2 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800/50"
                    >
                      <button
                        type="button"
                        onClick={() => {
                          if (p.id !== user?.id && onOpenPrivateChat) {
                            onOpenPrivateChat(p.id);
                          }
                        }}
                        className="flex items-center gap-2.5 min-w-0 text-left flex-1"
                      >
                        <Avatar
                          name={p.name}
                          src={p.avatar}
                          size="xs"
                          isOnline={online}
                          showPresence={true}
                        />
                        <div className="min-w-0">
                          <div className="text-xs font-medium truncate">
                            {p.name} {p.id === user?.id ? '(You)' : ''}
                          </div>
                          <div className="text-[11px] text-slate-500 truncate">
                            {isAdmin ? 'Group Admin' : `@${p.username}`}
                          </div>
                        </div>
                      </button>

                      {canManage && (
                        <button
                          type="button"
                          disabled={groupActionBusy}
                          onClick={() => handleRemoveMember(p.id)}
                          title="Remove from group"
                          className="p-1.5 rounded text-slate-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30"
                        >
                          <UserMinus className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Group Admin Controls */}
            {groupDetail && (
              <div className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-3">
                {groupDetail.admin?.id === user?.id && (
                  <div>
                    <label className="block text-xs font-semibold text-slate-500 dark:text-slate-400 mb-1.5">
                      Add member
                    </label>
                    <input
                      type="text"
                      value={addMemberSearch}
                      onChange={(e) => setAddMemberSearch(e.target.value)}
                      placeholder="Find user to add..."
                      className="w-full px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-xs mb-2"
                    />
                    <div className="max-h-32 overflow-y-auto space-y-1">
                      {directoryUsers
                        .filter(
                          (u) => !groupDetail.members.some((m) => m.id === u.id)
                        )
                        .slice(0, 6)
                        .map((u) => (
                          <button
                            key={u.id}
                            type="button"
                            disabled={groupActionBusy}
                            onClick={() => handleAddMember(u.id)}
                            className="w-full flex items-center justify-between px-2 py-1.5 rounded hover:bg-slate-100 dark:hover:bg-slate-800 text-xs"
                          >
                            <span className="truncate">{u.name}</span>
                            <UserPlus className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                          </button>
                        ))}
                    </div>
                  </div>
                )}

                <button
                  type="button"
                  disabled={groupActionBusy}
                  onClick={() => user && handleRemoveMember(user.id)}
                  className="w-full py-2 px-3 rounded-lg border border-red-200 dark:border-red-900/60 text-xs font-medium text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30"
                >
                  Leave group
                </button>
              </div>
            )}

            {/* Shared Media & Files */}
            <div className="pt-4 border-t border-slate-200 dark:border-slate-800">
              <h5 className="text-xs font-semibold text-slate-500 dark:text-slate-400 mb-2.5">
                Shared Media & Files ({sharedMedia.length})
              </h5>
              {sharedMedia.length === 0 ? (
                <p className="text-xs text-slate-400">No files shared in this conversation yet.</p>
              ) : (
                <div className="space-y-2">
                  {sharedMedia.slice(0, 8).map((item) => (
                    <a
                      key={item.id}
                      href={item.url}
                      target="_blank"
                      rel="noreferrer"
                      className="flex items-center gap-2.5 p-2 rounded-lg border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/50 text-xs"
                    >
                      <FileText className="w-4 h-4 text-blue-600 shrink-0" />
                      <span className="truncate flex-1">{item.name}</span>
                      <span className="font-mono text-[10px] text-slate-400">
                        {formatFileSize(item.size)}
                      </span>
                    </a>
                  ))}
                </div>
              )}
            </div>
          </div>
        </aside>
        </>
      )}
    </div>
  );
}
