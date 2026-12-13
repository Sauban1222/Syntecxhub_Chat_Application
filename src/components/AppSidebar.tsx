import {
  Bell,
  Hash,
  LogOut,
  MessageSquare,
  Radio,
  Settings,
  UserCheck,
  Users,
} from 'lucide-react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useChat } from '../context/ChatContext';
import { Avatar } from './Avatar';
import { BrandMark } from './BrandMark';

interface AppSidebarProps {
  activeFilter?: 'all' | 'private' | 'group' | 'room' | 'online';
  onSelectFilter?: (filter: 'all' | 'private' | 'group' | 'room' | 'online') => void;
}

export function AppSidebar({ activeFilter, onSelectFilter }: AppSidebarProps) {
  const { user, logout } = useAuth();
  const { unreadNotificationCount, conversations } = useChat();
  const location = useLocation();
  const navigate = useNavigate();

  const totalUnreadChats = conversations.reduce((acc, c) => acc + c.unreadCount, 0);

  async function handleLogout() {
    await logout();
    navigate('/login', { replace: true });
  }

  function handleChatNav(filter: 'all' | 'private' | 'online') {
    if (onSelectFilter && location.pathname.startsWith('/chat')) {
      onSelectFilter(filter);
    } else {
      navigate(filter === 'all' ? '/chat' : `/chat?tab=${filter}`);
    }
  }

  const isChatRoute = location.pathname === '/chat' || location.pathname.startsWith('/chat/');
  const isGroupsRoute = location.pathname.startsWith('/groups');
  const isRoomsRoute = location.pathname.startsWith('/rooms');
  const isNotifRoute = location.pathname === '/notifications';
  const isSettingsRoute = location.pathname === '/settings';
  const isProfileRoute = location.pathname === '/profile';

  const navBtnClass = (active: boolean) =>
    `w-full flex items-center justify-between gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors whitespace-nowrap ${
      active
        ? 'bg-blue-600 text-white'
        : 'text-slate-700 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800/80'
    }`;

  return (
    <>
      {/* Desktop Left Sidebar */}
      <aside className="hidden md:flex md:w-60 lg:w-64 shrink-0 flex-col justify-between bg-slate-100/80 dark:bg-[#0F172A] border-r border-slate-200 dark:border-slate-800 h-full">
        <div className="p-4 space-y-6 overflow-y-auto">
          <Link to="/chat" className="block px-1">
            <BrandMark size="md" />
          </Link>

          <nav aria-label="Workspace navigation" className="space-y-1">
            <button
              type="button"
              onClick={() => handleChatNav('all')}
              className={navBtnClass(isChatRoute && (!activeFilter || activeFilter === 'all'))}
            >
              <span className="flex items-center gap-2.5">
                <MessageSquare className="w-4 h-4 shrink-0" />
                <span>All Chats</span>
              </span>
              {totalUnreadChats > 0 && (
                <span className="font-mono text-xs tabular-nums px-1.5 py-0.5 rounded bg-blue-500/20 text-blue-700 dark:text-blue-200">
                  {totalUnreadChats}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => handleChatNav('private')}
              className={navBtnClass(isChatRoute && activeFilter === 'private')}
            >
              <span className="flex items-center gap-2.5">
                <UserCheck className="w-4 h-4 shrink-0" />
                <span>Direct Messages</span>
              </span>
            </button>

            <Link to="/groups" className={navBtnClass(isGroupsRoute)}>
              <span className="flex items-center gap-2.5">
                <Users className="w-4 h-4 shrink-0" />
                <span>Group Chats</span>
              </span>
            </Link>

            <Link to="/rooms" className={navBtnClass(isRoomsRoute)}>
              <span className="flex items-center gap-2.5">
                <Hash className="w-4 h-4 shrink-0" />
                <span>Chat Rooms</span>
              </span>
            </Link>

            <button
              type="button"
              onClick={() => handleChatNav('online')}
              className={navBtnClass(isChatRoute && activeFilter === 'online')}
            >
              <span className="flex items-center gap-2.5">
                <Radio className="w-4 h-4 shrink-0" />
                <span>Online Users</span>
              </span>
            </button>
          </nav>

          <div className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-1">
            <Link to="/notifications" className={navBtnClass(isNotifRoute)}>
              <span className="flex items-center gap-2.5">
                <Bell className="w-4 h-4 shrink-0" />
                <span>Notifications</span>
              </span>
              {unreadNotificationCount > 0 && (
                <span className="font-mono text-xs tabular-nums px-1.5 py-0.5 rounded bg-blue-600 text-white">
                  {unreadNotificationCount}
                </span>
              )}
            </Link>

            <Link to="/settings" className={navBtnClass(isSettingsRoute)}>
              <span className="flex items-center gap-2.5">
                <Settings className="w-4 h-4 shrink-0" />
                <span>Settings</span>
              </span>
            </Link>
          </div>
        </div>

        {/* Bottom Current User Profile & Logout */}
        <div className="p-3 border-t border-slate-200 dark:border-slate-800 space-y-2">
          {user && (
            <Link
              to="/profile"
              className={`flex items-center gap-3 p-2 rounded-lg transition-colors ${
                isProfileRoute
                  ? 'bg-blue-50 dark:bg-slate-800'
                  : 'hover:bg-slate-200/70 dark:hover:bg-slate-800/70'
              }`}
            >
              <Avatar
                name={user.name}
                src={user.avatar}
                size="sm"
                isOnline={true}
                showPresence={true}
              />
              <div className="min-w-0 flex-1">
                <div className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                  {user.name}
                </div>
                <div className="text-xs text-slate-500 dark:text-slate-400 truncate">
                  @{user.username}
                </div>
              </div>
            </Link>
          )}

          <button
            type="button"
            onClick={handleLogout}
            className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm font-medium text-slate-600 dark:text-slate-400 hover:text-red-600 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 transition-colors"
          >
            <LogOut className="w-4 h-4 shrink-0" />
            <span>Log out</span>
          </button>
        </div>
      </aside>

      {/* Mobile Bottom Navigation Bar (Compact <= 56px) */}
      <nav
        aria-label="Mobile navigation"
        className="md:hidden fixed bottom-0 inset-x-0 z-30 h-14 bg-white dark:bg-[#0F172A] border-t border-slate-200 dark:border-slate-800 flex items-center justify-around px-2"
      >
        <Link
          to="/chat"
          className={`flex flex-col items-center justify-center gap-0.5 px-3 py-1 text-[11px] font-medium ${
            isChatRoute
              ? 'text-blue-600 dark:text-blue-400'
              : 'text-slate-500 dark:text-slate-400'
          }`}
        >
          <MessageSquare className="w-5 h-5" />
          <span>Chats</span>
        </Link>
        <Link
          to="/groups"
          className={`flex flex-col items-center justify-center gap-0.5 px-3 py-1 text-[11px] font-medium ${
            isGroupsRoute
              ? 'text-blue-600 dark:text-blue-400'
              : 'text-slate-500 dark:text-slate-400'
          }`}
        >
          <Users className="w-5 h-5" />
          <span>Groups</span>
        </Link>
        <Link
          to="/rooms"
          className={`flex flex-col items-center justify-center gap-0.5 px-3 py-1 text-[11px] font-medium ${
            isRoomsRoute
              ? 'text-blue-600 dark:text-blue-400'
              : 'text-slate-500 dark:text-slate-400'
          }`}
        >
          <Hash className="w-5 h-5" />
          <span>Rooms</span>
        </Link>
        <Link
          to="/notifications"
          className={`relative flex flex-col items-center justify-center gap-0.5 px-3 py-1 text-[11px] font-medium ${
            isNotifRoute
              ? 'text-blue-600 dark:text-blue-400'
              : 'text-slate-500 dark:text-slate-400'
          }`}
        >
          <Bell className="w-5 h-5" />
          <span>Alerts</span>
          {unreadNotificationCount > 0 && (
            <span className="absolute top-0.5 right-2 w-4 h-4 rounded-full bg-blue-600 text-white text-[10px] font-mono flex items-center justify-center">
              {unreadNotificationCount > 9 ? '9+' : unreadNotificationCount}
            </span>
          )}
        </Link>
        <Link
          to="/settings"
          className={`flex flex-col items-center justify-center gap-0.5 px-3 py-1 text-[11px] font-medium ${
            isSettingsRoute || isProfileRoute
              ? 'text-blue-600 dark:text-blue-400'
              : 'text-slate-500 dark:text-slate-400'
          }`}
        >
          <Settings className="w-5 h-5" />
          <span>Settings</span>
        </Link>
      </nav>
    </>
  );
}
