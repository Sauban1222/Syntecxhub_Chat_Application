import { Loader2, MessageSquarePlus, Search, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useChat } from '../context/ChatContext';
import { useDebounce } from '../hooks/useDebounce';
import { usersApi } from '../services/api';
import type { PublicUser } from '../types/chat';
import { Avatar } from './Avatar';

interface NewChatModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSelectUser: (user: PublicUser) => Promise<void>;
}

export function NewChatModal({ isOpen, onClose, onSelectUser }: NewChatModalProps) {
  const { onlineUserIds } = useChat();
  const [search, setSearch] = useState('');
  const debounced = useDebounce(search, 250);
  const [users, setUsers] = useState<PublicUser[]>([]);
  const [loading, setLoading] = useState(false);
  const [startingUserId, setStartingUserId] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) {
      setSearch('');
      return;
    }
    let active = true;
    setLoading(true);
    usersApi
      .list({ search: debounced, limit: 40 })
      .then((list) => {
        if (active) setUsers(list);
      })
      .catch(() => {
        if (active) setUsers([]);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [isOpen, debounced]);

  if (!isOpen) return null;

  async function handleStart(user: PublicUser) {
    setStartingUserId(user.id);
    try {
      await onSelectUser(user);
      onClose();
    } finally {
      setStartingUserId(null);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="new-chat-title"
    >
      <div className="w-full max-w-md rounded-xl bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 shadow-xl overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200 dark:border-slate-800">
          <div>
            <h2 id="new-chat-title" className="font-display text-lg font-semibold">
              Start a Private Chat
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Select a workspace member to message directly
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close dialog"
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 space-y-3">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              autoFocus
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by name or @username..."
              className="w-full pl-9 pr-3 py-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-sm focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>

          <div className="max-h-72 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800">
            {loading ? (
              <div className="py-8 flex items-center justify-center gap-2 text-sm text-slate-500">
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Searching directory...</span>
              </div>
            ) : users.length === 0 ? (
              <div className="py-8 text-center text-sm text-slate-500">
                No matching registered users found.
              </div>
            ) : (
              users.map((u) => {
                const isOnline = onlineUserIds.has(u.id) || u.isOnline;
                return (
                  <button
                    key={u.id}
                    type="button"
                    disabled={startingUserId === u.id}
                    onClick={() => handleStart(u)}
                    className="w-full flex items-center justify-between px-3 py-2.5 hover:bg-slate-50 dark:hover:bg-slate-800/60 transition-colors text-left rounded-lg"
                  >
                    <div className="flex items-center gap-3 min-w-0 pr-3">
                      <Avatar
                        name={u.name}
                        src={u.avatar}
                        size="sm"
                        isOnline={isOnline}
                        showPresence={true}
                      />
                      <div className="min-w-0">
                        <div className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                          {u.name}
                        </div>
                        <div className="text-xs text-slate-500 dark:text-slate-400 truncate">
                          @{u.username} · {isOnline ? 'Online' : 'Offline'}
                        </div>
                        {u.bio && (
                          <div className="text-[11px] text-slate-400 dark:text-slate-500 truncate mt-0.5">
                            {u.bio}
                          </div>
                        )}
                      </div>
                    </div>
                    {startingUserId === u.id ? (
                      <Loader2 className="w-4 h-4 animate-spin text-blue-600 shrink-0" />
                    ) : (
                      <MessageSquarePlus className="w-4 h-4 text-slate-400 shrink-0" />
                    )}
                  </button>
                );
              })
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
