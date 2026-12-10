import { useCallback, useEffect, useState } from 'react';
import axios from 'axios';
import {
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
  Users,
  X,
} from 'lucide-react';
import { getErrorMessage } from '../api/client';
import Avatar from './Avatar';

const API_BASE_URL = import.meta.env.VITE_API_URL || '/api';
const ADMIN_TOKEN_KEY = 'chatwave_admin_token';

export default function AdminModal({ open, onClose }) {
  const [adminToken, setAdminToken] = useState(() => sessionStorage.getItem(ADMIN_TOKEN_KEY));
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loggingIn, setLoggingIn] = useState(false);

  const [stats, setStats] = useState(null);
  const [users, setUsers] = useState([]);
  const [search, setSearch] = useState('');
  const [loadingDash, setLoadingDash] = useState(false);
  const [error, setError] = useState('');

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
          sessionStorage.removeItem(ADMIN_TOKEN_KEY);
          setAdminToken(null);
          setStats(null);
          setUsers([]);
        }
        setError(getErrorMessage(err, 'Failed to load admin dashboard.'));
      } finally {
        setLoadingDash(false);
      }
    },
    []
  );

  useEffect(() => {
    if (!open || !adminToken) return;
    const timer = setTimeout(() => {
      fetchDashboard(adminToken, search);
    }, 200);
    return () => clearTimeout(timer);
  }, [open, adminToken, search, fetchDashboard]);

  if (!open) return null;

  const handleLogin = async (e) => {
    e.preventDefault();
    setError('');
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
    sessionStorage.removeItem(ADMIN_TOKEN_KEY);
    setAdminToken(null);
    setStats(null);
    setUsers([]);
    setSearch('');
    setError('');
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
                  ChatWave Registrations &amp; Analytics
                </p>
              )}
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            {adminToken && (
              <>
                <button
                  type="button"
                  onClick={() => fetchDashboard(adminToken, search)}
                  title="Refresh dashboard"
                  aria-label="Refresh dashboard"
                  className="p-1.5 rounded-lg bg-white/15 hover:bg-white/25 transition cursor-pointer"
                >
                  <RefreshCw className={`w-4 h-4 ${loadingDash ? 'animate-spin' : ''}`} />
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
              Sign in with your server Admin credentials to view total registrations and registered user details.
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
                  Name &amp; Email / Gmail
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

                      <div className="text-right shrink-0">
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
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
