import { useEffect, useState } from 'react';
import { ArrowLeft, Check, Loader2, Search, Users, X } from 'lucide-react';
import apiClient, { getErrorMessage } from '../api/client';
import Avatar from './Avatar';

export default function NewGroupDrawer({ open, onClose, onCreateGroup, onlineUserIds }) {
  const [groupName, setGroupName] = useState('');
  const [description, setDescription] = useState('');
  const [query, setQuery] = useState('');
  const [users, setUsers] = useState([]);
  const [selectedUsers, setSelectedUsers] = useState([]);
  const [loading, setLoading] = useState(false);
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;

    let active = true;
    const timer = setTimeout(async () => {
      setLoading(true);
      setError('');
      try {
        const res = await apiClient.get('/users', {
          params: query.trim()
            ? { scope: 'contacts', search: query.trim() }
            : { scope: 'contacts' },
        });
        if (active) {
          setUsers(res.data.users || []);
        }
      } catch (err) {
        if (active) {
          setError(getErrorMessage(err, 'Failed to load contacts.'));
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    }, 200);

    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [open, query]);

  if (!open) return null;

  const selectedIds = new Set(selectedUsers.map((u) => u.id));

  const toggleUser = (targetUser) => {
    setSelectedUsers((prev) =>
      prev.some((u) => u.id === targetUser.id)
        ? prev.filter((u) => u.id !== targetUser.id)
        : [...prev, targetUser]
    );
  };

  const handleClose = () => {
    if (creating) return;
    setError('');
    onClose();
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const trimmedName = groupName.trim();
    if (trimmedName.length < 2) {
      setError('Group name must be at least 2 characters.');
      return;
    }
    if (selectedUsers.length === 0) {
      setError('Please select at least 1 member to create a group.');
      return;
    }

    setCreating(true);
    setError('');
    try {
      await onCreateGroup({
        name: trimmedName,
        description: description.trim() || undefined,
        memberIds: selectedUsers.map((u) => u.id),
      });
      setGroupName('');
      setDescription('');
      setQuery('');
      setSelectedUsers([]);
      onClose();
    } catch (err) {
      setError(getErrorMessage(err, 'Could not create group.'));
    } finally {
      setCreating(false);
    }
  };

  return (
    <div className="absolute inset-0 z-30 bg-[#fdf8f2] dark:bg-[#080a22] flex flex-col">
      {/* Header */}
      <div className="h-24 bg-gradient-to-br from-[#03071E] via-[#6A040F] to-[#E85D04] px-5 pb-4 flex items-end gap-4 text-white shrink-0 shadow-sm">
        <button
          type="button"
          onClick={handleClose}
          aria-label="Back to chats"
          className="p-1.5 -ml-1.5 rounded-full hover:bg-white/10 transition cursor-pointer"
        >
          <ArrowLeft className="w-5 h-5" />
        </button>
        <div>
          <h2 className="text-lg font-bold leading-tight">New Group</h2>
          <p className="text-[11px] text-[#FFBA08] font-semibold">
            {selectedUsers.length} member{selectedUsers.length === 1 ? '' : 's'} selected
          </p>
        </div>
      </div>

      {/* Group Details Form */}
      <form onSubmit={handleSubmit} className="flex-1 flex flex-col min-h-0">
        <div className="p-3.5 space-y-2.5 border-b border-[#eddcc9] dark:border-[#370617] bg-white/80 dark:bg-[#0d0f29]/90 shrink-0">
          <div>
            <input
              type="text"
              value={groupName}
              onChange={(e) => setGroupName(e.target.value)}
              placeholder="Group name (required, e.g. Friends)"
              maxLength={100}
              required
              className="input-3d w-full px-3.5 py-2 rounded-xl bg-[#faf2ea] dark:bg-[#03071E] text-sm text-[#03071E] dark:text-[#fff8ef] placeholder-[#8e6f68] dark:placeholder-[#9e8480] border border-[#e7d4c0] dark:border-[#370617] focus:border-[#E85D04] dark:focus:border-[#FAA307] outline-none"
            />
          </div>
          <div>
            <input
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Group description (optional)"
              maxLength={255}
              className="input-3d w-full px-3.5 py-2 rounded-xl bg-[#faf2ea] dark:bg-[#03071E] text-xs text-[#03071E] dark:text-[#fff8ef] placeholder-[#8e6f68] dark:placeholder-[#9e8480] border border-[#e7d4c0] dark:border-[#370617] focus:border-[#E85D04] dark:focus:border-[#FAA307] outline-none"
            />
          </div>

          {/* Selected Member Chips */}
          {selectedUsers.length > 0 && (
            <div className="flex flex-wrap gap-1.5 pt-1 max-h-20 overflow-y-auto">
              {selectedUsers.map((u) => (
                <span
                  key={u.id}
                  className="inline-flex items-center gap-1.5 pl-2 pr-1.5 py-1 rounded-full bg-[#fff1d2] dark:bg-[#370617] border border-[#E85D04]/35 text-[11px] font-bold text-[#03071E] dark:text-[#FFBA08]"
                >
                  <span className="max-w-[100px] truncate">{u.name}</span>
                  <button
                    type="button"
                    onClick={() => toggleUser(u)}
                    aria-label={`Remove ${u.name}`}
                    className="p-0.5 rounded-full hover:bg-black/10 dark:hover:bg-white/10 cursor-pointer"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </span>
              ))}
            </div>
          )}
        </div>

        {/* User Search */}
        <div className="p-2.5 border-b border-[#eddcc9] dark:border-[#370617] shrink-0">
          <div className="input-3d relative flex items-center bg-[#f5e9dc] dark:bg-[#03071E] rounded-xl px-3 py-1.5 border border-[#e7d4c0] dark:border-[#370617] focus-within:border-[#E85D04] dark:focus-within:border-[#FAA307]">
            <Search className="w-4 h-4 text-[#9D0208] dark:text-[#F48C06] shrink-0" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search your contacts or enter exact email..."
              className="w-full bg-transparent pl-3 pr-7 py-1 text-sm text-[#03071E] dark:text-[#fff8ef] placeholder-[#8e6f68] dark:placeholder-[#9e8480] outline-none"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery('')}
                aria-label="Clear search"
                className="text-[#9D0208] dark:text-[#FAA307] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>

        {error && (
          <div className="mx-3 mt-2.5 p-2.5 rounded-xl bg-red-50 dark:bg-[#370617] border border-[#D00000]/40 text-xs text-[#9D0208] dark:text-[#FFBA08]">
            {error}
          </div>
        )}

        {/* Selectable Users List */}
        <div className="flex-1 overflow-y-auto">
          {loading ? (
            <div className="flex items-center justify-center py-12 text-[#7a5850] dark:text-[#cbb5ad] gap-2 text-sm">
              <Loader2 className="w-5 h-5 animate-spin text-[#E85D04]" />
              Loading users...
            </div>
          ) : users.length === 0 ? (
            <div className="px-6 py-10 text-center text-sm text-[#7a5850] dark:text-[#cbb5ad]">
              <Users className="w-10 h-10 mx-auto mb-2 opacity-40" />
              {query.trim()
                ? `No contact or exact email found for "${query.trim()}".`
                : 'No contacts yet. Start a 1-to-1 chat or enter a friend’s exact email above.'}
            </div>
          ) : (
            <ul className="divide-y divide-[#f2e4d5] dark:divide-[#241630]">
              {users.map((u) => {
                const isSelected = selectedIds.has(u.id);
                const isOnline = onlineUserIds.has(u.id);
                return (
                  <li key={u.id}>
                    <button
                      type="button"
                      onClick={() => toggleUser(u)}
                      className={`w-full px-4 py-2.5 flex items-center gap-3 transition text-left cursor-pointer ${
                        isSelected
                          ? 'bg-[#fff3dc] dark:bg-[#370617]/80'
                          : 'hover:bg-[#fff6eb] dark:hover:bg-[#1a0a24]'
                      }`}
                    >
                      <Avatar
                        name={u.name}
                        seed={u.email}
                        src={u.avatar_url}
                        size="sm"
                        online={isOnline}
                      />
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-bold text-[#03071E] dark:text-[#fff8ef] truncate">
                          {u.name}
                        </p>
                        <p className="text-xs text-[#7a5850] dark:text-[#cbb5ad] truncate">
                          {u.about || u.email}
                        </p>
                      </div>
                      <span
                        className={`w-6 h-6 rounded-full flex items-center justify-center border transition shrink-0 ${
                          isSelected
                            ? 'bg-gradient-to-b from-[#FAA307] to-[#DC2F02] border-transparent text-white shadow-sm'
                            : 'border-[#d6c2ae] dark:border-[#6A040F]'
                        }`}
                      >
                        {isSelected && <Check className="w-3.5 h-3.5" />}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        {/* Create Group Button Footer */}
        <div className="p-3.5 border-t border-[#eddcc9] dark:border-[#370617] bg-white/90 dark:bg-[#0d0f29] shrink-0">
          <button
            type="submit"
            disabled={creating || selectedUsers.length === 0 || groupName.trim().length < 2}
            className="btn-3d w-full py-2.5 px-4 rounded-xl text-white font-extrabold text-sm flex items-center justify-center gap-2 disabled:opacity-45 disabled:shadow-none disabled:cursor-not-allowed cursor-pointer"
          >
            {creating ? <Loader2 className="w-4 h-4 animate-spin" /> : <Users className="w-4 h-4" />}
            Create Group ({selectedUsers.length + 1} members)
          </button>
        </div>
      </form>
    </div>
  );
}
