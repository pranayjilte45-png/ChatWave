import { useEffect, useState } from 'react';
import { Check, Loader2, Search, UserPlus, X } from 'lucide-react';
import apiClient, { getErrorMessage } from '../api/client';
import { useAuth } from '../context/AuthContext';
import Avatar from './Avatar';

export default function GroupInfoDrawer({
  open,
  onClose,
  conversation,
  onlineUserIds,
  onAddMembers,
}) {
  const { user } = useAuth();
  const [showAddPanel, setShowAddPanel] = useState(false);
  const [allUsers, setAllUsers] = useState([]);
  const [query, setQuery] = useState('');
  const [selectedIds, setSelectedIds] = useState([]);
  const [loadingUsers, setLoadingUsers] = useState(false);
  const [adding, setAdding] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) {
      setShowAddPanel(false);
      setSelectedIds([]);
      setQuery('');
      setError('');
    }
  }, [open]);

  useEffect(() => {
    if (!open || !showAddPanel) return;

    let active = true;
    const timer = setTimeout(async () => {
      setLoadingUsers(true);
      setError('');
      try {
        const res = await apiClient.get('/users', {
          params: query.trim()
            ? { scope: 'contacts', search: query.trim() }
            : { scope: 'contacts' },
        });
        if (active) {
          setAllUsers(res.data.users || []);
        }
      } catch (err) {
        if (active) {
          setError(getErrorMessage(err, 'Failed to load users.'));
        }
      } finally {
        if (active) setLoadingUsers(false);
      }
    }, 200);

    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [open, showAddPanel, query]);

  if (!open || !conversation?.is_group) return null;

  const members = conversation.members || [];
  const existingMemberIds = new Set(members.map((m) => Number(m.id)));
  const addableUsers = allUsers.filter((u) => !existingMemberIds.has(Number(u.id)));

  const toggleSelect = (uid) => {
    setSelectedIds((prev) =>
      prev.includes(uid) ? prev.filter((id) => id !== uid) : [...prev, uid]
    );
  };

  const handleConfirmAdd = async () => {
    if (selectedIds.length === 0 || adding) return;
    setAdding(true);
    setError('');
    try {
      await onAddMembers(conversation.id, selectedIds);
      setSelectedIds([]);
      setShowAddPanel(false);
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to add members.'));
    } finally {
      setAdding(false);
    }
  };

  return (
    <div className="fixed inset-0 z-40 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="card-3d w-full max-w-md max-h-[85vh] bg-[#fdf8f2] dark:bg-[#080a22] rounded-3xl border border-[#F48C06]/30 dark:border-[#6A040F] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-5 py-4 bg-gradient-to-r from-[#03071E] via-[#6A040F] to-[#E85D04] text-white flex items-center justify-between shrink-0">
          <h3 className="text-base font-bold">Group Info</h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close group info"
            className="p-1.5 rounded-full hover:bg-white/15 transition cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {/* Group Header Summary */}
          <div className="flex flex-col items-center text-center">
            <Avatar name={conversation.group_name} isGroup size="xl" />
            <h4 className="text-xl font-extrabold text-[#03071E] dark:text-[#fff8ef] mt-3">
              {conversation.group_name}
            </h4>
            <p className="text-xs font-bold text-[#DC2F02] dark:text-[#FFBA08] mt-0.5">
              Group • {members.length} members
            </p>
            {conversation.group_description && (
              <p className="text-xs text-[#6b4d46] dark:text-[#cbb5ad] mt-2 max-w-xs">
                {conversation.group_description}
              </p>
            )}
          </div>

          {error && (
            <div className="p-2.5 rounded-xl bg-red-50 dark:bg-[#370617] border border-[#D00000]/40 text-xs text-[#9D0208] dark:text-[#FFBA08]">
              {error}
            </div>
          )}

          {/* Add Members Toggle */}
          <div>
            <div className="flex items-center justify-between mb-2.5">
              <span className="text-xs font-bold uppercase tracking-wider text-[#6A040F] dark:text-[#FAA307]">
                {showAddPanel ? 'Select Users to Add' : `Members (${members.length})`}
              </span>
              <button
                type="button"
                onClick={() => {
                  setShowAddPanel((prev) => !prev);
                  setSelectedIds([]);
                  setError('');
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#fff1d2] dark:bg-[#370617] text-[#DC2F02] dark:text-[#FFBA08] text-xs font-bold border border-[#E85D04]/35 hover:brightness-95 transition cursor-pointer"
              >
                {showAddPanel ? (
                  <>
                    <X className="w-3.5 h-3.5" />
                    Cancel
                  </>
                ) : (
                  <>
                    <UserPlus className="w-3.5 h-3.5" />
                    Add Members
                  </>
                )}
              </button>
            </div>

            {showAddPanel ? (
              <div className="space-y-3">
                <div className="input-3d relative flex items-center bg-white dark:bg-[#03071E] rounded-xl px-3 py-1.5 border border-[#e7d4c0] dark:border-[#370617]">
                  <Search className="w-4 h-4 text-[#9D0208] dark:text-[#F48C06] shrink-0" />
                  <input
                    type="text"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="Search contacts or enter exact email..."
                    className="w-full bg-transparent pl-2.5 py-1 text-sm text-[#03071E] dark:text-[#fff8ef] outline-none"
                  />
                </div>

                {loadingUsers ? (
                  <div className="py-6 flex justify-center">
                    <Loader2 className="w-5 h-5 animate-spin text-[#E85D04]" />
                  </div>
                ) : addableUsers.length === 0 ? (
                  <p className="text-xs text-center py-4 text-[#7a5850] dark:text-[#cbb5ad]">
                    {query.trim()
                      ? `No addable contact or exact email found for "${query.trim()}".`
                      : 'No other contacts to add. Type an exact email above to add someone new.'}
                  </p>
                ) : (
                  <ul className="max-h-48 overflow-y-auto divide-y divide-[#f2e4d5] dark:divide-[#241630] rounded-2xl border border-[#eddcc9] dark:border-[#370617] bg-white/85 dark:bg-[#0d0f29]">
                    {addableUsers.map((u) => {
                      const isSel = selectedIds.includes(u.id);
                      return (
                        <li key={u.id}>
                          <button
                            type="button"
                            onClick={() => toggleSelect(u.id)}
                            className="w-full px-3 py-2 flex items-center gap-3 text-left hover:bg-[#fff3dc] dark:hover:bg-[#370617]/70 cursor-pointer"
                          >
                            <Avatar
                              name={u.name}
                              seed={u.email}
                              src={u.avatar_url}
                              size="sm"
                              online={onlineUserIds.has(u.id)}
                            />
                            <div className="flex-1 min-w-0">
                              <p className="text-sm font-bold text-[#03071E] dark:text-[#fff8ef] truncate">
                                {u.name}
                              </p>
                              <p className="text-[11px] text-[#7a5850] dark:text-[#cbb5ad] truncate">
                                {u.email}
                              </p>
                            </div>
                            <span
                              className={`w-5 h-5 rounded-full flex items-center justify-center border ${
                                isSel
                                  ? 'bg-[#E85D04] border-transparent text-white'
                                  : 'border-[#d6c2ae] dark:border-[#6A040F]'
                              }`}
                            >
                              {isSel && <Check className="w-3 h-3" />}
                            </span>
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                )}

                {selectedIds.length > 0 && (
                  <button
                    type="button"
                    disabled={adding}
                    onClick={handleConfirmAdd}
                    className="btn-3d w-full py-2.5 rounded-xl text-white text-xs font-extrabold flex items-center justify-center gap-2 cursor-pointer"
                  >
                    {adding && <Loader2 className="w-4 h-4 animate-spin" />}
                    Add {selectedIds.length} Member{selectedIds.length === 1 ? '' : 's'}
                  </button>
                )}
              </div>
            ) : (
              <ul className="divide-y divide-[#f2e4d5] dark:divide-[#241630] rounded-2xl border border-[#eddcc9] dark:border-[#370617] bg-white/85 dark:bg-[#0d0f29] overflow-hidden">
                {members.map((m) => {
                  const isSelf = Number(m.id) === Number(user?.id);
                  const isOnline = isSelf || onlineUserIds.has(m.id);
                  return (
                    <li key={m.id} className="px-3.5 py-2.5 flex items-center gap-3">
                      <Avatar
                        name={m.name}
                        seed={m.email}
                        src={m.avatar_url}
                        size="sm"
                        online={isOnline}
                      />
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2">
                          <p className="text-sm font-bold text-[#03071E] dark:text-[#fff8ef] truncate">
                            {m.name}
                          </p>
                          {isSelf && (
                            <span className="px-2 py-0.5 rounded-full bg-[#fff1d2] dark:bg-[#370617] text-[10px] font-bold text-[#DC2F02] dark:text-[#FFBA08]">
                              You
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-[#7a5850] dark:text-[#cbb5ad] truncate">
                          {m.about || m.email}
                        </p>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
