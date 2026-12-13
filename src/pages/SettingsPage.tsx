import {
  AlertCircle,
  CheckCircle2,
  Loader2,
  Lock,
  Moon,
  Shield,
  Sun,
} from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { BrandMark } from '../components/BrandMark';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { WorkspaceLayout } from '../layouts/WorkspaceLayout';
import { extractApiError, usersApi } from '../services/api';

export default function SettingsPage() {
  const { user, updateUserState } = useAuth();
  const { theme, setTheme } = useTheme();

  const [showOnlineStatus, setShowOnlineStatus] = useState(
    user?.privacy?.showOnlineStatus !== false
  );
  const [showLastSeen, setShowLastSeen] = useState(
    user?.privacy?.showLastSeen !== false
  );
  const [readReceipts, setReadReceipts] = useState(
    user?.privacy?.readReceipts !== false
  );
  const [savingPrivacy, setSavingPrivacy] = useState(false);
  const [privacyMsg, setPrivacyMsg] = useState('');
  const [privacyError, setPrivacyError] = useState('');

  useEffect(() => {
    if (!user) return;
    setShowOnlineStatus(user.privacy?.showOnlineStatus !== false);
    setShowLastSeen(user.privacy?.showLastSeen !== false);
    setReadReceipts(user.privacy?.readReceipts !== false);
  }, [user]);

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [pwSaving, setPwSaving] = useState(false);
  const [pwError, setPwError] = useState('');
  const [pwSuccess, setPwSuccess] = useState('');

  async function handleThemeChange(mode: 'light' | 'dark') {
    setTheme(mode);
    try {
      const updated = await usersApi.updateProfile({ themePreference: mode });
      updateUserState(updated);
    } catch {
      // local preference already applied
    }
  }

  async function handleSavePrivacy(
    patch: Partial<{ showOnlineStatus: boolean; showLastSeen: boolean; readReceipts: boolean }>
  ) {
    setSavingPrivacy(true);
    setPrivacyMsg('');
    setPrivacyError('');
    try {
      const updated = await usersApi.updateProfile({ privacy: patch });
      updateUserState(updated);
      setPrivacyMsg('Privacy preferences saved.');
    } catch (err) {
      setPrivacyError(extractApiError(err, 'Could not save privacy settings.'));
    } finally {
      setSavingPrivacy(false);
    }
  }

  async function handlePasswordSubmit(e: FormEvent) {
    e.preventDefault();
    setPwError('');
    setPwSuccess('');
    if (newPassword.length < 8) {
      setPwError('New password must be at least 8 characters.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setPwError('New passwords do not match.');
      return;
    }

    setPwSaving(true);
    try {
      const res = await usersApi.updatePassword({ currentPassword, newPassword });
      setPwSuccess(res.message);
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
    } catch (err) {
      setPwError(extractApiError(err, 'Unable to update password'));
    } finally {
      setPwSaving(false);
    }
  }

  return (
    <WorkspaceLayout>
      <div className="md:hidden h-14 px-4 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] flex items-center justify-between shrink-0">
        <BrandMark size="sm" />
      </div>
      <div className="flex-1 overflow-y-auto p-6 sm:p-10 pb-20 md:pb-10 bg-slate-50/60 dark:bg-[#0B1120]">
        <div className="max-w-3xl mx-auto space-y-8">
          <header>
            <h1 className="font-display text-2xl font-bold tracking-tight">Settings</h1>
            <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
              Customize your appearance, messaging privacy, and account security.
            </p>
          </header>

          {/* Theme Preference */}
          <section className="p-6 rounded-xl bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 space-y-4">
            <div>
              <h2 className="font-display text-base font-semibold">Appearance</h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Switch between clean light workspace surfaces and deep navy dark mode.
              </p>
            </div>

            <div className="grid sm:grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => handleThemeChange('light')}
                className={`flex items-center gap-3 p-4 rounded-xl border text-left transition-colors ${
                  theme === 'light'
                    ? 'border-blue-600 bg-blue-50/60 dark:bg-blue-950/30'
                    : 'border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/40'
                }`}
              >
                <div className="w-9 h-9 rounded-lg bg-white border border-slate-200 flex items-center justify-center text-slate-800">
                  <Sun className="w-5 h-5" />
                </div>
                <div>
                  <div className="text-sm font-semibold">Light Mode</div>
                  <div className="text-xs text-slate-500">Clean white & neutral gray</div>
                </div>
              </button>

              <button
                type="button"
                onClick={() => handleThemeChange('dark')}
                className={`flex items-center gap-3 p-4 rounded-xl border text-left transition-colors ${
                  theme === 'dark'
                    ? 'border-blue-600 bg-blue-50/60 dark:bg-blue-950/30'
                    : 'border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/40'
                }`}
              >
                <div className="w-9 h-9 rounded-lg bg-[#0B1120] border border-slate-700 flex items-center justify-center text-blue-400">
                  <Moon className="w-5 h-5" />
                </div>
                <div>
                  <div className="text-sm font-semibold">Dark Mode</div>
                  <div className="text-xs text-slate-500">Deep navy & subtle borders</div>
                </div>
              </button>
            </div>
          </section>

          {/* Privacy Controls */}
          <section className="p-6 rounded-xl bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Shield className="w-4 h-4 text-blue-600" />
                <h2 className="font-display text-base font-semibold">Messaging Privacy</h2>
              </div>
              {savingPrivacy && <Loader2 className="w-4 h-4 animate-spin text-slate-400" />}
            </div>

            {privacyError && (
              <div className="flex items-start gap-2 p-3 rounded-lg border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/40 text-xs text-red-700 dark:text-red-300">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{privacyError}</span>
              </div>
            )}

            {privacyMsg && (
              <p className="text-xs text-emerald-600 dark:text-emerald-400">{privacyMsg}</p>
            )}

            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              <div className="py-3.5 flex items-center justify-between gap-4">
                <div>
                  <div className="text-sm font-medium">Show online status</div>
                  <div className="text-xs text-slate-500 dark:text-slate-400">
                    Allow other users to see when you are actively connected
                  </div>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={showOnlineStatus}
                  aria-label="Show online status"
                  onClick={() => {
                    const val = !showOnlineStatus;
                    setShowOnlineStatus(val);
                    handleSavePrivacy({ showOnlineStatus: val });
                  }}
                  className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors duration-150 ${
                    showOnlineStatus ? 'bg-blue-600' : 'bg-slate-300 dark:bg-slate-700'
                  }`}
                >
                  <span
                    className={`inline-block h-4 w-4 transform rounded-full bg-white shadow-xs transition-transform duration-150 ${
                      showOnlineStatus ? 'translate-x-6' : 'translate-x-1'
                    }`}
                  />
                </button>
              </div>

              <div className="py-3.5 flex items-center justify-between gap-4">
                <div>
                  <div className="text-sm font-medium">Share last seen timestamp</div>
                  <div className="text-xs text-slate-500 dark:text-slate-400">
                    Display your last active time when you go offline
                  </div>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={showLastSeen}
                  aria-label="Share last seen timestamp"
                  onClick={() => {
                    const val = !showLastSeen;
                    setShowLastSeen(val);
                    handleSavePrivacy({ showLastSeen: val });
                  }}
                  className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors duration-150 ${
                    showLastSeen ? 'bg-blue-600' : 'bg-slate-300 dark:bg-slate-700'
                  }`}
                >
                  <span
                    className={`inline-block h-4 w-4 transform rounded-full bg-white shadow-xs transition-transform duration-150 ${
                      showLastSeen ? 'translate-x-6' : 'translate-x-1'
                    }`}
                  />
                </button>
              </div>

              <div className="py-3.5 flex items-center justify-between gap-4">
                <div>
                  <div className="text-sm font-medium">Send read receipts</div>
                  <div className="text-xs text-slate-500 dark:text-slate-400">
                    Let senders know when you have opened and read their messages
                  </div>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={readReceipts}
                  aria-label="Send read receipts"
                  onClick={() => {
                    const val = !readReceipts;
                    setReadReceipts(val);
                    handleSavePrivacy({ readReceipts: val });
                  }}
                  className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors duration-150 ${
                    readReceipts ? 'bg-blue-600' : 'bg-slate-300 dark:bg-slate-700'
                  }`}
                >
                  <span
                    className={`inline-block h-4 w-4 transform rounded-full bg-white shadow-xs transition-transform duration-150 ${
                      readReceipts ? 'translate-x-6' : 'translate-x-1'
                    }`}
                  />
                </button>
              </div>
            </div>
          </section>

          {/* Change Password */}
          <form
            onSubmit={handlePasswordSubmit}
            className="p-6 rounded-xl bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 space-y-4"
          >
            <div className="flex items-center gap-2">
              <Lock className="w-4 h-4 text-blue-600" />
              <h2 className="font-display text-base font-semibold">Change Password</h2>
            </div>

            {pwError && (
              <div className="flex items-start gap-2 p-3 rounded-lg border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/40 text-xs text-red-700 dark:text-red-300">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{pwError}</span>
              </div>
            )}

            {pwSuccess && (
              <div className="flex items-start gap-2 p-3 rounded-lg border border-emerald-200 dark:border-emerald-900 bg-emerald-50 dark:bg-emerald-950/40 text-xs text-emerald-700 dark:text-emerald-300">
                <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{pwSuccess}</span>
              </div>
            )}

            <div className="grid sm:grid-cols-3 gap-3.5">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Current password
                </label>
                <input
                  type="password"
                  required
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  New password
                </label>
                <input
                  type="password"
                  required
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Confirm new password
                </label>
                <input
                  type="password"
                  required
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
                />
              </div>
            </div>

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={pwSaving}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white text-sm font-medium"
              >
                {pwSaving && <Loader2 className="w-4 h-4 animate-spin" />}
                <span>Update password</span>
              </button>
            </div>
          </form>
        </div>
      </div>
    </WorkspaceLayout>
  );
}
