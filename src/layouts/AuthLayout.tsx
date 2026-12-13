import { Moon, Sun } from 'lucide-react';
import type { ReactNode } from 'react';
import { BrandMark } from '../components/BrandMark';
import { useTheme } from '../context/ThemeContext';

interface AuthLayoutProps {
  title: string;
  subtitle: string;
  children: ReactNode;
}

export function AuthLayout({ title, subtitle, children }: AuthLayoutProps) {
  const { theme, toggleTheme } = useTheme();

  return (
    <div className="min-h-screen grid lg:grid-cols-12 bg-slate-50 dark:bg-[#0B1120] text-slate-900 dark:text-slate-100">
      {/* Left Brand & Architecture Showcase */}
      <aside className="hidden lg:flex lg:col-span-5 xl:col-span-6 relative flex-col justify-between bg-[#0F172A] text-white p-10 xl:p-14 overflow-hidden border-r border-slate-800">
        <div className="relative z-10">
          <BrandMark size="lg" inverted />
        </div>

        <div className="relative z-10 max-w-lg space-y-7 my-auto">
          <div className="rounded-xl overflow-hidden border border-slate-700/70 bg-slate-900/80 shadow-lg">
            <img
              src="/src/assets/images/auth_workspace_visual_1797090405944.jpg"
              alt="Syntecx Chat real-time messaging network"
              referrerPolicy="no-referrer"
              className="w-full h-56 object-cover"
            />
          </div>

          <div className="space-y-3">
            <h1 className="font-display text-3xl xl:text-4xl font-semibold tracking-tight text-white [text-wrap:balance] leading-[1.15]">
              Real-time team communication built for clarity and speed.
            </h1>
            <p className="text-slate-300 text-base leading-relaxed">
              Connect across direct conversations, organized team groups, and open topic rooms with persistent history, instant delivery receipts, and live presence.
            </p>
          </div>

          <div className="grid grid-cols-3 gap-6 pt-5 border-t border-slate-800">
            <div>
              <div className="text-sm font-semibold text-white">Direct & Group</div>
              <div className="text-xs text-slate-400 mt-1">Role-managed channels</div>
            </div>
            <div>
              <div className="text-sm font-semibold text-white">Live Presence</div>
              <div className="text-xs text-slate-400 mt-1">Typing & read receipts</div>
            </div>
            <div>
              <div className="text-sm font-semibold text-white">Persistent</div>
              <div className="text-xs text-slate-400 mt-1">MongoDB-backed history</div>
            </div>
          </div>
        </div>

        <div className="relative z-10 text-xs text-slate-400">
          Syntecx Chat · Enterprise Messaging Platform
        </div>
      </aside>

      {/* Right Auth Form Column */}
      <main className="lg:col-span-7 xl:col-span-6 flex flex-col justify-between p-6 sm:p-10">
        <div className="flex items-center justify-between">
          <div className="lg:hidden">
            <BrandMark size="md" />
          </div>
          <div className="hidden lg:block" />
          <button
            type="button"
            onClick={toggleTheme}
            aria-label="Toggle color theme"
            className="inline-flex items-center gap-2 px-3 py-2 rounded-lg text-xs font-medium border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
          >
            {theme === 'dark' ? (
              <>
                <Sun className="w-4 h-4" />
                <span>Light mode</span>
              </>
            ) : (
              <>
                <Moon className="w-4 h-4" />
                <span>Dark mode</span>
              </>
            )}
          </button>
        </div>

        <div className="w-full max-w-md mx-auto my-auto py-8">
          <div className="mb-7">
            <h2 className="font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-white [text-wrap:balance]">
              {title}
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-400 mt-1.5 leading-relaxed">
              {subtitle}
            </p>
          </div>
          <div className="p-6 sm:p-7 rounded-xl bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 shadow-xs">
            {children}
          </div>
        </div>

        <div className="text-center text-xs text-slate-500 dark:text-slate-500">
          Protected with JWT session authentication and encrypted credentials.
        </div>
      </main>
    </div>
  );
}
