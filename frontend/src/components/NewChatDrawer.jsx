import { useEffect, useState } from 'react';
import { ArrowLeft, Loader2, Lock, Search, UserPlus, X } from 'lucide-react';
import apiClient, { getErrorMessage } from '../api/client';
import Avatar from './Avatar';

export default function NewChatDrawer({ open, onClose, onSelectUser, onlineUserIds }) {
  const [query, setQuery] = useState('');
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(false);
  const [startingUserId, setStartingUserId] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;

    const trimmed = query.trim();
    if (trimmed.length < 2) {
      setUsers([]);
      setLoading(false);
      setError('');
      return;
    }

    let active = true;
    const timer = setTimeout(async () => {
      setLoading(true);
      setError('');
      try {
        const res = await apiClient.get('/users', {
          params: { search: trimmed },
        });
        if (active) {
          setUsers(res.data.users || []);
        }
      } catch (err) {
        if (active) {
          setError(getErrorMessage(err, 'Failed to look up user.'));
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    }, 250);

    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [open, query]);

  if (!open) return null;

  const handleUserClick = async (targetUser) => {
    if (startingUserId) return;
    setStartingUserId(targetUser.id);
    setError('');
    try {
      await onSelectUser(targetUser);
      setQuery('');
      onClose();
    } catch (err) {
      setError(getErrorMessage(err, 'Could not open conversation.'));
    } finally {
      setStartingUserId(null);
    }
  };

  return (
    <div className="absolute inset-0 z-30 bg-[#fdf8f2] dark:bg-[#080a22] flex flex-col">
      {/* Header */}
      <div className="h-24 bg-gradient-to-br from-[#03071E] via-[#6A040F] to-[#E85D04] px-5 pb-4 flex items-end gap-5 text-white shrink-0 shadow-sm">
        <button
          type="button"
          onClick={onClose}
          aria-label="Back to chats"
          className="p-1.5 -ml-1.5 rounded-full hover:bg-white/10 transition cursor-pointer"
        >
          <ArrowLeft className="w-5 h-5" />
        </button>
        <h2 className="text-lg font-semibold">New Chat</h2>
      </div>

      {/* Search bar */}
      <div className="p-2.5 border-b border-[#eddcc9] dark:border-[#370617] bg-[#fdf8f2] dark:bg-[#080a22]">
        <div className="input-3d relative flex items-center bg-[#f5e9dc] dark:bg-[#03071E] rounded-xl px-3 py-1.5 border border-[#e7d4c0] dark:border-[#370617] focus-within:border-[#E85D04] dark:focus-within:border-[#FAA307]">
          <Search className="w-4 h-4 text-[#9D0208] dark:text-[#F48C06] shrink-0" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search by name or exact email to find user..."
            autoFocus
            className="w-full bg-transparent pl-3 pr-7 py-1 text-sm text-[#03071E] dark:text-[#fff8ef] placeholder-[#8e6f68] dark:placeholder-[#9e8480] outline-none"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              aria-label="Clear search"
              className="text-[#667781] hover:text-[#111b21] dark:hover:text-[#e9edef] cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {/* Users list */}
      <div className="flex-1 overflow-y-auto">
        <p className="px-5 py-2.5 text-xs font-bold uppercase tracking-wider text-[#DC2F02] dark:text-[#FFBA08] flex items-center gap-1.5">
          <Lock className="w-3.5 h-3.5" />
          Find User by Name
        </p>

        {error && (
          <div className="mx-4 mb-3 p-3 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800/60 text-xs text-red-700 dark:text-red-300">
            {error}
          </div>
        )}

        {loading ? (
          <div className="flex items-center justify-center py-12 text-[#667781] dark:text-[#8696a0] gap-2 text-sm">
            <Loader2 className="w-5 h-5 animate-spin text-[#E85D04]" />
            Searching...
          </div>
        ) : users.length === 0 ? (
          <div className="px-6 py-12 text-center text-sm text-[#667781] dark:text-[#8696a0]">
            <UserPlus className="w-10 h-10 mx-auto mb-2.5 opacity-40" />
            {query.trim().length >= 2 ? (
              <p>
                No user found matching <strong className="text-[#DC2F02] dark:text-[#FFBA08]">&ldquo;{query.trim()}&rdquo;</strong>.
              </p>
            ) : (
              <div className="space-y-1.5">
                <p className="font-bold text-[#03071E] dark:text-[#fff8ef]">
                  Registered List Is Hidden
                </p>
                <p className="text-xs leading-relaxed">
                  No one can see all registered users here. Type at least 2 letters of a person&apos;s name (or their exact email) above to view their ID and start a chat.
                </p>
              </div>
            )}
          </div>
        ) : (
          <ul className="divide-y divide-[#f2e4d5] dark:divide-[#241630]">
            {users.map((u) => {
              const isOnline = onlineUserIds.has(u.id);
              const isStarting = startingUserId === u.id;
              return (
                <li key={u.id}>
                  <button
                    type="button"
                    disabled={Boolean(startingUserId)}
                    onClick={() => handleUserClick(u)}
                    className="w-full px-4 py-3 flex items-center gap-3.5 hover:bg-[#fff3e2] dark:hover:bg-[#370617]/70 transition text-left cursor-pointer disabled:opacity-60"
                  >
                    <Avatar
                      name={u.name}
                      seed={u.email}
                      src={u.avatar_url}
                      size="md"
                      online={isOnline}
                    />
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-[15px] font-bold text-[#03071E] dark:text-[#fff8ef] truncate">
                          {u.name}
                        </p>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <span className="px-1.5 py-0.5 rounded-md bg-[#fff3dc] dark:bg-[#370617] text-[#9D0208] dark:text-[#FFBA08] text-[10px] font-extrabold">
                            ID #{u.id}
                          </span>
                          {isStarting && <Loader2 className="w-4 h-4 animate-spin text-[#E85D04]" />}
                        </div>
                      </div>
                      <p className="text-xs text-[#7a5850] dark:text-[#cbb5ad] truncate mt-0.5">
                        {u.email}
                      </p>
                    </div>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}
