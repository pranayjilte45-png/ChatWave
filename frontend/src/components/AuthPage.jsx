import { useState } from 'react';
import {
  CheckCircle2,
  Download,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  Mail,
  MessageCircle,
  Moon,
  ShieldCheck,
  Sun,
  User,
  Zap,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { getErrorMessage } from '../api/client';
import CreatorBadge from './CreatorBadge';
import AdminModal from './AdminModal';

export default function AuthPage() {
  const { login, register } = useAuth();
  const { isDark, toggleTheme } = useTheme();

  const [mode, setMode] = useState('login'); // 'login' | 'register'
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [about, setAbout] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [adminOpen, setAdminOpen] = useState(false);

  const switchMode = (nextMode) => {
    setMode(nextMode);
    setError('');
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    const trimmedEmail = email.trim();
    const trimmedName = name.trim();

    if (!trimmedEmail || !password) {
      setError('Email and password are required.');
      return;
    }

    if (mode === 'register') {
      if (trimmedName.length < 2) {
        setError('Please enter your name (at least 2 characters).');
        return;
      }
      if (password.length < 6) {
        setError('Password must be at least 6 characters long.');
        return;
      }
    }

    setSubmitting(true);
    try {
      if (mode === 'login') {
        await login(trimmedEmail, password);
      } else {
        await register({
          name: trimmedName,
          email: trimmedEmail,
          password,
          about: about.trim() || undefined,
        });
      }
    } catch (err) {
      setError(getErrorMessage(err, 'Authentication failed. Please check your details.'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen home-bg flex flex-col relative overflow-x-hidden">
      {/* Top Translucent Header Band so Home Wallpaper Shines Through */}
      <div className="relative h-56 bg-gradient-to-b from-black/60 via-black/25 to-transparent w-full px-6 py-6 overflow-hidden">
        {/* 3D Glossy Orbs */}
        <div className="pointer-events-none absolute -top-12 -right-10 w-44 h-44 rounded-full orb-3d opacity-85" />
        <div className="pointer-events-none absolute top-14 right-32 w-16 h-16 rounded-full orb-3d opacity-75" />
        <div className="pointer-events-none absolute -bottom-16 -left-12 w-48 h-48 rounded-full orb-3d opacity-65" />

        <div className="relative max-w-5xl w-full mx-auto flex items-center justify-between">
          <div className="flex items-center gap-3.5 text-white">
            <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-[#FFBA08] via-[#E85D04] to-[#9D0208] flex items-center justify-center shadow-[0_8px_20px_rgba(232,93,4,0.45),inset_0_1px_1px_rgba(255,255,255,0.6)] ring-1 ring-[#FFBA08]/50">
              <MessageCircle className="w-6 h-6 text-white drop-shadow-sm" />
            </div>
            <div>
              <h1 className="text-2xl font-extrabold tracking-tight drop-shadow-sm">ChatWave</h1>
              <p className="text-xs text-[#FFBA08] font-semibold">
                3D Real-Time Messaging Experience
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setAdminOpen(true)}
              title="Admin Login"
              aria-label="Admin Login"
              className="p-1.5 rounded-lg bg-white/10 hover:bg-white/25 text-white/75 hover:text-[#FFBA08] transition ring-1 ring-white/15 cursor-pointer"
            >
              <ShieldCheck className="w-3.5 h-3.5" />
            </button>

            <button
              type="button"
              onClick={toggleTheme}
              aria-label="Toggle theme"
              className="p-2.5 rounded-xl bg-white/15 hover:bg-white/25 text-[#FFBA08] transition shadow-[0_4px_12px_rgba(0,0,0,0.25),inset_0_1px_0_rgba(255,255,255,0.4)] ring-1 ring-[#FFBA08]/35 cursor-pointer"
            >
              {isDark ? <Sun className="w-5 h-5" /> : <Moon className="w-5 h-5" />}
            </button>
          </div>
        </div>
      </div>

      {/* Main Content */}
      <div className="relative z-10 flex-1 flex flex-col items-center justify-start px-4 -mt-32 pb-10">
        <div className="w-full max-w-4xl grid grid-cols-1 lg:grid-cols-12 gap-7 items-center">
          {/* Left 3D Showcase Panel (Desktop) */}
          <div className="hidden lg:flex lg:col-span-5 flex-col gap-5 text-[#03071E] dark:text-[#fff8ef] pt-16">
            <div className="perspective-card card-3d bg-white/95 dark:bg-[#0d0f29]/95 backdrop-blur-sm rounded-3xl p-6 border border-[#F48C06]/25 dark:border-[#6A040F] space-y-4">
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-gradient-to-r from-[#fff0d1] to-[#ffdfb0] dark:from-[#6A040F] dark:to-[#9D0208] text-[#9D0208] dark:text-[#FFBA08] text-xs font-extrabold uppercase tracking-wider shadow-sm">
                <Zap className="w-3.5 h-3.5" />
                Live Messaging Platform
              </span>
              <h2 className="text-2xl font-extrabold leading-snug">
                Connect instantly across devices.
              </h2>
              <p className="text-sm text-[#5c3c3c] dark:text-[#d8c4bc] leading-relaxed">
                Crisp one-to-one conversations with instant Socket.IO delivery, live read receipts, profile photos, and MySQL chat history.
              </p>

              <ul className="space-y-3 pt-1 text-xs font-semibold text-[#370617] dark:text-[#f4dfd6]">
                <li className="flex items-center gap-3">
                  <span className="w-7 h-7 rounded-xl bg-[#fff0d4] dark:bg-[#6A040F]/70 text-[#E85D04] dark:text-[#FFBA08] flex items-center justify-center shadow-[0_3px_6px_rgba(232,93,4,0.2),inset_0_1px_0_rgba(255,255,255,0.8)] shrink-0">
                    <CheckCircle2 className="w-4 h-4" />
                  </span>
                  <span>Real-time Socket.IO messaging &amp; presence</span>
                </li>
                <li className="flex items-center gap-3">
                  <span className="w-7 h-7 rounded-xl bg-[#fff0d4] dark:bg-[#6A040F]/70 text-[#E85D04] dark:text-[#FFBA08] flex items-center justify-center shadow-[0_3px_6px_rgba(232,93,4,0.2),inset_0_1px_0_rgba(255,255,255,0.8)] shrink-0">
                    <ShieldCheck className="w-4 h-4" />
                  </span>
                  <span>JWT &amp; bcrypt secured authentication</span>
                </li>
                <li className="flex items-center gap-3">
                  <span className="w-7 h-7 rounded-xl bg-[#fff0d4] dark:bg-[#6A040F]/70 text-[#E85D04] dark:text-[#FFBA08] flex items-center justify-center shadow-[0_3px_6px_rgba(232,93,4,0.2),inset_0_1px_0_rgba(255,255,255,0.8)] shrink-0">
                    <CheckCircle2 className="w-4 h-4" />
                  </span>
                  <span>Custom 3D ember &amp; gold dark/light UI</span>
                </li>
              </ul>
            </div>

            <div>
              <CreatorBadge variant="card" />
            </div>
          </div>

          {/* Right 3D Auth Card */}
          <div className="lg:col-span-7 w-full max-w-md mx-auto">
            <div className="perspective-card card-3d bg-white dark:bg-[#0d0f29] rounded-3xl border border-[#F48C06]/25 dark:border-[#6A040F] overflow-hidden">
              {/* Tabs */}
              <div className="grid grid-cols-2 p-1.5 gap-1.5 border-b border-[#f0e0d0] dark:border-[#370617] bg-[#f9efe5] dark:bg-[#03071E]">
                <button
                  type="button"
                  onClick={() => switchMode('login')}
                  className={`py-2.5 rounded-2xl text-sm font-bold transition cursor-pointer ${
                    mode === 'login'
                      ? 'bg-white dark:bg-[#370617] text-[#DC2F02] dark:text-[#FFBA08] shadow-[0_4px_10px_rgba(220,47,2,0.12),inset_0_1px_0_rgba(255,255,255,0.9)] dark:shadow-[0_4px_12px_rgba(0,0,0,0.45),inset_0_1px_0_rgba(255,186,8,0.2)]'
                      : 'text-[#6A040F] dark:text-[#c4a8a2] hover:text-[#03071E] dark:hover:text-white'
                  }`}
                >
                  Sign In
                </button>
                <button
                  type="button"
                  onClick={() => switchMode('register')}
                  className={`py-2.5 rounded-2xl text-sm font-bold transition cursor-pointer ${
                    mode === 'register'
                      ? 'bg-white dark:bg-[#370617] text-[#DC2F02] dark:text-[#FFBA08] shadow-[0_4px_10px_rgba(220,47,2,0.12),inset_0_1px_0_rgba(255,255,255,0.9)] dark:shadow-[0_4px_12px_rgba(0,0,0,0.45),inset_0_1px_0_rgba(255,186,8,0.2)]'
                      : 'text-[#6A040F] dark:text-[#c4a8a2] hover:text-[#03071E] dark:hover:text-white'
                  }`}
                >
                  Create Account
                </button>
              </div>

              <form onSubmit={handleSubmit} className="p-6 sm:p-8 space-y-4">
                <div className="mb-2">
                  <h2 className="text-xl font-extrabold text-[#03071E] dark:text-[#fff8ef]">
                    {mode === 'login' ? 'Welcome back' : 'Create your ChatWave account'}
                  </h2>
                  <p className="text-sm text-[#6d4f4a] dark:text-[#cbb5ad] mt-0.5">
                    {mode === 'login'
                      ? 'Sign in to continue your conversations.'
                      : 'Join in seconds and start messaging in real time.'}
                  </p>
                </div>

                {error && (
                  <div className="p-3 rounded-xl bg-red-50 dark:bg-[#370617] border border-[#D00000]/40 text-sm text-[#9D0208] dark:text-[#FFBA08] shadow-sm">
                    {error}
                  </div>
                )}

                {mode === 'register' && (
                  <div>
                    <label className="block text-xs font-bold text-[#6A040F] dark:text-[#FAA307] uppercase tracking-wider mb-1.5">
                      Full Name
                    </label>
                    <div className="relative">
                      <User className="w-4 h-4 text-[#9D0208] dark:text-[#F48C06] absolute left-3.5 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        placeholder="e.g. Pranay Jilte"
                        maxLength={100}
                        required
                        className="input-3d w-full pl-10 pr-3.5 py-2.5 rounded-xl bg-[#faf2ea] dark:bg-[#03071E] text-[#03071E] dark:text-[#fff8ef] placeholder-[#9c7d76] dark:placeholder-[#877474] border border-transparent focus:border-[#E85D04] dark:focus:border-[#FAA307] focus:bg-white dark:focus:bg-[#14071a] outline-none text-sm transition"
                      />
                    </div>
                  </div>
                )}

                <div>
                  <label className="block text-xs font-bold text-[#6A040F] dark:text-[#FAA307] uppercase tracking-wider mb-1.5">
                    Email Address
                  </label>
                  <div className="relative">
                    <Mail className="w-4 h-4 text-[#9D0208] dark:text-[#F48C06] absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="you@example.com"
                      maxLength={150}
                      required
                      className="input-3d w-full pl-10 pr-3.5 py-2.5 rounded-xl bg-[#faf2ea] dark:bg-[#03071E] text-[#03071E] dark:text-[#fff8ef] placeholder-[#9c7d76] dark:placeholder-[#877474] border border-transparent focus:border-[#E85D04] dark:focus:border-[#FAA307] focus:bg-white dark:focus:bg-[#14071a] outline-none text-sm transition"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-[#6A040F] dark:text-[#FAA307] uppercase tracking-wider mb-1.5">
                    Password
                  </label>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-[#9D0208] dark:text-[#F48C06] absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type={showPassword ? 'text' : 'password'}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder={mode === 'register' ? 'At least 6 characters' : 'Enter your password'}
                      required
                      className="input-3d w-full pl-10 pr-10 py-2.5 rounded-xl bg-[#faf2ea] dark:bg-[#03071E] text-[#03071E] dark:text-[#fff8ef] placeholder-[#9c7d76] dark:placeholder-[#877474] border border-transparent focus:border-[#E85D04] dark:focus:border-[#FAA307] focus:bg-white dark:focus:bg-[#14071a] outline-none text-sm transition"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-[#9D0208] dark:text-[#FAA307] hover:text-[#DC2F02] cursor-pointer"
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                {mode === 'register' && (
                  <div>
                    <label className="block text-xs font-bold text-[#6A040F] dark:text-[#FAA307] uppercase tracking-wider mb-1.5">
                      About (optional)
                    </label>
                    <input
                      type="text"
                      value={about}
                      onChange={(e) => setAbout(e.target.value)}
                      placeholder="Hey there! I am using ChatWave."
                      maxLength={255}
                      className="input-3d w-full px-3.5 py-2.5 rounded-xl bg-[#faf2ea] dark:bg-[#03071E] text-[#03071E] dark:text-[#fff8ef] placeholder-[#9c7d76] dark:placeholder-[#877474] border border-transparent focus:border-[#E85D04] dark:focus:border-[#FAA307] focus:bg-white dark:focus:bg-[#14071a] outline-none text-sm transition"
                    />
                  </div>
                )}

                <div className="pt-1 pb-1">
                  <button
                    type="submit"
                    disabled={submitting}
                    className="btn-3d w-full py-3 px-4 rounded-xl disabled:opacity-60 text-white font-extrabold text-sm flex items-center justify-center gap-2 cursor-pointer"
                  >
                    {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
                    {mode === 'login' ? 'Sign In to ChatWave' : 'Create Account'}
                  </button>
                </div>

                <div className="pt-1 text-center">
                  <a
                    href="/ChatWave-App.apk"
                    download="ChatWave-App.apk"
                    className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#fff3dc] hover:bg-[#ffe5b5] dark:bg-[#190820] dark:hover:bg-[#2a0c2f] border border-[#F48C06]/35 text-xs font-extrabold text-[#9D0208] dark:text-[#FFBA08] transition"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Download Android App (.apk)
                  </a>
                </div>
              </form>
            </div>

            {/* Creator badge visible below card on mobile & tablet */}
            <div className="mt-6 flex justify-center lg:hidden">
              <CreatorBadge variant="card" />
            </div>
          </div>
        </div>
      </div>

      <AdminModal open={adminOpen} onClose={() => setAdminOpen(false)} />
    </div>
  );
}
