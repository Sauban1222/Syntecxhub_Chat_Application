import {
  AlertCircle,
  Hash,
  Loader2,
  LogIn,
  LogOut,
  Plus,
  Search,
  Users,
  X,
} from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { BrandMark } from '../components/BrandMark';
import { ChatThread } from '../components/ChatThread';
import { useChat } from '../context/ChatContext';
import { useDebounce } from '../hooks/useDebounce';
import { WorkspaceLayout } from '../layouts/WorkspaceLayout';
import { conversationsApi, extractApiError, roomsApi } from '../services/api';
import type { ChatRoom, Conversation } from '../types/chat';

export default function RoomsPage() {
  const navigate = useNavigate();
  const { setActiveConversationId, refreshConversations, openPrivateConversation } = useChat();
  const [rooms, setRooms] = useState<ChatRoom[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebounce(search, 250);

  const [selectedRoom, setSelectedRoom] = useState<ChatRoom | null>(null);
  const [selectedConv, setSelectedConv] = useState<Conversation | null>(null);
  const [busyRoomId, setBusyRoomId] = useState<string | null>(null);
  const [roomError, setRoomError] = useState('');

  const [showCreateModal, setShowCreateModal] = useState(false);
  const [newName, setNewName] = useState('');
  const [newTopic, setNewTopic] = useState('Engineering');
  const [newDesc, setNewDesc] = useState('');
  const [createError, setCreateError] = useState('');
  const [creating, setCreating] = useState(false);

  async function fetchRooms(query = '') {
    setLoading(true);
    setRoomError('');
    try {
      const list = await roomsApi.list(query);
      setRooms(list);
      if (selectedRoom) {
        const updated = list.find((r) => r.id === selectedRoom.id);
        if (updated) setSelectedRoom(updated);
      }
    } catch (err) {
      setRoomError(extractApiError(err, 'Unable to load chat rooms.'));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    fetchRooms(debouncedSearch);
  }, [debouncedSearch]);

  useEffect(() => {
    return () => setActiveConversationId(null);
  }, [setActiveConversationId]);

  async function openJoinedRoom(room: ChatRoom) {
    setRoomError('');
    try {
      const conv = await conversationsApi.getById(room.conversationId);
      setSelectedRoom(room);
      setActiveConversationId(room.conversationId);
      setSelectedConv(conv);
    } catch (err) {
      setRoomError(extractApiError(err, 'Unable to open this room.'));
    }
  }

  async function handleJoin(room: ChatRoom) {
    setBusyRoomId(room.id);
    setRoomError('');
    try {
      const updated = await roomsApi.join(room.id);
      setRooms((prev) => prev.map((r) => (r.id === updated.id ? updated : r)));
      await refreshConversations();
      await openJoinedRoom(updated);
    } catch (err) {
      setRoomError(extractApiError(err, 'Unable to join room.'));
    } finally {
      setBusyRoomId(null);
    }
  }

  async function handleLeave(room: ChatRoom) {
    setBusyRoomId(room.id);
    setRoomError('');
    try {
      const updated = await roomsApi.leave(room.id);
      setRooms((prev) => prev.map((r) => (r.id === updated.id ? updated : r)));
      if (selectedRoom?.id === room.id) {
        setSelectedRoom(updated);
        setSelectedConv(null);
        setActiveConversationId(null);
      }
      await refreshConversations();
    } catch (err) {
      setRoomError(extractApiError(err, 'Unable to leave room.'));
    } finally {
      setBusyRoomId(null);
    }
  }

  async function handleCreateRoom(e: FormEvent) {
    e.preventDefault();
    setCreateError('');
    if (newName.trim().length < 2) {
      setCreateError('Room name must be at least 2 characters.');
      return;
    }
    setCreating(true);
    try {
      const created = await roomsApi.create({
        name: newName.trim(),
        topic: newTopic.trim() || 'General',
        description: newDesc.trim(),
      });
      setRooms((prev) => [...prev, created]);
      setShowCreateModal(false);
      setNewName('');
      setNewDesc('');
      await refreshConversations();
      await openJoinedRoom(created);
    } catch (err) {
      setCreateError(extractApiError(err, 'Unable to create chat room'));
    } finally {
      setCreating(false);
    }
  }

  async function handleOpenParticipantChat(participantId: string) {
    try {
      const conv = await openPrivateConversation(participantId);
      navigate(`/chat/${conv.id}`);
    } catch (err) {
      setRoomError(extractApiError(err, 'Unable to open direct conversation.'));
    }
  }

  return (
    <WorkspaceLayout>
      <div className="flex h-full min-h-0 overflow-hidden">
        {/* Rooms Directory */}
        <section
          className={`${
            selectedConv ? 'hidden lg:flex' : 'flex'
          } w-full lg:w-80 xl:w-96 shrink-0 flex-col border-r border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] h-full`}
        >
          <div className="md:hidden h-14 px-4 border-b border-slate-100 dark:border-slate-800/70 flex items-center justify-between shrink-0">
            <BrandMark size="sm" />
          </div>

          <div className="h-16 px-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2 shrink-0">
            <h1 className="font-display text-lg font-bold tracking-tight">Chat Rooms</h1>
            <button
              type="button"
              onClick={() => setShowCreateModal(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-medium whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Create Room</span>
            </button>
          </div>

          <div className="p-3 border-b border-slate-200 dark:border-slate-800 shrink-0">
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Filter rooms by name or topic..."
                className="w-full pl-9 pr-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-sm focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>
          </div>

          <div className="flex-1 overflow-y-auto p-3 pb-16 md:pb-3 space-y-2.5">
            {roomError && (
              <div className="flex items-start justify-between gap-2 p-3 rounded-lg border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/40 text-xs text-red-700 dark:text-red-300">
                <div className="flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{roomError}</span>
                </div>
                <button
                  type="button"
                  onClick={() => setRoomError('')}
                  aria-label="Dismiss error"
                  className="text-red-500 hover:text-red-700 dark:hover:text-red-200"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            )}
            {loading ? (
              <div className="py-12 flex items-center justify-center gap-2 text-xs text-slate-500">
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Loading chat rooms...</span>
              </div>
            ) : rooms.length === 0 ? (
              <div className="py-12 text-center text-sm text-slate-500">
                No chat rooms match your search.
              </div>
            ) : (
              rooms.map((room) => {
                const isSelected = selectedRoom?.id === room.id && Boolean(selectedConv);
                const busy = busyRoomId === room.id;

                return (
                  <div
                    key={room.id}
                    onClick={() => {
                      if (room.isMember) openJoinedRoom(room);
                    }}
                    className={`p-4 rounded-xl border transition-colors ${
                      room.isMember ? 'cursor-pointer' : ''
                    } ${
                      isSelected
                        ? 'border-blue-600 bg-blue-50/70 dark:bg-blue-950/30'
                        : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/50 hover:border-slate-300 dark:hover:border-slate-700'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <Hash className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
                          <h2 className="font-display text-sm font-semibold truncate">
                            {room.name}
                          </h2>
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 flex items-center gap-1.5">
                          <span>{room.topic}</span>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono tabular-nums">
                            {room.memberCount} joined
                          </span>
                        </div>
                      </div>
                    </div>

                    {room.description && (
                      <p className="text-xs text-slate-600 dark:text-slate-400 mt-2 line-clamp-2 leading-relaxed">
                        {room.description}
                      </p>
                    )}

                    <div className="mt-3 flex items-center gap-2">
                      {room.isMember ? (
                        <>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              openJoinedRoom(room);
                            }}
                            className="flex-1 py-1.5 px-3 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-medium whitespace-nowrap"
                          >
                            Open room
                          </button>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={(e) => {
                              e.stopPropagation();
                              handleLeave(room);
                            }}
                            className="inline-flex items-center gap-1 py-1.5 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap"
                          >
                            <LogOut className="w-3.5 h-3.5" />
                            <span>Leave</span>
                          </button>
                        </>
                      ) : (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => handleJoin(room)}
                          className="w-full inline-flex items-center justify-center gap-1.5 py-1.5 px-3 rounded-lg border border-blue-600 text-blue-600 dark:text-blue-400 hover:bg-blue-600 hover:text-white text-xs font-medium transition-colors whitespace-nowrap"
                        >
                          {busy ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <LogIn className="w-3.5 h-3.5" />
                          )}
                          <span>Join room</span>
                        </button>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </section>

        {/* Active Room Chat */}
        {selectedConv && selectedRoom?.isMember ? (
          <ChatThread
            conversation={selectedConv}
            onBackMobile={() => setSelectedConv(null)}
            onOpenPrivateChat={handleOpenParticipantChat}
          />
        ) : (
          <div className="hidden lg:flex flex-1 flex-col items-center justify-center p-8 text-center bg-slate-50/60 dark:bg-[#0B1120]">
            <Users className="w-12 h-12 text-slate-300 dark:text-slate-700 mb-3" />
            <h2 className="font-display text-lg font-semibold">
              Join a public chat room
            </h2>
            <p className="text-sm text-slate-500 max-w-md mt-1">
              Browse topic rooms on the left, click Join Room to participate in real-time discussions, or create a new room for your team.
            </p>
          </div>
        )}
      </div>

      {/* Create Room Modal */}
      {showCreateModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-[2px]"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md rounded-xl bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 shadow-xl overflow-hidden">
            <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200 dark:border-slate-800">
              <h2 className="font-display text-lg font-semibold">Create Chat Room</h2>
              <button
                type="button"
                onClick={() => setShowCreateModal(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleCreateRoom} className="p-5 space-y-4">
              {createError && (
                <div className="flex items-start gap-2 p-3 rounded-lg border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/40 text-xs text-red-700 dark:text-red-300">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{createError}</span>
                </div>
              )}

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Room name
                </label>
                <input
                  type="text"
                  required
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder="e.g. Backend Architecture"
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Topic
                </label>
                <input
                  type="text"
                  value={newTopic}
                  onChange={(e) => setNewTopic(e.target.value)}
                  placeholder="Engineering"
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Description
                </label>
                <textarea
                  rows={2}
                  value={newDesc}
                  onChange={(e) => setNewDesc(e.target.value)}
                  placeholder="Describe the purpose of this room..."
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm resize-none"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowCreateModal(false)}
                  className="px-4 py-2 rounded-lg text-sm font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={creating}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-sm font-medium"
                >
                  {creating && <Loader2 className="w-4 h-4 animate-spin" />}
                  <span>Create room</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </WorkspaceLayout>
  );
}
