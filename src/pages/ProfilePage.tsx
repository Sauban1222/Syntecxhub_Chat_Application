import {
  AlertCircle,
  Calendar,
  CheckCircle2,
  Loader2,
  Mail,
  Upload,
  User as UserIcon,
} from 'lucide-react';
import { useEffect, useState, type ChangeEvent, type FormEvent } from 'react';
import { Avatar } from '../components/Avatar';
import { BrandMark } from '../components/BrandMark';
import { useAuth } from '../context/AuthContext';
import { WorkspaceLayout } from '../layouts/WorkspaceLayout';
import { extractApiError, uploadsApi, usersApi } from '../services/api';

export default function ProfilePage() {
  const { user, updateUserState } = useAuth();
  const [name, setName] = useState(user?.name || '');
  const [bio, setBio] = useState(user?.bio || '');
  const [avatar, setAvatar] = useState(user?.avatar || '');
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  useEffect(() => {
    if (!user) return;
    setName(user.name);
    setBio(user.bio);
    setAvatar(user.avatar);
  }, [user]);

  if (!user) return null;

  async function handleAvatarUpload(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    setError('');
    try {
      const uploaded = await uploadsApi.uploadFile(file);
      setAvatar(uploaded.url);
    } catch (err) {
      setError(extractApiError(err, 'Failed to upload profile photo'));
    } finally {
      setUploading(false);
    }
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError('');
    setSuccess('');
    if (name.trim().length < 2) {
      setError('Full name must be at least 2 characters.');
      return;
    }
    setSaving(true);
    try {
      const updated = await usersApi.updateProfile({
        name: name.trim(),
        bio: bio.trim(),
        avatar: avatar.trim(),
      });
      updateUserState(updated);
      setSuccess('Your profile has been updated.');
    } catch (err) {
      setError(extractApiError(err, 'Unable to update profile'));
    } finally {
      setSaving(false);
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
            <h1 className="font-display text-2xl font-bold tracking-tight">User Profile</h1>
            <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
              Manage your public identity and how teammates see you in Syntecx Chat.
            </p>
          </header>

          {/* Identity Summary */}
          <section className="p-6 rounded-xl bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row items-start sm:items-center gap-5">
            <Avatar
              name={name || user.name}
              src={avatar}
              size="xl"
              isOnline={true}
              showPresence={true}
            />
            <div className="flex-1 min-w-0 space-y-1.5">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="font-display text-xl font-semibold">{user.name}</h2>
                <span className="text-xs font-medium text-emerald-600 dark:text-emerald-400">
                  · Online
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-4 text-xs text-slate-500 dark:text-slate-400">
                <span className="inline-flex items-center gap-1.5">
                  <UserIcon className="w-3.5 h-3.5" />@{user.username}
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <Mail className="w-3.5 h-3.5" />
                  {user.email}
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <Calendar className="w-3.5 h-3.5" />
                  Joined {new Date(user.createdAt).toLocaleDateString()}
                </span>
              </div>
            </div>
          </section>

          {/* Edit Form */}
          <form
            onSubmit={handleSubmit}
            className="p-6 rounded-xl bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 space-y-5"
          >
            <h3 className="font-display text-base font-semibold">Edit Profile Information</h3>

            {error && (
              <div className="flex items-start gap-2 p-3 rounded-lg border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/40 text-xs text-red-700 dark:text-red-300">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            )}

            {success && (
              <div className="flex items-start gap-2 p-3 rounded-lg border border-emerald-200 dark:border-emerald-900 bg-emerald-50 dark:bg-emerald-950/40 text-xs text-emerald-700 dark:text-emerald-300">
                <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{success}</span>
              </div>
            )}

            <div className="grid sm:grid-cols-2 gap-4">
              <div>
                <label
                  htmlFor="profile-name"
                  className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5"
                >
                  Full name
                </label>
                <input
                  id="profile-name"
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                  Profile photo
                </label>
                <div className="flex items-center gap-2">
                  <input
                    type="url"
                    value={avatar}
                    onChange={(e) => setAvatar(e.target.value)}
                    placeholder="Image URL or upload file"
                    className="flex-1 px-3 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
                  />
                  <label className="inline-flex items-center gap-1.5 px-3 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-medium cursor-pointer shrink-0">
                    {uploading ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <Upload className="w-4 h-4" />
                    )}
                    <span>Upload</span>
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp,image/gif"
                      onChange={handleAvatarUpload}
                      className="hidden"
                    />
                  </label>
                </div>
              </div>
            </div>

            <div>
              <label
                htmlFor="profile-bio"
                className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5"
              >
                About / Bio
              </label>
              <textarea
                id="profile-bio"
                rows={3}
                maxLength={240}
                value={bio}
                onChange={(e) => setBio(e.target.value)}
                placeholder="Share your role, working hours, or status..."
                className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm focus:outline-none focus:ring-2 focus:ring-blue-600 resize-none"
              />
              <div className="text-right text-[11px] font-mono text-slate-400 mt-1">
                {bio.length}/240
              </div>
            </div>

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white text-sm font-medium"
              >
                {saving && <Loader2 className="w-4 h-4 animate-spin" />}
                <span>Save profile</span>
              </button>
            </div>
          </form>
        </div>
      </div>
    </WorkspaceLayout>
  );
}
