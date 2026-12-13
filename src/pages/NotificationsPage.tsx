import { Bell, Check, CheckCheck, MessageSquare } from 'lucide-react';
import { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { Avatar } from '../components/Avatar';
import { BrandMark } from '../components/BrandMark';
import { useChat } from '../context/ChatContext';
import { WorkspaceLayout } from '../layouts/WorkspaceLayout';
import { formatConversationTime } from '../utils/formatters';

export default function NotificationsPage() {
  const navigate = useNavigate();
  const {
    notifications,
    unreadNotificationCount,
    refreshNotifications,
    markNotificationRead,
    markAllNotificationsRead,
  } = useChat();

  useEffect(() => {
    refreshNotifications();
  }, [refreshNotifications]);

  async function handleOpen(notifId: string, conversationId: string | null, isRead: boolean) {
    if (!isRead) {
      await markNotificationRead(notifId);
    }
    if (conversationId) {
      navigate(`/chat/${conversationId}`);
    }
  }

  return (
    <WorkspaceLayout>
      <div className="md:hidden h-14 px-4 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] flex items-center justify-between shrink-0">
        <BrandMark size="sm" />
      </div>
      <div className="flex-1 overflow-y-auto p-6 sm:p-10 pb-20 md:pb-10 bg-slate-50/60 dark:bg-[#0B1120]">
        <div className="max-w-3xl mx-auto space-y-6">
          <header className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <h1 className="font-display text-2xl font-bold tracking-tight">
                Notifications
              </h1>
              <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
                {unreadNotificationCount > 0
                  ? `${unreadNotificationCount} unread notification${unreadNotificationCount > 1 ? 's' : ''}`
                  : 'You are all caught up.'}
              </p>
            </div>

            {unreadNotificationCount > 0 && (
              <button
                type="button"
                onClick={markAllNotificationsRead}
                className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-medium"
              >
                <CheckCheck className="w-4 h-4 text-blue-600" />
                <span>Mark all as read</span>
              </button>
            )}
          </header>

          {notifications.length === 0 ? (
            <div className="p-12 rounded-xl bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 text-center space-y-3">
              <Bell className="w-10 h-10 text-slate-300 dark:text-slate-700 mx-auto" />
              <h2 className="font-display text-base font-semibold">No notifications yet</h2>
              <p className="text-xs text-slate-500 max-w-sm mx-auto">
                Real-time alerts for new messages, group invitations, and room updates will appear here.
              </p>
            </div>
          ) : (
            <div className="rounded-xl bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 divide-y divide-slate-100 dark:divide-slate-800 overflow-hidden">
              {notifications.map((n) => (
                <div
                  key={n.id}
                  className={`p-4 flex items-start justify-between gap-4 transition-colors ${
                    n.isRead
                      ? 'bg-transparent'
                      : 'bg-blue-50/50 dark:bg-blue-950/20'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() =>
                      handleOpen(n.id, n.relatedConversationId, n.isRead)
                    }
                    className="flex items-start gap-3.5 min-w-0 flex-1 text-left"
                  >
                    <Avatar
                      name={n.sender?.name || 'Syntecx Chat'}
                      src={n.sender?.avatar}
                      size="sm"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="text-sm text-slate-900 dark:text-slate-100">
                        {n.message}
                      </p>
                      <div className="flex items-center gap-2 mt-1 text-xs text-slate-500 dark:text-slate-400">
                        <span className="capitalize">
                          {n.type.replace('_', ' ')}
                        </span>
                        <span aria-hidden="true">·</span>
                        <time className="font-mono tabular-nums">
                          {formatConversationTime(n.createdAt)}
                        </time>
                      </div>
                    </div>
                  </button>

                  <div className="flex items-center gap-1.5 shrink-0">
                    {n.relatedConversationId && (
                      <button
                        type="button"
                        onClick={() =>
                          handleOpen(n.id, n.relatedConversationId, n.isRead)
                        }
                        title="Open conversation"
                        className="p-2 rounded-lg text-slate-500 hover:text-blue-600 hover:bg-slate-100 dark:hover:bg-slate-800"
                      >
                        <MessageSquare className="w-4 h-4" />
                      </button>
                    )}
                    {!n.isRead && (
                      <button
                        type="button"
                        onClick={() => markNotificationRead(n.id)}
                        title="Mark as read"
                        className="p-2 rounded-lg text-blue-600 hover:bg-blue-100/70 dark:hover:bg-blue-950/50"
                      >
                        <Check className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </WorkspaceLayout>
  );
}
