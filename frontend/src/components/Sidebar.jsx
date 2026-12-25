import { useMemo, useState } from 'react';
import {
  Bot,
  Check,
  CheckCheck,
  FileText,
  Film,
  Image,
  Loader2,
  LogOut,
  MessageCircle,
  MessageSquarePlus,
  Mic,
  Moon,
  Search,
  Sparkles,
  Sun,
  Users,
  Video,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { formatSidebarTime } from '../utils/formatters';
import Avatar from './Avatar';
import CreatorBadge from './CreatorBadge';
import ProfileDrawer from './ProfileDrawer';
import NewChatDrawer from './NewChatDrawer';
import NewGroupDrawer from './NewGroupDrawer';
import AdminModal from './AdminModal';

export default function Sidebar({
  conversations,
  loadingConversations,
  conversationsError,
  onRetryConversations,
  activeConversationId,
  onSelectConversation,
  onStartConversation,
  onStartAiChat,
  onCreateGroup,
  onlineUserIds,
  aiTypingConvIds,
  activeGroupCalls,
}) {
  const { user, logout } = useAuth();
  const { isDark, toggleTheme } = useTheme();

  const [searchQuery, setSearchQuery] = useState('');
  const [startingAi, setStartingAi] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [newChatOpen, setNewChatOpen] = useState(false);
  const [newGroupOpen, setNewGroupOpen] = useState(false);
  const [adminOpen, setAdminOpen] = useState(false);

  const filteredConversations = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return conversations;
    return conversations.filter((conv) => {
      const title = conv.is_group
        ? conv.group_name?.toLowerCase() || ''
        : conv.partner?.name?.toLowerCase() || '';
      const email = conv.is_group ? '' : conv.partner?.email?.toLowerCase() || '';
      const preview = conv.last_message?.content?.toLowerCase() || '';
      return title.includes(q) || email.includes(q) || preview.includes(q);
    });
  }, [conversations, searchQuery]);

  const handleOpenAi = async () => {
    if (!onStartAiChat || startingAi) return;
    setStartingAi(true);
    try {
      await onStartAiChat();
    } finally {
      setStartingAi(false);
    }
  };

  return (
    <aside className="relative w-full md:w-[350px] lg:w-[390px] h-full flex flex-col home-bg border-r border-[#eddcc9] dark:border-[#1e3a5f]/60 shrink-0">
      {/* 3D Top Toolbar */}
      <header className="h-[64px] px-4 bg-[#fffaf4]/90 dark:bg-[#060d1f]/80 backdrop-blur-md border-b border-[#eddcc9] dark:border-[#1e3a5f]/50 shadow-[0_2px_8px_rgba(0,0,0,0.2),inset_0_1px_0_rgba(255,255,255,0.6)] dark:shadow-[0_2px_10px_rgba(0,0,0,0.45),inset_0_1px_0_rgba(56,189,248,0.12)] flex items-center justify-between shrink-0">
        <button
          type="button"
          onClick={() => setProfileOpen(true)}
          title="View & edit profile"
          className="flex items-center gap-3 min-w-0 group cursor-pointer"
        >
          <Avatar name={user?.name} seed={user?.email} src={user?.avatar_url} size="sm" online />
          <div className="text-left min-w-0">
            <div className="flex items-center gap-1.5">
              <span className="text-sm font-bold text-[#03071E] dark:text-[#fff8ef] truncate group-hover:text-[#DC2F02] dark:group-hover:text-[#FFBA08] transition">
                {user?.name}
              </span>
            </div>
            <p className="text-[11px] text-[#7a5850] dark:text-[#c7aba3] truncate max-w-[125px]">
              {user?.about || 'Hey there! I am using ChatWave.'}
            </p>
          </div>
        </button>

        <div className="flex items-center gap-1.5 text-[#6A040F] dark:text-[#FAA307]">
          <button
            type="button"
            onClick={handleOpenAi}
            disabled={startingAi}
            title="Talk with Pranay's AI"
            aria-label="Talk with Pranay's AI"
            className="px-2 py-1.5 rounded-xl bg-gradient-to-r from-[#38bdf8] to-[#6366f1] text-white text-[11px] font-extrabold inline-flex items-center gap-1 shadow-[0_2px_8px_rgba(56,189,248,0.4),inset_0_1px_0_rgba(255,255,255,0.45)] hover:brightness-110 transition cursor-pointer disabled:opacity-60"
          >
            {startingAi ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Bot className="w-3.5 h-3.5" />}
            <span>AI</span>
          </button>

          <button
            type="button"
            onClick={() => setNewGroupOpen(true)}
            title="New group chat"
            aria-label="New group chat"
            className="p-2 rounded-xl bg-white/85 dark:bg-[#370617] hover:bg-[#E85D04] hover:text-white dark:hover:bg-[#E85D04] dark:hover:text-white shadow-[0_2px_6px_rgba(55,6,23,0.1),inset_0_1px_0_rgba(255,255,255,0.9)] dark:shadow-[0_2px_6px_rgba(0,0,0,0.45),inset_0_1px_0_rgba(255,186,8,0.15)] transition cursor-pointer"
          >
            <Users className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={() => setNewChatOpen(true)}
            title="New chat (search by name)"
            aria-label="New chat"
            className="p-2 rounded-xl bg-white/85 dark:bg-[#370617] hover:bg-[#E85D04] hover:text-white dark:hover:bg-[#E85D04] dark:hover:text-white shadow-[0_2px_6px_rgba(55,6,23,0.1),inset_0_1px_0_rgba(255,255,255,0.9)] dark:shadow-[0_2px_6px_rgba(0,0,0,0.45),inset_0_1px_0_rgba(255,186,8,0.15)] transition cursor-pointer"
          >
            <MessageSquarePlus className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={toggleTheme}
            title={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
            aria-label="Toggle dark mode"
            className="p-2 rounded-xl bg-white/85 dark:bg-[#370617] hover:bg-white dark:hover:bg-[#6A040F] shadow-[0_2px_6px_rgba(55,6,23,0.1),inset_0_1px_0_rgba(255,255,255,0.9)] dark:shadow-[0_2px_6px_rgba(0,0,0,0.45),inset_0_1px_0_rgba(255,186,8,0.15)] transition cursor-pointer"
          >
            {isDark ? <Sun className="w-4 h-4 text-[#FFBA08]" /> : <Moon className="w-4 h-4" />}
          </button>

          <button
            type="button"
            onClick={logout}
            title="Log out"
            aria-label="Log out"
            className="p-2 rounded-xl bg-white/85 dark:bg-[#370617] hover:bg-[#D00000] hover:text-white dark:hover:bg-[#D00000] dark:hover:text-white shadow-[0_2px_6px_rgba(55,6,23,0.1),inset_0_1px_0_rgba(255,255,255,0.9)] dark:shadow-[0_2px_6px_rgba(0,0,0,0.45),inset_0_1px_0_rgba(255,186,8,0.15)] transition cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </header>

      {/* Persistent 3D Creator Banner Always Visible Above Chats */}
      <CreatorBadge variant="banner" onAdminClick={() => setAdminOpen(true)} />

      {/* 3D Recessed Search Bar */}
      <div className="px-2.5 py-2 space-y-2 shrink-0">
        <div className="input-3d relative flex items-center bg-white/90 dark:bg-[#071126]/80 backdrop-blur-md rounded-xl px-3.5 py-1.5 border border-[#e7d4c0] dark:border-[#1e3a5f]/70 focus-within:border-[#E85D04] dark:focus-within:border-[#38bdf8] focus-within:bg-white dark:focus-within:bg-[#0a1733] transition">
          <Search className="w-4 h-4 text-[#9D0208] dark:text-[#F48C06] shrink-0" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search chats or groups"
            className="w-full bg-transparent pl-3 pr-7 py-1 text-sm text-[#03071E] dark:text-[#fff8ef] placeholder-[#8e6f68] dark:placeholder-[#9e8480] outline-none"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              aria-label="Clear conversation search"
              className="text-[#9D0208] hover:text-[#DC2F02] dark:text-[#FAA307] cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        <button
          type="button"
          onClick={handleOpenAi}
          disabled={startingAi}
          className="w-full px-3 py-2 rounded-xl bg-gradient-to-r from-[#0ea5e9]/90 via-[#6366f1]/90 to-[#E85D04]/90 hover:brightness-110 text-white shadow-[0_4px_14px_rgba(56,189,248,0.28),inset_0_1px_0_rgba(255,255,255,0.4)] flex items-center justify-between gap-2 transition cursor-pointer disabled:opacity-60"
        >
          <span className="flex items-center gap-2 text-xs font-extrabold tracking-wide">
            {startingAi ? <Loader2 className="w-4 h-4 animate-spin" /> : <Bot className="w-4 h-4" />}
            Talk with Pranay&apos;s AI
          </span>
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-white/20 text-[10px] font-bold">
            <Sparkles className="w-3 h-3" />
            Ask Anything
          </span>
        </button>
      </div>

      {/* 3D Conversation Card List */}
      <div className="flex-1 overflow-y-auto px-2 pb-2 space-y-1.5">
        {loadingConversations ? (
          <div className="flex flex-col items-center justify-center py-16 text-white/90 gap-2 text-sm">
            <Loader2 className="w-6 h-6 animate-spin text-[#38bdf8]" />
            <span>Loading conversations...</span>
          </div>
        ) : conversationsError ? (
          <div className="mx-2 my-6 p-6 rounded-2xl bg-white/90 dark:bg-[#071126]/85 backdrop-blur-md text-center shadow-lg">
            <p className="text-sm text-[#D00000] dark:text-[#FFBA08] mb-3">{conversationsError}</p>
            <button
              type="button"
              onClick={onRetryConversations}
              className="btn-3d px-4 py-1.5 rounded-xl text-white text-xs font-bold cursor-pointer"
            >
              Retry
            </button>
          </div>
        ) : filteredConversations.length === 0 ? (
          <div className="mx-2 my-10 px-6 py-10 rounded-2xl bg-white/85 dark:bg-[#071126]/80 backdrop-blur-md border border-white/40 dark:border-[#1e3a5f]/60 shadow-xl text-center">
            <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-[#FFBA08] via-[#E85D04] to-[#9D0208] text-white flex items-center justify-center mx-auto mb-3.5 shadow-[0_10px_22px_rgba(220,47,2,0.35),inset_0_1px_1px_rgba(255,255,255,0.5)]">
              <MessageCircle className="w-8 h-8" />
            </div>
            <p className="text-sm font-bold text-[#03071E] dark:text-[#fff8ef]">
              {searchQuery.trim() ? 'No matching conversations' : 'No chats yet'}
            </p>
            <p className="text-xs text-[#7a5850] dark:text-[#cbb5ad] mt-1 mb-5">
              {searchQuery.trim()
                ? 'Try another search or start a new chat or group.'
                : 'Start a 1-to-1 chat or create a group with registered users.'}
            </p>
            <div className="flex flex-wrap items-center justify-center gap-2">
              <button
                type="button"
                onClick={() => setNewChatOpen(true)}
                className="btn-3d px-4 py-2 rounded-full text-white text-xs font-bold cursor-pointer"
              >
                New Chat
              </button>
              <button
                type="button"
                onClick={() => setNewGroupOpen(true)}
                className="px-4 py-2 rounded-full bg-white dark:bg-[#370617] text-[#DC2F02] dark:text-[#FFBA08] border border-[#E85D04]/40 text-xs font-bold shadow-sm hover:brightness-95 transition cursor-pointer"
              >
                New Group
              </button>
            </div>
          </div>
        ) : (
          <ul className="space-y-1.5">
            {filteredConversations.map((conv) => {
              const isActive = conv.id === activeConversationId;
              const isGroup = Boolean(conv.is_group);
              const partner = conv.partner;
              const isAi = !isGroup && partner?.email === 'ai@chatwave.bot';
              const isOnline = !isGroup && (isAi || onlineUserIds.has(partner?.id));
              const isAiTyping = Boolean(aiTypingConvIds?.has(Number(conv.id)));
              const lastMsg = conv.last_message;
              const isOwnLastMsg = lastMsg && Number(lastMsg.sender_id) === Number(user?.id);
              const unreadCount = Number(conv.unread_count || 0);
              const title = isGroup ? conv.group_name : partner?.name || 'Unknown User';

              let previewText = isGroup
                ? `${conv.members?.length || 2} members`
                : 'Started a conversation';
              if (isAiTyping) {
                previewText = "Pranay's AI is typing...";
              } else if (lastMsg) {
                const rawPreview =
                  lastMsg.message_type === 'gif'
                    ? lastMsg.content
                      ? `GIF: ${lastMsg.content}`
                      : 'GIF'
                    : lastMsg.message_type === 'image'
                      ? lastMsg.content || 'Photo'
                      : lastMsg.message_type === 'video'
                        ? lastMsg.content || 'Video'
                        : lastMsg.message_type === 'audio'
                          ? lastMsg.content || 'Voice note'
                          : lastMsg.message_type === 'file'
                            ? lastMsg.content || 'Document'
                            : lastMsg.content;
                if (isGroup && !isOwnLastMsg && lastMsg.sender_name) {
                  previewText = `${lastMsg.sender_name}: ${rawPreview}`;
                } else {
                  previewText = rawPreview;
                }
              }

              const handleOpenAi = async () => {
    if (!onStartAiChat || startingAi) return;
    setStartingAi(true);
    try {
      await onStartAiChat();
    } finally {
      setStartingAi(false);
    }
  };

  return (
                <li key={conv.id}>
                  <button
                    type="button"
                    onClick={() => onSelectConversation(conv)}
                    className={`relative w-full px-3 py-2.5 rounded-2xl flex items-center gap-3 transition-all text-left cursor-pointer backdrop-blur-md ${
                      isActive
                        ? 'bg-gradient-to-r from-[#fff8ec]/95 to-[#ffe7c7]/95 dark:from-[#370617]/90 dark:to-[#6A040F]/85 border border-[#E85D04]/60 dark:border-[#FAA307]/55 shadow-[0_8px_18px_-6px_rgba(232,93,4,0.35),inset_0_1px_0_rgba(255,255,255,0.9)] dark:shadow-[0_10px_22px_-6px_rgba(0,0,0,0.6),inset_0_1px_0_rgba(255,186,8,0.2)] -translate-y-0.5'
                        : 'bg-white/85 dark:bg-[#081226]/75 border border-white/50 dark:border-[#1e3a5f]/50 hover:bg-white/95 dark:hover:bg-[#0d1b36]/85 hover:-translate-y-0.5 shadow-[0_2px_6px_rgba(0,0,0,0.12),inset_0_1px_0_rgba(255,255,255,0.85)] dark:shadow-[0_3px_10px_rgba(0,0,0,0.45),inset_0_1px_0_rgba(56,189,248,0.1)]'
                    }`}
                  >
                    {isActive && (
                      <span className="absolute left-0 top-2.5 bottom-2.5 w-1.5 rounded-r-full bg-gradient-to-b from-[#FFBA08] via-[#E85D04] to-[#DC2F02] shadow-[0_0_8px_rgba(232,93,4,0.65)]" />
                    )}

                    <Avatar
                      name={title}
                      seed={isGroup ? `group:${conv.id}` : partner?.email}
                      src={isGroup ? null : partner?.avatar_url}
                      isGroup={isGroup}
                      isAi={isAi}
                      size="md"
                      online={isOnline}
                    />

                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <h3 className="text-[15px] font-bold text-[#03071E] dark:text-[#fff8ef] truncate">
                            {title}
                          </h3>
                          {isGroup && (
                            <span className="px-1.5 py-0.5 rounded-md bg-[#fff1d2] dark:bg-[#370617] text-[9px] font-extrabold uppercase tracking-wider text-[#DC2F02] dark:text-[#FFBA08] shrink-0">
                              Group
                            </span>
                          )}
                          {isGroup && activeGroupCalls?.[conv.id]?.active && (
                            <span className="px-1.5 py-0.5 rounded-md bg-[#25d366] text-[9px] font-extrabold uppercase tracking-wider text-white animate-pulse shrink-0">
                              Live Call
                            </span>
                          )}
                          {isAi && (
                            <span className="px-1.5 py-0.5 rounded-md bg-sky-100 dark:bg-sky-950 text-[9px] font-extrabold uppercase tracking-wider text-sky-700 dark:text-sky-300 shrink-0">
                              AI
                            </span>
                          )}
                        </div>
                        <span
                          className={`text-[11px] shrink-0 ${
                            unreadCount > 0
                              ? 'text-[#DC2F02] dark:text-[#FFBA08] font-bold'
                              : 'text-[#84625a] dark:text-[#a8908b]'
                          }`}
                        >
                          {formatSidebarTime(lastMsg?.created_at || conv.updated_at)}
                        </span>
                      </div>

                      <div className="flex items-center justify-between gap-2 mt-0.5">
                        <div className="flex items-center gap-1 min-w-0 text-[13px] text-[#73554e] dark:text-[#cbb5ad]">
                          {isOwnLastMsg && (
                            <span className="shrink-0">
                              {lastMsg.status === 'read' ? (
                                <CheckCheck className="w-4 h-4 text-[#0284c7] dark:text-[#FFBA08]" />
                              ) : (
                                <Check className="w-4 h-4 text-[#9c7d76]" />
                              )}
                            </span>
                          )}
                          {lastMsg?.message_type === 'gif' && (
                            <Film className="w-3.5 h-3.5 text-[#E85D04] dark:text-[#FFBA08] shrink-0" />
                          )}
                          {lastMsg?.message_type === 'image' && (
                            <Image className="w-3.5 h-3.5 text-[#E85D04] dark:text-[#FFBA08] shrink-0" />
                          )}
                          {lastMsg?.message_type === 'video' && (
                            <Video className="w-3.5 h-3.5 text-[#E85D04] dark:text-[#FFBA08] shrink-0" />
                          )}
                          {lastMsg?.message_type === 'audio' && (
                            <Mic className="w-3.5 h-3.5 text-[#E85D04] dark:text-[#FFBA08] shrink-0" />
                          )}
                          {lastMsg?.message_type === 'file' && (
                            <FileText className="w-3.5 h-3.5 text-[#E85D04] dark:text-[#FFBA08] shrink-0" />
                          )}
                          <span className="truncate">{previewText}</span>
                        </div>

                        {unreadCount > 0 && (
                          <span className="min-w-[22px] h-5 px-1.5 rounded-full bg-gradient-to-b from-[#FFBA08] via-[#F48C06] to-[#DC2F02] text-white text-[11px] font-extrabold flex items-center justify-center shrink-0 shadow-[0_3px_8px_rgba(232,93,4,0.45),inset_0_1px_0_rgba(255,255,255,0.5)]">
                            {unreadCount > 99 ? '99+' : unreadCount}
                          </span>
                        )}
                      </div>
                    </div>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      {/* Drawers */}
      <ProfileDrawer open={profileOpen} onClose={() => setProfileOpen(false)} />
      <NewChatDrawer
        open={newChatOpen}
        onClose={() => setNewChatOpen(false)}
        onSelectUser={onStartConversation}
        onlineUserIds={onlineUserIds}
      />
      <NewGroupDrawer
        open={newGroupOpen}
        onClose={() => setNewGroupOpen(false)}
        onCreateGroup={onCreateGroup}
        onlineUserIds={onlineUserIds}
      />
      <AdminModal open={adminOpen} onClose={() => setAdminOpen(false)} />
    </aside>
  );
}
