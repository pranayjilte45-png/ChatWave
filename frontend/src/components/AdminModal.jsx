import { useCallback, useEffect, useState } from 'react';
import axios from 'axios';
import {
  CheckCircle2,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  LogOut,
  Mail,
  MessageCircle,
  RefreshCw,
  Search,
  ShieldCheck,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { getErrorMessage } from '../api/client';
import Avatar from './Avatar';

const API_BASE_URL = import.meta.env.VITE_API_URL || '/api';
const ADMIN_TOKEN_KEY = 'chatwave_admin_token';

function formatConversationTitle(conv) {
  if (conv.is_group) {
    return conv.group_name || `Group #${conv.id}`;
  }
  const names = (conv.members || []).map((m) => m.name).filter(Boolean);
  return names.length > 0 ? names.join(' & ') : `Chat #${conv.id}`;
}

function formatLastMessagePreview(lastMsg) {
  if (!lastMsg) return 'No messages in this chat';
  if (lastMsg.message_type === 'gif') return 'GIF';
  if (lastMsg.message_type === 'image') return 'Photo';
  if (lastMsg.message_type === 'video') return 'Video';
  if (lastMsg.message_type === 'audio') return 'Voice note';
  if (lastMsg.message_type === 'file') return lastMsg.content || 'File';
  return lastMsg.content || 'Message';
}

export default function AdminModal({ open, onClose }) {
  const [adminToken, setAdminToken] = useState(() => sessionStorage.getItem(ADMIN_TOKEN_KEY));
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loggingIn, setLoggingIn] = useState(false);

  const [activeTab, setActiveTab] = useState('users');
  const [stats, setStats] = useState(null);
  const [users, setUsers] = useState([]);
  const [search, setSearch] = useState('');
  const [loadingDash, setLoadingDash] = useState(false);

  const [conversations, setConversations] = useState([]);
  const [chatSearch, setChatSearch] = useState('');
  const [selectedUserFilter, setSelectedUserFilter] = useState(null);
  const [loadingChats, setLoadingChats] = useState(false);

  const [confirmAction, setConfirmAction] = useState(null);
  const [clearingKey, setClearingKey] = useState('');
  const [statusNotice, setStatusNotice] = useState('');
  const [error, setError] = useState('');

  const resetSession = useCallback(() => {
    sessionStorage.removeItem(ADMIN_TOKEN_KEY);
    setAdminToken(null);
    setStats(null);
    setUsers([]);
    setConversations([]);
    setSelectedUserFilter(null);
    setConfirmAction(null);
    setStatusNotice('');
  }, []);

  const fetchDashboard = useCallback(
    async (tokenToUse, searchQuery = '') => {
      if (!tokenToUse) return;
      setLoadingDash(true);
      setError('');
      try {
        const res = await axios.get(`${API_BASE_URL}/admin/dashboard`, {
          params: searchQuery.trim() ? { search: searchQuery.trim() } : {},
          headers: { Authorization: `Bearer ${tokenToUse}` },
          timeout: 15000,
        });
        setStats(res.data.stats);
        setUsers(res.data.users || []);
      } catch (err) {
        if (err?.response?.status === 401 || err?.response?.status === 403) {
          resetSession();
        }
        setError(getErrorMessage(err, 'Failed to load admin dashboard.'));
      } finally {
        setLoadingDash(false);
      }
    },
    [resetSession]
  );

  const fetchConversations = useCallback(
    async (tokenToUse, searchQuery = '', userFilterId = null) => {
      if (!tokenToUse) return;
      setLoadingChats(true);
      setError('');
      try {
        const params = {};
        if (searchQuery.trim()) params.search = searchQuery.trim();
        if (userFilterId) params.userId = userFilterId;

        const res = await axios.get(`${API_BASE_URL}/admin/conversations`, {
          params,
          headers: { Authorization: `Bearer ${tokenToUse}` },
          timeout: 15000,
        });
        setConversations(res.data.conversations || []);
      } catch (err) {
        if (err?.response?.status === 401 || err?.response?.status === 403) {
          resetSession();
        }
        setError(getErrorMessage(err, 'Failed to load conversations.'));
      } finally {
        setLoadingChats(false);
      }
    },
    [resetSession]
  );

  useEffect(() => {
    if (!open || !adminToken) return;
    const timer = setTimeout(() => {
      fetchDashboard(adminToken, search);
    }, 200);
    return () => clearTimeout(timer);
  }, [open, adminToken, search, fetchDashboard]);

  useEffect(() => {
    if (!open || !adminToken || activeTab !== 'chats') return;
    const timer = setTimeout(() => {
      fetchConversations(adminToken, chatSearch, selectedUserFilter?.id || null);
    }, 200);
    return () => clearTimeout(timer);
  }, [open, adminToken, activeTab, chatSearch, selectedUserFilter, fetchConversations]);

  if (!open) return null;

  const handleLogin = async (e) => {
    e.preventDefault();
    setError('');
    setStatusNotice('');
    setLoggingIn(true);
    try {
      const res = await axios.post(
        `${API_BASE_URL}/admin/login`,
        { email: email.trim(), password },
        { timeout: 15000 }
      );
      const token = res.data.token;
      sessionStorage.setItem(ADMIN_TOKEN_KEY, token);
      setAdminToken(token);
      setPassword('');
    } catch (err) {
      setError(getErrorMessage(err, 'Admin login failed.'));
    } finally {
      setLoggingIn(false);
    }
  };

  const handleAdminLogout = () => {
    resetSession();
    setSearch('');
    setChatSearch('');
    setActiveTab('users');
    setError('');
  };

  const handleRefreshAll = () => {
    fetchDashboard(adminToken, search);
    if (activeTab === 'chats') {
      fetchConversations(adminToken, chatSearch, selectedUserFilter?.id || null);
    }
  };

  const handleOpenUserChats = (targetUser) => {
    setSelectedUserFilter(targetUser);
    setChatSearch('');
    setConfirmAction(null);
    setStatusNotice('');
    setActiveTab('chats');
  };

  const executeClearConfirm = async () => {
    if (!confirmAction || !adminToken) return;
    const actionKey =
      confirmAction.type === 'conversation'
        ? `conv-${confirmAction.conversationId}`
        : `user-${confirmAction.userId}`;
    setClearingKey(actionKey);
    setError('');
    setStatusNotice('');

    try {
      let noticeText = '';
      if (confirmAction.type === 'conversation') {
        const res = await axios.delete(
          `${API_BASE_URL}/admin/conversations/${confirmAction.conversationId}/messages`,
          {
            headers: { Authorization: `Bearer ${adminToken}` },
            timeout: 15000,
          }
        );
        const deletedCount = Number(res.data?.deletedCount || 0);
        noticeText = `Cleared ${deletedCount} message${deletedCount === 1 ? '' : 's'} from "${confirmAction.label}".`;
      } else {
        const res = await axios.delete(
          `${API_BASE_URL}/admin/users/${confirmAction.userId}/messages`,
          {
            headers: { Authorization: `Bearer ${adminToken}` },
            timeout: 15000,
          }
        );
        const deletedMessages = Number(res.data?.deletedMessages || 0);
        const clearedConvs = Number(res.data?.clearedConversations || 0);
        noticeText = `Cleared ${deletedMessages} message${deletedMessages === 1 ? '' : 's'} across ${clearedConvs} chat${clearedConvs === 1 ? '' : 's'} for ${confirmAction.label}.`;
      }

      setConfirmAction(null);
      setStatusNotice(noticeText);
      await Promise.all([
        fetchDashboard(adminToken, search),
        fetchConversations(adminToken, chatSearch, selectedUserFilter?.id || null),
      ]);
    } catch (err) {
      if (err?.response?.status === 401 || err?.response?.status === 403) {
        resetSession();
      }
      setError(getErrorMessage(err, 'Failed to clear chat messages.'));
    } finally {
      setClearingKey('');
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-3 sm:p-5">
      <div
        className={`card-3d w-full ${
          adminToken ? 'max-w-3xl' : 'max-w-sm'
        } max-h-[90vh] bg-[#fdf8f2] dark:bg-[#080a22] rounded-3xl border border-[#F48C06]/35 dark:border-[#6A040F] flex flex-col overflow-hidden`}
      >
        {/* Header */}
        <div className="px-5 py-3.5 bg-gradient-to-r from-[#03071E] via-[#6A040F] to-[#E85D04] text-white flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2.5">
            <ShieldCheck className="w-5 h-5 text-[#FFBA08]" />
            <div>
              <h3 className="text-sm sm:text-base font-extrabold tracking-wide">
                {adminToken ? 'Admin Dashboard' : 'Admin Login'}
              </h3>
              {adminToken && (
                <p className="text-[11px] text-[#FFBA08] font-medium">
                  ChatWave Registrations, Chats &amp; Moderation
                </p>
              )}
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            {adminToken && (
              <>
                <button
                  type="button"
                  onClick={handleRefreshAll}
                  title="Refresh dashboard"
                  aria-label="Refresh dashboard"
                  className="p-1.5 rounded-lg bg-white/15 hover:bg-white/25 transition cursor-pointer"
                >
                  <RefreshCw
                    className={`w-4 h-4 ${loadingDash || loadingChats ? 'animate-spin' : ''}`}
                  />
                </button>
                <button
                  type="button"
                  onClick={handleAdminLogout}
                  title="Sign out of Admin"
                  aria-label="Sign out of Admin"
                  className="p-1.5 rounded-lg bg-white/15 hover:bg-red-500/80 transition cursor-pointer"
                >
                  <LogOut className="w-4 h-4" />
                </button>
              </>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close admin panel"
              className="p-1.5 rounded-lg hover:bg-white/15 transition cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {!adminToken ? (
          /* Admin Login Form */
          <form onSubmit={handleLogin} className="p-6 space-y-4">
            <p className="text-xs text-[#6b4d46] dark:text-[#cbb5ad]">
              Sign in with your server Admin credentials to view registrations and manage or clear user chats.
            </p>

            {error && (
              <div className="p-2.5 rounded-xl bg-red-50 dark:bg-[#370617] border border-[#D00000]/40 text-xs text-[#9D0208] dark:text-[#FFBA08]">
                {error}
              </div>
            )}

            <div>
              <label className="block text-[11px] font-bold uppercase tracking-wider text-[#6A040F] dark:text-[#FAA307] mb-1">
                Admin Email
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 text-[#9D0208] dark:text-[#F48C06] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="admin@gmail.com"
                  required
                  autoFocus
                  className="input-3d w-full pl-9 pr-3 py-2 rounded-xl bg-white dark:bg-[#03071E] text-sm text-[#03071E] dark:text-[#fff8ef] border border-[#e7d4c0] dark:border-[#370617] focus:border-[#E85D04] outline-none"
                />
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-bold uppercase tracking-wider text-[#6A040F] dark:text-[#FAA307] mb-1">
                Admin Password
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-[#9D0208] dark:text-[#F48C06] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter admin password"
                  required
                  className="input-3d w-full pl-9 pr-9 py-2 rounded-xl bg-white dark:bg-[#03071E] text-sm text-[#03071E] dark:text-[#fff8ef] border border-[#e7d4c0] dark:border-[#370617] focus:border-[#E85D04] outline-none"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#9D0208] dark:text-[#FAA307] cursor-pointer"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={loggingIn}
              className="btn-3d w-full py-2.5 rounded-xl text-white text-sm font-extrabold flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
            >
              {loggingIn && <Loader2 className="w-4 h-4 animate-spin" />}
              Open Admin Dashboard
            </button>
          </form>
        ) : (
          /* Admin Dashboard Content */
          <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4">
            {error && (
              <div className="p-2.5 rounded-xl bg-red-50 dark:bg-[#370617] border border-[#D00000]/40 text-xs text-[#9D0208] dark:text-[#FFBA08]">
                {error}
              </div>
            )}

            {statusNotice && (
              <div className="p-2.5 rounded-xl bg-emerald-50 dark:bg-[#0e2a20] border border-emerald-500/40 text-xs text-emerald-800 dark:text-emerald-300 flex items-center justify-between gap-2">
                <span className="flex items-center gap-1.5 font-semibold">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  {statusNotice}
                </span>
                <button
                  type="button"
                  onClick={() => setStatusNotice('')}
                  className="hover:opacity-75 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            {/* Stats Grid */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="p-3.5 rounded-2xl bg-gradient-to-br from-[#fff3dc] to-[#ffe1b2] dark:from-[#370617] dark:to-[#6A040F] border border-[#E85D04]/35 shadow-sm">
                <div className="flex items-center justify-between text-[#DC2F02] dark:text-[#FFBA08]">
                  <span className="text-[11px] font-bold uppercase tracking-wider">
                    Registrations
                  </span>
                  <Users className="w-4 h-4" />
                </div>
                <p className="text-2xl font-black text-[#03071E] dark:text-white mt-1">
                  {stats ? stats.totalUsers : '—'}
                </p>
              </div>

              <div className="p-3.5 rounded-2xl bg-white dark:bg-[#0d0f29] border border-[#eddcc9] dark:border-[#370617] shadow-sm">
                <div className="flex items-center justify-between text-[#6A040F] dark:text-[#FAA307]">
                  <span className="text-[11px] font-bold uppercase tracking-wider">Total Chats</span>
                  <MessageCircle className="w-4 h-4" />
                </div>
                <p className="text-2xl font-black text-[#03071E] dark:text-white mt-1">
                  {stats ? stats.totalConversations : '—'}
                </p>
              </div>

              <div className="p-3.5 rounded-2xl bg-white dark:bg-[#0d0f29] border border-[#eddcc9] dark:border-[#370617] shadow-sm">
                <div className="flex items-center justify-between text-[#6A040F] dark:text-[#FAA307]">
                  <span className="text-[11px] font-bold uppercase tracking-wider">Groups</span>
                  <Users className="w-4 h-4" />
                </div>
                <p className="text-2xl font-black text-[#03071E] dark:text-white mt-1">
                  {stats ? stats.totalGroups : '—'}
                </p>
              </div>

              <div className="p-3.5 rounded-2xl bg-white dark:bg-[#0d0f29] border border-[#eddcc9] dark:border-[#370617] shadow-sm">
                <div className="flex items-center justify-between text-[#6A040F] dark:text-[#FAA307]">
                  <span className="text-[11px] font-bold uppercase tracking-wider">Messages</span>
                  <Mail className="w-4 h-4" />
                </div>
                <p className="text-2xl font-black text-[#03071E] dark:text-white mt-1">
                  {stats ? stats.totalMessages : '—'}
                </p>
              </div>
            </div>

            {/* Section Tabs */}
            <div className="flex items-center gap-2 border-b border-[#eddcc9] dark:border-[#370617] pb-2">
              <button
                type="button"
                onClick={() => {
                  setActiveTab('users');
                  setConfirmAction(null);
                }}
                className={`px-3.5 py-1.5 rounded-xl text-xs font-extrabold flex items-center gap-1.5 transition cursor-pointer ${
                  activeTab === 'users'
                    ? 'bg-gradient-to-r from-[#DC2F02] to-[#E85D04] text-white shadow-sm'
                    : 'bg-white dark:bg-[#0d0f29] text-[#6A040F] dark:text-[#FAA307] border border-[#eddcc9] dark:border-[#370617] hover:bg-[#fff3dc] dark:hover:bg-[#190820]'
                }`}
              >
                <Users className="w-3.5 h-3.5" />
                Registered Users ({users.length})
              </button>
              <button
                type="button"
                onClick={() => {
                  setActiveTab('chats');
                  setConfirmAction(null);
                }}
                className={`px-3.5 py-1.5 rounded-xl text-xs font-extrabold flex items-center gap-1.5 transition cursor-pointer ${
                  activeTab === 'chats'
                    ? 'bg-gradient-to-r from-[#DC2F02] to-[#E85D04] text-white shadow-sm'
                    : 'bg-white dark:bg-[#0d0f29] text-[#6A040F] dark:text-[#FAA307] border border-[#eddcc9] dark:border-[#370617] hover:bg-[#fff3dc] dark:hover:bg-[#190820]'
                }`}
              >
                <Trash2 className="w-3.5 h-3.5" />
                Clear Chats
              </button>
            </div>

            {/* Inline Confirmation Banner */}
            {confirmAction && (
              <div className="p-3.5 rounded-2xl bg-red-50 dark:bg-[#2a0712] border border-[#D00000]/50 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="text-xs text-[#6A040F] dark:text-[#FFBA08]">
                  <p className="font-extrabold">
                    {confirmAction.type === 'conversation'
                      ? `Clear all messages in "${confirmAction.label}"?`
                      : `Clear ALL chats for "${confirmAction.label}"?`}
                  </p>
                  <p className="text-[11px] opacity-85 mt-0.5">
                    This permanently deletes the chat messages from the database and clears the open chat window for participants.
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    disabled={Boolean(clearingKey)}
                    onClick={() => setConfirmAction(null)}
                    className="px-3 py-1.5 rounded-lg text-xs font-bold bg-white dark:bg-[#0d0f29] text-[#03071E] dark:text-[#fff8ef] border border-[#eddcc9] dark:border-[#370617] cursor-pointer disabled:opacity-50"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    disabled={Boolean(clearingKey)}
                    onClick={executeClearConfirm}
                    className="px-3 py-1.5 rounded-lg text-xs font-extrabold bg-[#D00000] hover:bg-[#9D0208] text-white flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                  >
                    {clearingKey && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                    Confirm Clear
                  </button>
                </div>
              </div>
            )}

            {activeTab === 'users' ? (
              <>
                {/* Search Registered Users */}
                <div className="input-3d relative flex items-center bg-white dark:bg-[#03071E] rounded-xl px-3.5 py-2 border border-[#e7d4c0] dark:border-[#370617]">
                  <Search className="w-4 h-4 text-[#9D0208] dark:text-[#F48C06] shrink-0" />
                  <input
                    type="text"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Search registered users by name or Gmail..."
                    className="w-full bg-transparent pl-3 pr-7 text-sm text-[#03071E] dark:text-[#fff8ef] outline-none"
                  />
                  {search && (
                    <button
                      type="button"
                      onClick={() => setSearch('')}
                      className="text-[#9D0208] dark:text-[#FAA307] cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  )}
                </div>

                {/* Registered Users List */}
                <div className="rounded-2xl border border-[#eddcc9] dark:border-[#370617] bg-white dark:bg-[#0d0f29] overflow-hidden shadow-sm">
                  <div className="px-4 py-2.5 bg-[#f9efe5] dark:bg-[#190820] border-b border-[#eddcc9] dark:border-[#370617] flex items-center justify-between">
                    <span className="text-xs font-extrabold uppercase tracking-wider text-[#6A040F] dark:text-[#FFBA08]">
                      Registered Users ({users.length})
                    </span>
                    <span className="text-[11px] text-[#7a5850] dark:text-[#cbb5ad]">
                      View Chats &amp; Clear History
                    </span>
                  </div>

                  {loadingDash && users.length === 0 ? (
                    <div className="py-12 flex items-center justify-center gap-2 text-sm text-[#7a5850] dark:text-[#cbb5ad]">
                      <Loader2 className="w-5 h-5 animate-spin text-[#E85D04]" />
                      Loading registrations...
                    </div>
                  ) : users.length === 0 ? (
                    <div className="py-10 text-center text-sm text-[#7a5850] dark:text-[#cbb5ad]">
                      No registered users found.
                    </div>
                  ) : (
                    <div className="divide-y divide-[#f2e4d5] dark:divide-[#241630] max-h-[340px] overflow-y-auto">
                      {users.map((u, idx) => (
                        <div
                          key={u.id}
                          className="px-4 py-3 flex items-center justify-between gap-3 hover:bg-[#fff8ee] dark:hover:bg-[#1a0a24] transition"
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <span className="w-6 text-xs font-bold text-[#9D0208] dark:text-[#FAA307] shrink-0">
                              #{idx + 1}
                            </span>
                            <Avatar name={u.name} seed={u.email} src={u.avatar_url} size="sm" />
                            <div className="min-w-0">
                              <p className="text-sm font-bold text-[#03071E] dark:text-[#fff8ef] truncate">
                                {u.name}
                              </p>
                              <p className="text-xs font-medium text-[#DC2F02] dark:text-[#FFBA08] truncate">
                                {u.email}
                              </p>
                            </div>
                          </div>

                          <div className="flex items-center gap-2.5 shrink-0">
                            <div className="text-right hidden sm:block">
                              <p className="text-[11px] font-semibold text-[#6b4d46] dark:text-[#cbb5ad]">
                                {new Date(u.created_at).toLocaleDateString([], {
                                  day: '2-digit',
                                  month: 'short',
                                  year: 'numeric',
                                })}
                              </p>
                              <p className="text-[10px] text-[#8e6f68] dark:text-[#9e8480]">
                                {new Date(u.created_at).toLocaleTimeString([], {
                                  hour: '2-digit',
                                  minute: '2-digit',
                                })}
                              </p>
                            </div>

                            <button
                              type="button"
                              onClick={() => handleOpenUserChats(u)}
                              title={`View and clear ${u.name}'s chats`}
                              className="px-2.5 py-1.5 rounded-xl bg-[#fff3dc] hover:bg-[#ffe1b2] dark:bg-[#2a0e1d] dark:hover:bg-[#49142a] border border-[#F48C06]/40 text-[#9D0208] dark:text-[#FFBA08] text-[11px] font-bold flex items-center gap-1 transition cursor-pointer"
                            >
                              <MessageCircle className="w-3.5 h-3.5" />
                              Chats
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </>
            ) : (
              <>
                {/* Selected User Filter Pill */}
                {selectedUserFilter && (
                  <div className="p-3 rounded-2xl bg-[#fff3dc] dark:bg-[#190820] border border-[#F48C06]/45 flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <Avatar
                        name={selectedUserFilter.name}
                        seed={selectedUserFilter.email}
                        src={selectedUserFilter.avatar_url}
                        size="sm"
                      />
                      <div className="min-w-0">
                        <p className="text-xs font-extrabold text-[#6A040F] dark:text-[#FFBA08] truncate">
                          Chats involving {selectedUserFilter.name}
                        </p>
                        <p className="text-[11px] text-[#7a5850] dark:text-[#cbb5ad] truncate">
                          {selectedUserFilter.email}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedUserFilter(null);
                          setConfirmAction(null);
                        }}
                        className="px-2.5 py-1.5 rounded-xl text-[11px] font-bold bg-white dark:bg-[#0d0f29] text-[#6A040F] dark:text-[#FAA307] border border-[#eddcc9] dark:border-[#370617] cursor-pointer"
                      >
                        Show All Chats
                      </button>
                      <button
                        type="button"
                        disabled={conversations.every((c) => c.message_count === 0)}
                        onClick={() =>
                          setConfirmAction({
                            type: 'user',
                            userId: selectedUserFilter.id,
                            label: selectedUserFilter.name,
                          })
                        }
                        className="px-2.5 py-1.5 rounded-xl text-[11px] font-extrabold bg-[#D00000] hover:bg-[#9D0208] text-white flex items-center gap-1 transition cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        Clear All User Chats
                      </button>
                    </div>
                  </div>
                )}

                {/* Search Conversations */}
                <div className="input-3d relative flex items-center bg-white dark:bg-[#03071E] rounded-xl px-3.5 py-2 border border-[#e7d4c0] dark:border-[#370617]">
                  <Search className="w-4 h-4 text-[#9D0208] dark:text-[#F48C06] shrink-0" />
                  <input
                    type="text"
                    value={chatSearch}
                    onChange={(e) => setChatSearch(e.target.value)}
                    placeholder="Search chats by participant name, Gmail, or group name..."
                    className="w-full bg-transparent pl-3 pr-7 text-sm text-[#03071E] dark:text-[#fff8ef] outline-none"
                  />
                  {chatSearch && (
                    <button
                      type="button"
                      onClick={() => setChatSearch('')}
                      className="text-[#9D0208] dark:text-[#FAA307] cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  )}
                </div>

                {/* Conversations List */}
                <div className="rounded-2xl border border-[#eddcc9] dark:border-[#370617] bg-white dark:bg-[#0d0f29] overflow-hidden shadow-sm">
                  <div className="px-4 py-2.5 bg-[#f9efe5] dark:bg-[#190820] border-b border-[#eddcc9] dark:border-[#370617] flex items-center justify-between">
                    <span className="text-xs font-extrabold uppercase tracking-wider text-[#6A040F] dark:text-[#FFBA08]">
                      Conversations ({conversations.length})
                    </span>
                    <span className="text-[11px] text-[#7a5850] dark:text-[#cbb5ad]">
                      Select a chat to clear its messages
                    </span>
                  </div>

                  {loadingChats && conversations.length === 0 ? (
                    <div className="py-12 flex items-center justify-center gap-2 text-sm text-[#7a5850] dark:text-[#cbb5ad]">
                      <Loader2 className="w-5 h-5 animate-spin text-[#E85D04]" />
                      Loading conversations...
                    </div>
                  ) : conversations.length === 0 ? (
                    <div className="py-10 text-center text-sm text-[#7a5850] dark:text-[#cbb5ad]">
                      No conversations found.
                    </div>
                  ) : (
                    <div className="divide-y divide-[#f2e4d5] dark:divide-[#241630] max-h-[340px] overflow-y-auto">
                      {conversations.map((conv) => {
                        const title = formatConversationTitle(conv);
                        const preview = formatLastMessagePreview(conv.last_message);
                        const isClearing = clearingKey === `conv-${conv.id}`;

                        return (
                          <div
                            key={conv.id}
                            className="px-4 py-3 flex items-center justify-between gap-3 hover:bg-[#fff8ee] dark:hover:bg-[#1a0a24] transition"
                          >
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-2 flex-wrap">
                                <span className="text-sm font-bold text-[#03071E] dark:text-[#fff8ef] truncate">
                                  {title}
                                </span>
                                {conv.is_group && (
                                  <span className="px-1.5 py-0.5 rounded-md bg-[#6A040F]/10 dark:bg-[#FFBA08]/15 text-[#9D0208] dark:text-[#FFBA08] text-[10px] font-bold">
                                    Group ({conv.members.length})
                                  </span>
                                )}
                                <span className="px-2 py-0.5 rounded-full bg-[#fff3dc] dark:bg-[#2a0e1d] text-[#DC2F02] dark:text-[#FAA307] text-[10px] font-extrabold">
                                  {conv.message_count} msg{conv.message_count === 1 ? '' : 's'}
                                </span>
                              </div>
                              <p className="text-[11px] text-[#7a5850] dark:text-[#cbb5ad] truncate mt-0.5">
                                {conv.members.map((m) => m.email).join(', ')}
                              </p>
                              <p className="text-xs text-[#6b4d46] dark:text-[#e6d7d2] truncate mt-1 italic">
                                {preview}
                              </p>
                            </div>

                            <button
                              type="button"
                              disabled={conv.message_count === 0 || Boolean(clearingKey)}
                              onClick={() =>
                                setConfirmAction({
                                  type: 'conversation',
                                  conversationId: conv.id,
                                  label: title,
                                })
                              }
                              className="px-3 py-1.5 rounded-xl bg-red-50 hover:bg-[#D00000] text-[#D00000] hover:text-white dark:bg-[#2a0712] dark:hover:bg-[#D00000] dark:text-[#ff8f8f] dark:hover:text-white border border-[#D00000]/35 text-xs font-extrabold flex items-center gap-1.5 shrink-0 transition cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                            >
                              {isClearing ? (
                                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                              ) : (
                                <Trash2 className="w-3.5 h-3.5" />
                              )}
                              Clear Chat
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
