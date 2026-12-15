import { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  Bot,
  Check,
  CheckCheck,
  Film,
  Info,
  Loader2,
  Lock,
  MessageCircle,
  Phone,
  SendHorizontal,
  Sparkles,
  Video,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import {
  formatDayLabel,
  formatLastSeen,
  formatMessageTime,
  getDayKey,
} from '../utils/formatters';
import Avatar from './Avatar';
import CreatorBadge from './CreatorBadge';
import GroupInfoDrawer from './GroupInfoDrawer';
import GifPicker from './GifPicker';
import { ScreenWatermark } from './ScreenSecurityGuard';

export default function ChatWindow({
  conversation,
  messages,
  loadingMessages,
  messagesError,
  onRetryMessages,
  onSendMessage,
  onAddGroupMembers,
  onStartAiChat,
  onStartCall,
  onStartGroupCall,
  onJoinGroupCall,
  activeGroupCallState,
  onBack,
  onlineUserIds,
  isAiTyping,
  aiError,
}) {
  const { user } = useAuth();
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState('');
  const [groupInfoOpen, setGroupInfoOpen] = useState(false);
  const [gifPickerOpen, setGifPickerOpen] = useState(false);

  const bottomRef = useRef(null);
  const inputRef = useRef(null);

  useEffect(() => {
    setDraft('');
    setSendError('');
    setGroupInfoOpen(false);
    setGifPickerOpen(false);
    if (conversation) {
      inputRef.current?.focus();
    }
  }, [conversation?.id]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, conversation?.id, isAiTyping]);

  if (!conversation) {
    return (
      <section className="relative flex-1 h-full hidden md:flex flex-col items-center justify-center home-bg border-b-[6px] border-[#E85D04] px-8 text-center overflow-hidden">
        {/* 3D Floating Decorative Orbs */}
        <div className="pointer-events-none absolute top-14 left-16 w-28 h-28 rounded-full orb-3d opacity-35" />
        <div className="pointer-events-none absolute bottom-16 right-20 w-36 h-36 rounded-full orb-3d opacity-30" />

        <div className="relative z-10 flex flex-col items-center max-w-lg bg-white/85 dark:bg-[#03071E]/75 backdrop-blur-md p-8 rounded-3xl border border-white/30 dark:border-[#6A040F] shadow-2xl">
          <div className="perspective-card w-24 h-24 rounded-3xl bg-gradient-to-br from-[#FFBA08] via-[#E85D04] to-[#9D0208] flex items-center justify-center mb-6 shadow-[0_18px_36px_-8px_rgba(220,47,2,0.5),0_6px_0_#6A040F,inset_0_2px_2px_rgba(255,255,255,0.55)]">
            <MessageCircle className="w-11 h-11 text-white drop-shadow-md" />
          </div>

          <h2 className="text-3xl font-extrabold tracking-tight text-[#03071E] dark:text-[#fff8ef] mb-2.5">
            Welcome to ChatWave
          </h2>
          <p className="text-sm text-[#6b4d46] dark:text-[#d5beb6] leading-relaxed mb-6">
            Send and receive 1-to-1, group, GIF, or AI messages in real time. Select a conversation or start chatting with Pranay&apos;s AI.
          </p>

          <button
            type="button"
            onClick={() => onStartAiChat?.()}
            className="mb-6 px-5 py-2.5 rounded-2xl bg-gradient-to-r from-[#0ea5e9] via-[#6366f1] to-[#E85D04] text-white text-sm font-extrabold inline-flex items-center gap-2 shadow-[0_8px_20px_rgba(56,189,248,0.35),inset_0_1px_0_rgba(255,255,255,0.45)] hover:brightness-110 transition cursor-pointer"
          >
            <Bot className="w-4 h-4" />
            <span>Talk with Pranay&apos;s AI</span>
            <Sparkles className="w-4 h-4" />
          </button>

          <CreatorBadge variant="card" />

          <div className="mt-8 px-4 py-1.5 rounded-full bg-white/80 dark:bg-[#03071E]/80 border border-[#F48C06]/25 dark:border-[#6A040F] shadow-sm flex items-center gap-1.5 text-xs font-medium text-[#6A040F] dark:text-[#FAA307]">
            <Lock className="w-3.5 h-3.5 text-[#E85D04] dark:text-[#FFBA08]" />
            <span>Secured with JWT authentication &amp; MySQL persistence</span>
          </div>
        </div>
      </section>
    );
  }

  const isGroup = Boolean(conversation.is_group);
  const partner = conversation.partner;
  const isAi = !isGroup && partner?.email === 'ai@chatwave.bot';
  const members = conversation.members || [];
  const isOnline = !isGroup && (isAi || onlineUserIds.has(partner?.id));

  const onlineMemberCount = isGroup
    ? members.filter((m) => Number(m.id) === Number(user?.id) || onlineUserIds.has(m.id)).length
    : 0;

  const headerTitle = isGroup ? conversation.group_name : partner?.name || 'Unknown User';

  const handleSubmit = async (e) => {
    e?.preventDefault();
    const content = draft.trim();
    if (!content || sending) return;

    setSending(true);
    setSendError('');
    try {
      await onSendMessage(conversation.id, { content, message_type: 'text' });
      setDraft('');
      inputRef.current?.focus();
    } catch (err) {
      setSendError(err?.message || 'Failed to send message.');
    } finally {
      setSending(false);
    }
  };

  const handleSendGif = async (mediaUrl) => {
    if (!mediaUrl || sending) return;
    setSending(true);
    setSendError('');
    try {
      const caption = draft.trim();
      await onSendMessage(conversation.id, {
        content: caption,
        message_type: 'gif',
        media_url: mediaUrl,
      });
      setDraft('');
      setGifPickerOpen(false);
      inputRef.current?.focus();
    } catch (err) {
      setSendError(err?.message || 'Failed to send GIF.');
    } finally {
      setSending(false);
    }
  };

  const handleKeyDown = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSubmit();
    }
  };

  return (
    <section className="flex-1 h-full flex flex-col min-w-0 bg-[#f6ede4] dark:bg-[#03071E]">
      {/* 3D Chat Header */}
      <header className="h-[64px] px-3 sm:px-5 bg-gradient-to-b from-[#fffaf4] to-[#f4e5d5] dark:from-[#1b0820] dark:to-[#0d0a24] border-b border-[#eddcc9] dark:border-[#370617] shadow-[0_2px_8px_rgba(55,6,23,0.08),inset_0_1px_0_rgba(255,255,255,0.85)] dark:shadow-[0_2px_10px_rgba(0,0,0,0.45),inset_0_1px_0_rgba(255,186,8,0.1)] flex items-center justify-between shrink-0 z-10">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onBack}
            aria-label="Back to conversations"
            className="md:hidden p-1.5 -ml-1 rounded-xl bg-white/80 dark:bg-[#370617] text-[#6A040F] dark:text-[#FFBA08] shadow-sm cursor-pointer"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>

          <button
            type="button"
            onClick={() => isGroup && setGroupInfoOpen(true)}
            className={`flex items-center gap-3 min-w-0 text-left ${
              isGroup ? 'cursor-pointer group' : 'cursor-default'
            }`}
          >
            <Avatar
              name={headerTitle}
              seed={isGroup ? `group:${conversation.id}` : partner?.email}
              src={isGroup ? null : partner?.avatar_url}
              isGroup={isGroup}
              isAi={isAi}
              size="sm"
              online={isOnline}
            />

            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <h2 className="text-[15px] font-bold text-[#03071E] dark:text-[#fff8ef] truncate group-hover:text-[#DC2F02] dark:group-hover:text-[#FFBA08] transition">
                  {headerTitle}
                </h2>
                {isAi && (
                  <span className="px-1.5 py-0.5 rounded-md bg-sky-100 dark:bg-sky-950 text-[9px] font-extrabold uppercase tracking-wider text-sky-700 dark:text-sky-300 shrink-0">
                    AI Assistant
                  </span>
                )}
              </div>
              <p className="text-xs truncate">
                {isGroup ? (
                  <span className="text-[#7a5850] dark:text-[#cbb5ad]">
                    {members.length} members • {onlineMemberCount} online
                  </span>
                ) : isAi ? (
                  isAiTyping ? (
                    <span className="text-sky-600 dark:text-sky-400 font-bold">
                      thinking &amp; typing...
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1.5 text-sky-600 dark:text-sky-400 font-bold">
                      <span className="w-2 h-2 rounded-full bg-[#25d366] shadow-[0_0_6px_#25d366]" />
                      Always online • Ask me anything
                    </span>
                  )
                ) : isOnline ? (
                  <span className="inline-flex items-center gap-1.5 text-[#E85D04] dark:text-[#FFBA08] font-bold">
                    <span className="w-2 h-2 rounded-full bg-[#25d366] shadow-[0_0_6px_#25d366]" />
                    Online now
                  </span>
                ) : (
                  <span className="text-[#7a5850] dark:text-[#cbb5ad]">
                    {partner?.last_seen
                      ? formatLastSeen(partner.last_seen)
                      : partner?.about || 'offline'}
                  </span>
                )}
              </p>
            </div>
          </button>
        </div>

        {isGroup ? (
          <div className="flex items-center gap-1.5">
            {activeGroupCallState?.active ? (
              <button
                type="button"
                onClick={() => onJoinGroupCall?.(conversation, activeGroupCallState.callType)}
                className="px-3 py-1.5 rounded-full bg-[#25d366] hover:bg-[#1ea952] text-white text-xs font-extrabold inline-flex items-center gap-1.5 shadow-[0_3px_10px_rgba(37,211,102,0.45)] animate-pulse cursor-pointer"
              >
                <Video className="w-3.5 h-3.5" />
                <span>Join Call ({activeGroupCallState.participantCount})</span>
              </button>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => onStartGroupCall?.(conversation, 'audio')}
                  title="Start group voice call"
                  aria-label="Start group voice call"
                  className="p-2 rounded-xl bg-white/85 dark:bg-[#370617] text-[#DC2F02] dark:text-[#FFBA08] border border-[#E85D04]/30 shadow-sm hover:bg-[#E85D04] hover:text-white transition cursor-pointer"
                >
                  <Phone className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => onStartGroupCall?.(conversation, 'video')}
                  title="Start group video call"
                  aria-label="Start group video call"
                  className="p-2 rounded-xl bg-gradient-to-b from-[#FAA307] to-[#DC2F02] text-white shadow-[0_3px_8px_rgba(220,47,2,0.35),inset_0_1px_0_rgba(255,255,255,0.45)] hover:brightness-110 transition cursor-pointer"
                >
                  <Video className="w-4 h-4" />
                </button>
              </>
            )}

            <button
              type="button"
              onClick={() => setGroupInfoOpen(true)}
              title="Group info & add members"
              aria-label="Group info"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/85 dark:bg-[#370617] text-xs font-bold text-[#DC2F02] dark:text-[#FFBA08] border border-[#E85D04]/30 shadow-sm hover:brightness-95 transition cursor-pointer"
            >
              <Info className="w-4 h-4" />
              <span className="hidden sm:inline">Group Info</span>
            </button>
          </div>
        ) : (
          <div className="flex items-center gap-2">
            {!isAi && (
              <>
                <button
                  type="button"
                  onClick={() => onStartCall?.(conversation, 'audio')}
                  title={isOnline ? 'Start voice call' : 'Voice call (user offline)'}
                  aria-label="Voice call"
                  className="p-2 rounded-xl bg-white/85 dark:bg-[#370617] text-[#DC2F02] dark:text-[#FFBA08] border border-[#E85D04]/30 shadow-sm hover:bg-[#E85D04] hover:text-white dark:hover:bg-[#E85D04] dark:hover:text-white transition cursor-pointer"
                >
                  <Phone className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => onStartCall?.(conversation, 'video')}
                  title={isOnline ? 'Start video call' : 'Video call (user offline)'}
                  aria-label="Video call"
                  className="p-2 rounded-xl bg-gradient-to-b from-[#FAA307] to-[#DC2F02] text-white shadow-[0_3px_8px_rgba(220,47,2,0.35),inset_0_1px_0_rgba(255,255,255,0.45)] hover:brightness-110 transition cursor-pointer"
                >
                  <Video className="w-4 h-4" />
                </button>
              </>
            )}

            {partner?.about && (
              <p className="hidden lg:block text-xs font-medium text-[#6A040F] dark:text-[#FAA307] max-w-[220px] truncate bg-white/80 dark:bg-[#370617]/70 px-3.5 py-1.5 rounded-full shadow-[0_2px_6px_rgba(55,6,23,0.06),inset_0_1px_0_rgba(255,255,255,0.9)] dark:shadow-sm">
                {partner.about}
              </p>
            )}
          </div>
        )}
      </header>

      {/* Messages Area */}
      <div className="relative flex-1 overflow-y-auto chat-wallpaper px-3 sm:px-6 md:px-10 py-4">
        <ScreenWatermark user={user} />
        {loadingMessages ? (
          <div className="h-full flex flex-col items-center justify-center gap-2 text-sm text-[#7a5850] dark:text-[#cbb5ad]">
            <Loader2 className="w-6 h-6 animate-spin text-[#E85D04]" />
            <span>Loading messages...</span>
          </div>
        ) : messagesError ? (
          <div className="h-full flex flex-col items-center justify-center text-center">
            <p className="text-sm text-[#D00000] dark:text-[#FFBA08] mb-3">{messagesError}</p>
            <button
              type="button"
              onClick={onRetryMessages}
              className="btn-3d px-4 py-1.5 rounded-xl text-white text-xs font-bold cursor-pointer"
            >
              Retry
            </button>
          </div>
        ) : messages.length === 0 ? (
          <div className="h-full flex items-center justify-center">
            <div className="card-3d bg-white/95 dark:bg-[#111330]/95 backdrop-blur-sm px-6 py-4 rounded-2xl text-center max-w-xs border border-[#F48C06]/25 dark:border-[#6A040F]">
              <p className="text-sm font-bold text-[#03071E] dark:text-[#fff8ef]">
                {isGroup ? `Welcome to ${headerTitle}!` : `Say hello to ${headerTitle}!`}
              </p>
              <p className="text-xs text-[#7a5850] dark:text-[#cbb5ad] mt-1">
                Messages are saved to MySQL and delivered instantly.
              </p>
            </div>
          </div>
        ) : (
          <div className="space-y-2">
            {messages.map((msg, index) => {
              const isOwn = Number(msg.sender_id) === Number(user?.id);
              const prevMsg = index > 0 ? messages[index - 1] : null;
              const showDateDivider =
                !prevMsg || getDayKey(prevMsg.created_at) !== getDayKey(msg.created_at);
              const showSenderLabel =
                isGroup &&
                !isOwn &&
                (!prevMsg ||
                  showDateDivider ||
                  Number(prevMsg.sender_id) !== Number(msg.sender_id));

              return (
                <div key={msg.id}>
                  {showDateDivider && (
                    <div className="flex justify-center my-3.5">
                      <span className="px-4 py-1 rounded-full bg-white/95 dark:bg-[#370617] text-[#6A040F] dark:text-[#FFBA08] text-[11px] font-bold shadow-[0_3px_8px_rgba(55,6,23,0.1),inset_0_1px_0_rgba(255,255,255,0.9)] dark:shadow-[0_3px_8px_rgba(0,0,0,0.45)] uppercase tracking-wide">
                        {formatDayLabel(msg.created_at)}
                      </span>
                    </div>
                  )}

                  <div className={`flex ${isOwn ? 'justify-end' : 'justify-start'}`}>
                    <div
                      className={`relative max-w-[82%] sm:max-w-[70%] px-3.5 py-2 rounded-2xl text-[14.2px] leading-snug break-words ${
                        isOwn
                          ? 'bubble-3d-own text-[#03071E] dark:text-[#fff8ef] rounded-tr-none'
                          : 'bubble-3d-other text-[#03071E] dark:text-[#fff8ef] rounded-tl-none'
                      }`}
                    >
                      {showSenderLabel && (
                        <p className="text-[11px] font-extrabold text-[#DC2F02] dark:text-[#FFBA08] mb-1">
                          {msg.sender_name || 'Member'}
                        </p>
                      )}
                      {msg.message_type === 'gif' && msg.media_url ? (
                        <div className="space-y-1.5">
                          <img
                            src={msg.media_url}
                            alt={msg.content || 'Animated GIF'}
                            loading="lazy"
                            draggable={false}
                            className="rounded-xl max-w-[230px] sm:max-w-[270px] max-h-[260px] w-full object-cover bg-black/15 shadow-sm"
                          />
                          {msg.content && (
                            <p className="whitespace-pre-wrap pt-0.5">{msg.content}</p>
                          )}
                        </div>
                      ) : (
                        <span className="whitespace-pre-wrap">{msg.content}</span>
                      )}
                      <span
                        className={`inline-flex items-center gap-1 float-right ml-2.5 mt-1.5 text-[11px] select-none ${
                          isOwn
                            ? 'text-[#7f4b28] dark:text-[#ffd7a3]'
                            : 'text-[#84625a] dark:text-[#b29d97]'
                        }`}
                      >
                        <span>{formatMessageTime(msg.created_at)}</span>
                        {isOwn &&
                          (msg.status === 'read' ? (
                            <CheckCheck className="w-3.5 h-3.5 text-[#0284c7] dark:text-[#FFBA08]" />
                          ) : (
                            <Check className="w-3.5 h-3.5 text-[#7f4b28] dark:text-[#ffd7a3]" />
                          ))}
                      </span>
                    </div>
                  </div>
                </div>
              );
            })}
            {isAiTyping && (
              <div className="flex justify-start">
                <div className="bubble-3d-other px-4 py-2.5 rounded-2xl rounded-tl-none inline-flex items-center gap-2 text-xs font-bold text-[#03071E] dark:text-[#FFBA08]">
                  <Bot className="w-4 h-4 text-sky-500 animate-bounce" />
                  <span>Pranay&apos;s AI is typing...</span>
                </div>
              </div>
            )}
            <div ref={bottomRef} />
          </div>
        )}
      </div>

      {/* Send / AI error banner */}
      {(sendError || aiError) && (
        <div className="px-4 py-1.5 bg-red-50 dark:bg-[#370617] border-t border-[#D00000]/40 text-xs text-[#9D0208] dark:text-[#FFBA08] flex items-center justify-between">
          <span>{sendError || aiError}</span>
          {sendError && (
            <button
              type="button"
              onClick={() => setSendError('')}
              className="font-semibold underline cursor-pointer"
            >
              Dismiss
            </button>
          )}
        </div>
      )}

      {/* GIF Picker Panel */}
      <GifPicker
        open={gifPickerOpen}
        onClose={() => setGifPickerOpen(false)}
        onSendGif={handleSendGif}
        sending={sending}
      />

      {/* 3D Message Input Bar */}
      <form
        onSubmit={handleSubmit}
        className="px-3 sm:px-4 py-3 bg-gradient-to-b from-[#fffaf4] to-[#f4e5d5] dark:from-[#1b0820] dark:to-[#0d0a24] border-t border-[#eddcc9] dark:border-[#370617] flex items-end gap-2 shrink-0"
      >
        <button
          type="button"
          onClick={() => setGifPickerOpen((prev) => !prev)}
          title="Send a GIF"
          aria-label="Toggle GIF picker"
          className={`h-11 px-3 rounded-2xl font-extrabold text-xs inline-flex items-center gap-1 transition shrink-0 cursor-pointer border ${
            gifPickerOpen
              ? 'bg-[#E85D04] text-white border-[#E85D04] shadow-sm'
              : 'bg-white dark:bg-[#03071E] text-[#DC2F02] dark:text-[#FFBA08] border-[#e7d4c0] dark:border-[#370617] hover:border-[#E85D04]'
          }`}
        >
          <Film className="w-4 h-4" />
          <span>GIF</span>
        </button>

        <textarea
          ref={inputRef}
          rows={1}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder={
            isAi
              ? "Ask Pranay's AI anything..."
              : isGroup
                ? `Message ${headerTitle}...`
                : 'Type a message...'
          }
          className="input-3d flex-1 resize-none max-h-32 px-4 py-2.5 rounded-2xl bg-white dark:bg-[#03071E] text-sm text-[#03071E] dark:text-[#fff8ef] placeholder-[#8e6f68] dark:placeholder-[#9e8480] border border-[#e7d4c0] dark:border-[#370617] focus:border-[#E85D04] dark:focus:border-[#FAA307] outline-none leading-5 transition"
        />

        <button
          type="submit"
          disabled={!draft.trim() || sending}
          aria-label="Send message"
          className="btn-3d w-11 h-11 rounded-2xl disabled:opacity-45 disabled:shadow-none disabled:cursor-not-allowed text-white flex items-center justify-center shrink-0 cursor-pointer"
        >
          {sending ? (
            <Loader2 className="w-4 h-4 animate-spin" />
          ) : (
            <SendHorizontal className="w-5 h-5" />
          )}
        </button>
      </form>

      <GroupInfoDrawer
        open={groupInfoOpen}
        onClose={() => setGroupInfoOpen(false)}
        conversation={conversation}
        onlineUserIds={onlineUserIds}
        onAddMembers={onAddGroupMembers}
      />
    </section>
  );
}
