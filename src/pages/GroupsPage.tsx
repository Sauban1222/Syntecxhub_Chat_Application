import {
  AlertCircle,
  Loader2,
  Plus,
  Search,
  Settings2,
  ShieldCheck,
  UserMinus,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { Avatar } from '../components/Avatar';
import { BrandMark } from '../components/BrandMark';
import { ChatThread } from '../components/ChatThread';
import { CreateGroupModal } from '../components/CreateGroupModal';
import { useAuth } from '../context/AuthContext';
import { useChat } from '../context/ChatContext';
import { WorkspaceLayout } from '../layouts/WorkspaceLayout';
import {
  conversationsApi,
  extractApiError,
  groupsApi,
  usersApi,
} from '../services/api';
import type { Conversation, GroupDetail, PublicUser } from '../types/chat';

export default function GroupsPage() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const { refreshConversations, setActiveConversationId, openPrivateConversation } = useChat();

  const [groups, setGroups] = useState<GroupDetail[]>([]);
  const [groupSearch, setGroupSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [selectedGroup, setSelectedGroup] = useState<GroupDetail | null>(null);
  const [selectedConversation, setSelectedConversation] = useState<Conversation | null>(
    null
  );
  const [groupError, setGroupError] = useState('');
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [showManageModal, setShowManageModal] = useState(false);

  // Admin manage modal state
  const [editName, setEditName] = useState('');
  const [editDesc, setEditDesc] = useState('');
  const [memberSearch, setMemberSearch] = useState('');
  const [directoryUsers, setDirectoryUsers] = useState<PublicUser[]>([]);
  const [manageError, setManageError] = useState('');
  const [manageBusy, setManageBusy] = useState(false);

  const filteredGroups = useMemo(() => {
    const q = groupSearch.trim().toLowerCase();
    if (!q) return groups;
    return groups.filter(
      (g) =>
        g.name.toLowerCase().includes(q) ||
        g.description.toLowerCase().includes(q)
    );
  }, [groups, groupSearch]);

  async function handleOpenParticipantChat(participantId: string) {
    try {
      const conv = await openPrivateConversation(participantId);
      navigate(`/chat/${conv.id}`);
    } catch (err) {
      setGroupError(extractApiError(err, 'Unable to open direct conversation.'));
    }
  }

  async function loadGroups() {
    setLoading(true);
    setGroupError('');
    try {
      const list = await groupsApi.list();
      setGroups(list);
      if (list.length > 0 && !selectedGroup) {
        await openGroup(list[0]);
      }
    } catch (err) {
      setGroupError(extractApiError(err, 'Unable to load groups.'));
    } finally {
      setLoading(false);
    }
  }

  async function openGroup(group: GroupDetail) {
    setGroupError('');
    try {
      const conv = await conversationsApi.getById(group.conversationId);
      setSelectedGroup(group);
      setActiveConversationId(group.conversationId);
      setSelectedConversation(conv);
    } catch (err) {
      setGroupError(extractApiError(err, 'Unable to open group conversation.'));
    }
  }

  useEffect(() => {
    loadGroups();
    return () => setActiveConversationId(null);
  }, []);

  useEffect(() => {
    if (!showManageModal) return;
    usersApi
      .list({ search: memberSearch, limit: 25 })
      .then(setDirectoryUsers)
      .catch(() => setDirectoryUsers([]));
  }, [showManageModal, memberSearch]);

  function openManageModal(group: GroupDetail) {
    setEditName(group.name);
    setEditDesc(group.description);
    setManageError('');
    setShowManageModal(true);
  }

  async function handleSaveGroupInfo(e: FormEvent) {
    e.preventDefault();
    if (!selectedGroup) return;
    setManageBusy(true);
    setManageError('');
    try {
      const updated = await groupsApi.update(selectedGroup.id, {
        name: editName.trim(),
        description: editDesc.trim(),
      });
      setSelectedGroup(updated);
      setGroups((prev) => prev.map((g) => (g.id === updated.id ? updated : g)));
      const conv = await conversationsApi.getById(updated.conversationId);
      setSelectedConversation(conv);
      await refreshConversations();
    } catch (err) {
      setManageError(extractApiError(err, 'Failed to update group details'));
    } finally {
      setManageBusy(false);
    }
  }

  async function handleAddMember(userId: string) {
    if (!selectedGroup) return;
    setManageBusy(true);
    setManageError('');
    try {
      const updated = await groupsApi.addMembers(selectedGroup.id, [userId]);
      setSelectedGroup(updated);
      setGroups((prev) => prev.map((g) => (g.id === updated.id ? updated : g)));
      const conv = await conversationsApi.getById(updated.conversationId);
      setSelectedConversation(conv);
    } catch (err) {
      setManageError(extractApiError(err, 'Unable to add member'));
    } finally {
      setManageBusy(false);
    }
  }

  async function handleRemoveOrLeave(targetId: string) {
    if (!selectedGroup) return;
    setManageBusy(true);
    setManageError('');
    try {
      const res = await groupsApi.removeMember(selectedGroup.id, targetId);
      if (res.left) {
        setShowManageModal(false);
        const remaining = groups.filter((g) => g.id !== selectedGroup.id);
        setGroups(remaining);
        setSelectedGroup(null);
        setSelectedConversation(null);
        await refreshConversations();
      } else if (res.group) {
        setSelectedGroup(res.group);
        setGroups((prev) => prev.map((g) => (g.id === res.group!.id ? res.group! : g)));
        const conv = await conversationsApi.getById(res.group.conversationId);
        setSelectedConversation(conv);
      }
    } catch (err) {
      setManageError(extractApiError(err, 'Unable to update membership'));
    } finally {
      setManageBusy(false);
    }
  }

  const isAdmin = Boolean(selectedGroup && user && selectedGroup.admin?.id === user.id);

  return (
    <WorkspaceLayout>
      <div className="flex h-full min-h-0 overflow-hidden">
        {/* Group List Column */}
        <section
          className={`${
            selectedConversation ? 'hidden lg:flex' : 'flex'
          } w-full lg:w-80 xl:w-96 shrink-0 flex-col border-r border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] h-full`}
        >
          <div className="md:hidden h-14 px-4 border-b border-slate-100 dark:border-slate-800/70 flex items-center justify-between shrink-0">
            <BrandMark size="sm" />
          </div>

          <div className="h-16 px-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2 shrink-0">
            <h1 className="font-display text-lg font-bold tracking-tight">Group Chats</h1>
            <button
              type="button"
              onClick={() => setShowCreateModal(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-medium whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>New Group</span>
            </button>
          </div>

          <div className="p-3 border-b border-slate-200 dark:border-slate-800 shrink-0">
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={groupSearch}
                onChange={(e) => setGroupSearch(e.target.value)}
                placeholder="Filter groups..."
                className="w-full pl-9 pr-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-sm focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>
          </div>

          <div className="flex-1 overflow-y-auto p-2 pb-16 md:pb-2 space-y-1">
            {groupError && (
              <div className="mx-1 mb-2 flex items-start justify-between gap-2 p-2.5 rounded-lg border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/40 text-xs text-red-700 dark:text-red-300">
                <div className="flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{groupError}</span>
                </div>
                <button
                  type="button"
                  onClick={() => setGroupError('')}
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
                <span>Loading groups...</span>
              </div>
            ) : filteredGroups.length === 0 ? (
              <div className="py-12 px-5 text-center space-y-3">
                <Users className="w-9 h-9 text-slate-400 mx-auto" />
                <p className="text-sm font-medium">
                  {groups.length === 0 ? 'No group conversations yet' : 'No matching groups'}
                </p>
                <p className="text-xs text-slate-500">
                  {groups.length === 0
                    ? 'Create a group to collaborate with multiple team members in one shared thread.'
                    : 'Try a different search term or create a new group.'}
                </p>
                {groups.length === 0 && (
                  <button
                    type="button"
                    onClick={() => setShowCreateModal(true)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-medium"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Create your first group</span>
                  </button>
                )}
              </div>
            ) : (
              filteredGroups.map((grp) => {
                const active = selectedGroup?.id === grp.id;
                return (
                  <div
                    key={grp.id}
                    className={`flex items-center justify-between gap-2 p-2.5 rounded-lg transition-colors ${
                      active
                        ? 'bg-blue-50 dark:bg-blue-950/40'
                        : 'hover:bg-slate-100 dark:hover:bg-slate-800/60'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => openGroup(grp)}
                      className="flex items-center gap-3 min-w-0 flex-1 text-left"
                    >
                      <Avatar name={grp.name} src={grp.image} size="md" />
                      <div className="min-w-0">
                        <div className="text-sm font-semibold truncate">{grp.name}</div>
                        <div className="text-xs text-slate-500 dark:text-slate-400 truncate">
                          <span className="tabular-nums">{grp.members.length}</span> members
                          {grp.admin?.id === user?.id ? ' · Admin' : ''}
                        </div>
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        openGroup(grp);
                        openManageModal(grp);
                      }}
                      aria-label={`Manage ${grp.name}`}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-200/60 dark:hover:bg-slate-700/60"
                    >
                      <Settings2 className="w-4 h-4" />
                    </button>
                  </div>
                );
              })
            )}
          </div>
        </section>

        {/* Active Group Thread */}
        {selectedConversation ? (
          <div className="flex-1 flex flex-col min-w-0 h-full">
            {selectedGroup && (
              <div className="px-4 py-2 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 flex items-center justify-between gap-3 text-xs">
                <span className="text-slate-600 dark:text-slate-400 truncate">
                  {selectedGroup.description || 'Group workspace channel'}
                </span>
                <button
                  type="button"
                  onClick={() => openManageModal(selectedGroup)}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 font-medium hover:bg-slate-100 dark:hover:bg-slate-800 shrink-0 whitespace-nowrap"
                >
                  <Settings2 className="w-3.5 h-3.5" />
                  <span>Manage group</span>
                </button>
              </div>
            )}
            <div className="flex-1 min-h-0">
              <ChatThread
                conversation={selectedConversation}
                onBackMobile={() => setSelectedConversation(null)}
                onOpenPrivateChat={handleOpenParticipantChat}
              />
            </div>
          </div>
        ) : (
          <div className="hidden lg:flex flex-1 flex-col items-center justify-center p-8 text-center bg-slate-50/60 dark:bg-[#0B1120]">
            <Users className="w-12 h-12 text-slate-300 dark:text-slate-700 mb-3" />
            <h2 className="font-display text-lg font-semibold">Select or create a group</h2>
            <p className="text-sm text-slate-500 max-w-sm mt-1">
              Manage team channels with administrator controls, member invitations, and persistent message history.
            </p>
          </div>
        )}
      </div>

      <CreateGroupModal
        isOpen={showCreateModal}
        onClose={() => setShowCreateModal(false)}
        onCreated={async (grp) => {
          setGroups((prev) => [grp, ...prev]);
          await openGroup(grp);
          await refreshConversations();
        }}
      />

      {/* Manage Group Modal */}
      {showManageModal && selectedGroup && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-[2px]"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-lg rounded-xl bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 shadow-xl overflow-hidden">
            <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200 dark:border-slate-800">
              <h2 className="font-display text-lg font-semibold">
                {selectedGroup.name} · Details
              </h2>
              <button
                type="button"
                onClick={() => setShowManageModal(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-5 max-h-[80vh] overflow-y-auto">
              {manageError && (
                <div className="flex items-start gap-2 p-3 rounded-lg border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/40 text-xs text-red-700 dark:text-red-300">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{manageError}</span>
                </div>
              )}

              {isAdmin && (
                <form onSubmit={handleSaveGroupInfo} className="space-y-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                      Group name
                    </label>
                    <input
                      type="text"
                      required
                      value={editName}
                      onChange={(e) => setEditName(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                      Description
                    </label>
                    <input
                      type="text"
                      value={editDesc}
                      onChange={(e) => setEditDesc(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={manageBusy}
                    className="px-3.5 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-medium"
                  >
                    Save changes
                  </button>
                </form>
              )}

              <div>
                <h3 className="text-xs font-semibold text-slate-500 dark:text-slate-400 mb-2">
                  Members ({selectedGroup.members.length})
                </h3>
                <div className="divide-y divide-slate-100 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-lg">
                  {selectedGroup.members.map((m) => (
                    <div
                      key={m.id}
                      className="flex items-center justify-between px-3 py-2.5"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <Avatar name={m.name} src={m.avatar} size="xs" />
                        <div className="min-w-0">
                          <div className="text-sm font-medium truncate">
                            {m.name} {m.id === user?.id ? '(You)' : ''}
                          </div>
                          <div className="text-xs text-slate-500 flex items-center gap-1">
                            <span>@{m.username}</span>
                            {selectedGroup.admin?.id === m.id && (
                              <span className="inline-flex items-center gap-0.5 text-blue-600 dark:text-blue-400 font-medium">
                                · <ShieldCheck className="w-3 h-3" /> Admin
                              </span>
                            )}
                          </div>
                        </div>
                      </div>

                      {isAdmin && m.id !== user?.id && (
                        <button
                          type="button"
                          disabled={manageBusy}
                          onClick={() => handleRemoveOrLeave(m.id)}
                          className="p-1.5 rounded text-slate-400 hover:text-red-600"
                          title="Remove member"
                        >
                          <UserMinus className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              </div>

              {isAdmin && (
                <div>
                  <h3 className="text-xs font-semibold text-slate-500 dark:text-slate-400 mb-2">
                    Add members
                  </h3>
                  <input
                    type="text"
                    value={memberSearch}
                    onChange={(e) => setMemberSearch(e.target.value)}
                    placeholder="Search users to invite..."
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-xs mb-2"
                  />
                  <div className="max-h-36 overflow-y-auto space-y-1">
                    {directoryUsers
                      .filter((u) => !selectedGroup.members.some((m) => m.id === u.id))
                      .map((u) => (
                        <button
                          key={u.id}
                          type="button"
                          disabled={manageBusy}
                          onClick={() => handleAddMember(u.id)}
                          className="w-full flex items-center justify-between px-3 py-2 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-left text-xs"
                        >
                          <span>
                            {u.name} <span className="text-slate-400">@{u.username}</span>
                          </span>
                          <UserPlus className="w-4 h-4 text-blue-600" />
                        </button>
                      ))}
                  </div>
                </div>
              )}

              <div className="pt-3 border-t border-slate-200 dark:border-slate-800 flex justify-between items-center">
                <button
                  type="button"
                  disabled={manageBusy}
                  onClick={() => user && handleRemoveOrLeave(user.id)}
                  className="px-3.5 py-2 rounded-lg border border-red-200 dark:border-red-900/60 text-xs font-medium text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30"
                >
                  Leave group
                </button>
                <button
                  type="button"
                  onClick={() => setShowManageModal(false)}
                  className="px-4 py-2 rounded-lg bg-slate-100 dark:bg-slate-800 text-xs font-medium"
                >
                  Done
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </WorkspaceLayout>
  );
}
