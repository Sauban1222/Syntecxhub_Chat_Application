import type { ReactNode } from 'react';
import { AppSidebar } from '../components/AppSidebar';

interface WorkspaceLayoutProps {
  activeFilter?: 'all' | 'private' | 'group' | 'room' | 'online';
  onSelectFilter?: (filter: 'all' | 'private' | 'group' | 'room' | 'online') => void;
  children: ReactNode;
}

export function WorkspaceLayout({
  activeFilter,
  onSelectFilter,
  children,
}: WorkspaceLayoutProps) {
  return (
    <div className="h-[100dvh] w-full overflow-hidden flex bg-white dark:bg-[#0B1120] text-slate-900 dark:text-slate-100">
      <AppSidebar activeFilter={activeFilter} onSelectFilter={onSelectFilter} />
      <main className="flex-1 min-w-0 h-full overflow-hidden flex flex-col">
        {children}
      </main>
    </div>
  );
}
