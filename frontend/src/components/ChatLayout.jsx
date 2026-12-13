import { useCallback, useEffect, useRef, useState } from 'react';
import apiClient, { getErrorMessage } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { connectSocket, disconnectSocket, getSocket } from '../socket/socket';
import { startRingtone, stopRingtone } from '../utils/callAudio';
import Sidebar from './Sidebar';
import ChatWindow from './ChatWindow';
import VideoCallModal from './VideoCallModal';

const ICE_SERVERS = [
  { urls: 'stun:stun.l.google.com:19302' },
  { urls: 'stun:stun1.l.google.com:19302' },
  { urls: 'stun:stun.cloudflare.com:3478' },
];

export default function ChatLayout() {
  const { user, token } = useAuth();

  const [conversations, setConversations] = useState([]);
  const [loadingConversations, setLoadingConversations] = useState(true);
  const [conversationsError, setConversationsError] = useState('');

  const [activeConversationId, setActiveConversationId] = useState(null);
  const [messagesByConv, setMessagesByConv] = useState({});
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [messagesError, setMessagesError] = useState('');

  const [onlineUserIds, setOnlineUserIds] = useState(() => new Set());
  const [aiTypingConvIds, setAiTypingConvIds] = useState(() => new Set());
  const [aiErrorByConv, setAiErrorByConv] = useState({});

  // WebRTC Call State
  const [callSession, setCallSession] = useState(null); // { status, callType, peer, conversationId, offer, notice }
  const [localStream, setLocalStream] = useState(null);
  const [remoteStream, setRemoteStream] = useState(null);
  const [isMuted, setIsMuted] = useState(false);
  const [isCameraOff, setIsCameraOff] = useState(false);

  const activeConvIdRef = useRef(activeConversationId);
  activeConvIdRef.current = activeConversationId;

  const userIdRef = useRef(user?.id);
  userIdRef.current = user?.id;

  const callSessionRef = useRef(callSession);
  callSessionRef.current = callSession;

  const peerConnectionRef = useRef(null);
  const localStreamRef = useRef(null);
  const pendingCandidatesRef = useRef([]);
  const endNoticeTimerRef = useRef(null);

  const cleanupCallMedia = useCallback(() => {
    stopRingtone();
    if (peerConnectionRef.current) {
      peerConnectionRef.current.onicecandidate = null;
      peerConnectionRef.current.ontrack = null;
      peerConnectionRef.current.onconnectionstatechange = null;
      peerConnectionRef.current.close();
      peerConnectionRef.current = null;
    }
    if (localStreamRef.current) {
      localStreamRef.current.getTracks().forEach((t) => t.stop());
      localStreamRef.current = null;
    }
    pendingCandidatesRef.current = [];
    setLocalStream(null);
    setRemoteStream(null);
    setIsMuted(false);
    setIsCameraOff(false);
  }, []);

  const showEndedCallNotice = useCallback(
    (noticeText) => {
      cleanupCallMedia();
      if (endNoticeTimerRef.current) {
        clearTimeout(endNoticeTimerRef.current);
      }
      setCallSession((prev) =>
        prev ? { ...prev, status: 'ended', notice: noticeText } : null
      );
      endNoticeTimerRef.current = setTimeout(() => {
        setCallSession(null);
      }, 2000);
    },
    [cleanupCallMedia]
  );

  const createPeerConnection = useCallback(
    (targetUserId) => {
      const pc = new RTCPeerConnection({ iceServers: ICE_SERVERS });

      pc.onicecandidate = (event) => {
        if (event.candidate) {
          const socket = getSocket();
          socket?.emit('call:ice-candidate', {
            toUserId: targetUserId,
            candidate: event.candidate,
          });
        }
      };

      const incomingStream = new MediaStream();
      setRemoteStream(incomingStream);

      pc.ontrack = (event) => {
        if (event.streams && event.streams[0]) {
          setRemoteStream(event.streams[0]);
        } else if (event.track) {
          incomingStream.addTrack(event.track);
          setRemoteStream(new MediaStream(incomingStream.getTracks()));
        }
      };

      pc.onconnectionstatechange = () => {
        if (pc.connectionState === 'connected') {
          stopRingtone();
          setCallSession((prev) => (prev ? { ...prev, status: 'connected' } : null));
        } else if (pc.connectionState === 'failed' || pc.connectionState === 'closed') {
          if (callSessionRef.current && callSessionRef.current.status !== 'ended') {
            showEndedCallNotice('Call disconnected.');
          }
        }
      };

      peerConnectionRef.current = pc;
      return pc;
    },
    [showEndedCallNotice]
  );

  const acquireUserMedia = async (callType) => {
    if (!navigator.mediaDevices?.getUserMedia) {
      throw new Error('Camera and microphone require HTTPS or localhost in this browser.');
    }
    try {
      return await navigator.mediaDevices.getUserMedia({
        audio: true,
        video: callType === 'video',
      });
    } catch (err) {
      if (callType === 'video') {
        // Fallback to audio-only if user has mic but no camera
        try {
          const audioOnly = await navigator.mediaDevices.getUserMedia({ audio: true, video: false });
          setIsCameraOff(true);
          return audioOnly;
        } catch {
          throw err;
        }
      }
      throw err;
    }
  };

  const fetchConversations = useCallback(async () => {
    setLoadingConversations(true);
    setConversationsError('');
    try {
      const res = await apiClient.get('/conversations');
      setConversations(res.data.conversations || []);
    } catch (err) {
      setConversationsError(getErrorMessage(err, 'Failed to load conversations.'));
    } finally {
      setLoadingConversations(false);
    }
  }, []);

  useEffect(() => {
    fetchConversations();
  }, [fetchConversations]);

  const markConversationRead = useCallback(async (conversationId) => {
    try {
      await apiClient.post(`/conversations/${conversationId}/read`);
      setConversations((prev) =>
        prev.map((c) => (c.id === conversationId ? { ...c, unread_count: 0 } : c))
      );
    } catch {
      // Non-fatal; next fetch or socket event will sync
    }
  }, []);

  const fetchMessages = useCallback(async (conversationId) => {
    setLoadingMessages(true);
    setMessagesError('');
    try {
      const res = await apiClient.get(`/conversations/${conversationId}/messages`);
      const fetched = res.data.messages || [];
      setMessagesByConv((prev) => ({
        ...prev,
        [conversationId]: fetched,
      }));
      setConversations((prev) =>
        prev.map((c) => (c.id === conversationId ? { ...c, unread_count: 0 } : c))
      );
    } catch (err) {
      setMessagesError(getErrorMessage(err, 'Failed to load chat history.'));
    } finally {
      setLoadingMessages(false);
    }
  }, []);

  // Connect Socket.IO and listen for real-time events + WebRTC signaling
  useEffect(() => {
    if (!token || !user?.id) return;

    const socket = connectSocket(token);

    const handleOnlineUsers = (ids) => {
      setOnlineUserIds(new Set(ids.map(Number)));
    };

    const handleUserOnline = ({ userId }) => {
      setOnlineUserIds((prev) => {
        const next = new Set(prev);
        next.add(Number(userId));
        return next;
      });
    };

    const handleUserOffline = ({ userId, lastSeen }) => {
      setOnlineUserIds((prev) => {
        const next = new Set(prev);
        next.delete(Number(userId));
        return next;
      });
      if (lastSeen) {
        setConversations((prev) =>
          prev.map((c) =>
            Number(c.partner?.id) === Number(userId)
              ? { ...c, partner: { ...c.partner, last_seen: lastSeen } }
              : c
          )
        );
      }
    };

    const handleUserUpdated = (updatedUser) => {
      setConversations((prev) =>
        prev.map((c) => {
          const nextPartner =
            Number(c.partner?.id) === Number(updatedUser.id)
              ? { ...c.partner, ...updatedUser }
              : c.partner;
          const nextMembers = Array.isArray(c.members)
            ? c.members.map((m) =>
                Number(m.id) === Number(updatedUser.id) ? { ...m, ...updatedUser } : m
              )
            : c.members;
          return { ...c, partner: nextPartner, members: nextMembers };
        })
      );
    };

    const handleConversationCreated = ({ conversation }) => {
      if (!conversation) return;
      setConversations((prev) => {
        if (prev.some((c) => Number(c.id) === Number(conversation.id))) {
          return prev;
        }
        return [conversation, ...prev];
      });
    };

    const handleConversationUpdated = ({ conversation }) => {
      if (!conversation) return;
      setConversations((prev) =>
        prev.map((c) => (Number(c.id) === Number(conversation.id) ? { ...c, ...conversation } : c))
      );
    };

    const handleNewMessage = ({ message, conversation }) => {
      const convId = Number(message.conversation_id);
      const isCurrentUserSender = Number(message.sender_id) === Number(userIdRef.current);
      const isActiveChat = Number(activeConvIdRef.current) === convId;

      setMessagesByConv((prev) => {
        const existing = prev[convId] || [];
        if (existing.some((m) => Number(m.id) === Number(message.id))) {
          return prev;
        }
        return {
          ...prev,
          [convId]: [
            ...existing,
            isActiveChat && !isCurrentUserSender ? { ...message, status: 'read' } : message,
          ],
        };
      });

      if (isActiveChat && !isCurrentUserSender) {
        markConversationRead(convId);
      }

      setConversations((prev) => {
        const idx = prev.findIndex((c) => Number(c.id) === convId);
        if (idx === -1) {
          if (!conversation) {
            fetchConversations();
            return prev;
          }
          const newConv = {
            ...conversation,
            last_message: message,
            unread_count: !isCurrentUserSender && !isActiveChat ? 1 : 0,
          };
          return [newConv, ...prev];
        }

        const current = prev[idx];
        const nextUnread =
          isCurrentUserSender || isActiveChat ? 0 : Number(current.unread_count || 0) + 1;

        const updatedConv = {
          ...current,
          updated_at: message.created_at,
          last_message: message,
          unread_count: nextUnread,
        };
        const rest = prev.filter((_, i) => i !== idx);
        return [updatedConv, ...rest];
      });
    };

    const handleMessagesRead = ({ conversationId, messageIds }) => {
      const convId = Number(conversationId);
      const idSet = messageIds ? new Set(messageIds.map(Number)) : null;

      setMessagesByConv((prev) => {
        const existing = prev[convId];
        if (!existing) return prev;
        return {
          ...prev,
          [convId]: existing.map((m) => {
            if (Number(m.sender_id) === Number(userIdRef.current)) {
              if (!idSet || idSet.has(Number(m.id))) {
                return { ...m, status: 'read' };
              }
            }
            return m;
          }),
        };
      });

      setConversations((prev) =>
        prev.map((c) => {
          if (
            Number(c.id) === convId &&
            c.last_message &&
            Number(c.last_message.sender_id) === Number(userIdRef.current)
          ) {
            return {
              ...c,
              last_message: { ...c.last_message, status: 'read' },
            };
          }
          return c;
        })
      );
    };

    const handleAiTyping = ({ conversationId, isTyping }) => {
      const convId = Number(conversationId);
      setAiTypingConvIds((prev) => {
        const next = new Set(prev);
        if (isTyping) next.add(convId);
        else next.delete(convId);
        return next;
      });
      if (isTyping) {
        setAiErrorByConv((prev) => {
          if (!prev[convId]) return prev;
          const copy = { ...prev };
          delete copy[convId];
          return copy;
        });
      }
    };

    const handleAiError = ({ conversationId, message }) => {
      const convId = Number(conversationId);
      setAiErrorByConv((prev) => ({
        ...prev,
        [convId]: message || "Pranay's AI could not reply right now.",
      }));
    };

    // WebRTC Call Signaling Listeners
    const handleCallIncoming = ({ fromUser, conversationId, callType, offer }) => {
      if (callSessionRef.current && callSessionRef.current.status !== 'ended') {
        socket.emit('call:reject', {
          toUserId: fromUser.id,
          conversationId,
          reason: 'User is busy on another call.',
        });
        return;
      }
      if (endNoticeTimerRef.current) {
        clearTimeout(endNoticeTimerRef.current);
      }
      pendingCandidatesRef.current = [];
      setCallSession({
        status: 'incoming',
        callType: callType === 'audio' ? 'audio' : 'video',
        peer: fromUser,
        conversationId,
        offer,
      });
      startRingtone('incoming');
    };

    const handleCallAnswered = async ({ fromUserId, answer }) => {
      const pc = peerConnectionRef.current;
      const current = callSessionRef.current;
      if (!pc || !current || Number(current.peer?.id) !== Number(fromUserId)) return;

      try {
        stopRingtone();
        await pc.setRemoteDescription(new RTCSessionDescription(answer));
        while (pendingCandidatesRef.current.length > 0) {
          const cand = pendingCandidatesRef.current.shift();
          await pc.addIceCandidate(new RTCIceCandidate(cand)).catch(() => {});
        }
        setCallSession((prev) => (prev ? { ...prev, status: 'connected' } : null));
      } catch {
        showEndedCallNotice('Failed to establish call.');
      }
    };

    const handleIceCandidate = async ({ fromUserId, candidate }) => {
      const current = callSessionRef.current;
      if (!current || Number(current.peer?.id) !== Number(fromUserId) || !candidate) return;

      const pc = peerConnectionRef.current;
      if (pc && pc.remoteDescription) {
        await pc.addIceCandidate(new RTCIceCandidate(candidate)).catch(() => {});
      } else {
        pendingCandidatesRef.current.push(candidate);
      }
    };

    const handleCallRejected = ({ fromUserId, reason }) => {
      const current = callSessionRef.current;
      if (!current || Number(current.peer?.id) !== Number(fromUserId)) return;
      showEndedCallNotice(reason || 'Call declined.');
    };

    const handleCallUnavailable = ({ toUserId, reason }) => {
      const current = callSessionRef.current;
      if (!current || Number(current.peer?.id) !== Number(toUserId)) return;
      showEndedCallNotice(reason || 'User is currently offline.');
    };

    const handleCallEnded = ({ fromUserId }) => {
      const current = callSessionRef.current;
      if (!current || Number(current.peer?.id) !== Number(fromUserId)) return;
      showEndedCallNotice('Call ended.');
    };

    socket.on('online_users', handleOnlineUsers);
    socket.on('user_online', handleUserOnline);
    socket.on('user_offline', handleUserOffline);
    socket.on('user_updated', handleUserUpdated);
    socket.on('conversation_created', handleConversationCreated);
    socket.on('conversation_updated', handleConversationUpdated);
    socket.on('new_message', handleNewMessage);
    socket.on('messages_read', handleMessagesRead);
    socket.on('ai_typing', handleAiTyping);
    socket.on('ai_error', handleAiError);
    socket.on('call:incoming', handleCallIncoming);
    socket.on('call:answered', handleCallAnswered);
    socket.on('call:ice-candidate', handleIceCandidate);
    socket.on('call:rejected', handleCallRejected);
    socket.on('call:unavailable', handleCallUnavailable);
    socket.on('call:ended', handleCallEnded);

    return () => {
      cleanupCallMedia();
      socket.off('online_users', handleOnlineUsers);
      socket.off('user_online', handleUserOnline);
      socket.off('user_offline', handleUserOffline);
      socket.off('user_updated', handleUserUpdated);
      socket.off('conversation_created', handleConversationCreated);
      socket.off('conversation_updated', handleConversationUpdated);
      socket.off('new_message', handleNewMessage);
      socket.off('messages_read', handleMessagesRead);
      socket.off('ai_typing', handleAiTyping);
      socket.off('ai_error', handleAiError);
      socket.off('call:incoming', handleCallIncoming);
      socket.off('call:answered', handleCallAnswered);
      socket.off('call:ice-candidate', handleIceCandidate);
      socket.off('call:rejected', handleCallRejected);
      socket.off('call:unavailable', handleCallUnavailable);
      socket.off('call:ended', handleCallEnded);
      disconnectSocket();
    };
  }, [
    token,
    user?.id,
    fetchConversations,
    markConversationRead,
    cleanupCallMedia,
    showEndedCallNotice,
  ]);

  const handleStartCall = async (conversation, callType = 'video') => {
    const partner = conversation?.partner;
    if (!partner || conversation.is_group || partner.email === 'ai@chatwave.bot') return;

    if (endNoticeTimerRef.current) {
      clearTimeout(endNoticeTimerRef.current);
    }
    cleanupCallMedia();

    setCallSession({
      status: 'calling',
      callType,
      peer: partner,
      conversationId: conversation.id,
    });

    try {
      const stream = await acquireUserMedia(callType);
      localStreamRef.current = stream;
      setLocalStream(stream);

      const pc = createPeerConnection(partner.id);
      stream.getTracks().forEach((track) => pc.addTrack(track, stream));

      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);

      const socket = getSocket();
      socket?.emit('call:offer', {
        toUserId: partner.id,
        conversationId: conversation.id,
        callType,
        offer,
      });
      startRingtone('outgoing');
    } catch (err) {
      showEndedCallNotice(err?.message || 'Could not access camera/microphone.');
    }
  };

  const handleAcceptCall = async () => {
    const current = callSessionRef.current;
    if (!current || current.status !== 'incoming' || !current.offer) return;

    stopRingtone();
    setCallSession((prev) => (prev ? { ...prev, status: 'connecting' } : null));

    try {
      const stream = await acquireUserMedia(current.callType);
      localStreamRef.current = stream;
      setLocalStream(stream);

      const pc = createPeerConnection(current.peer.id);
      stream.getTracks().forEach((track) => pc.addTrack(track, stream));

      await pc.setRemoteDescription(new RTCSessionDescription(current.offer));
      while (pendingCandidatesRef.current.length > 0) {
        const cand = pendingCandidatesRef.current.shift();
        await pc.addIceCandidate(new RTCIceCandidate(cand)).catch(() => {});
      }

      const answer = await pc.createAnswer();
      await pc.setLocalDescription(answer);

      const socket = getSocket();
      socket?.emit('call:answer', {
        toUserId: current.peer.id,
        conversationId: current.conversationId,
        answer,
      });

      setCallSession((prev) => (prev ? { ...prev, status: 'connected' } : null));
    } catch (err) {
      const socket = getSocket();
      socket?.emit('call:reject', {
        toUserId: current.peer.id,
        conversationId: current.conversationId,
        reason: 'Could not access camera/microphone.',
      });
      showEndedCallNotice(err?.message || 'Could not access camera/microphone.');
    }
  };

  const handleRejectCall = () => {
    const current = callSessionRef.current;
    if (!current) return;
    const socket = getSocket();
    socket?.emit('call:reject', {
      toUserId: current.peer.id,
      conversationId: current.conversationId,
      reason: 'Call declined.',
    });
    cleanupCallMedia();
    setCallSession(null);
  };

  const handleEndCall = () => {
    const current = callSessionRef.current;
    if (current?.peer?.id) {
      const socket = getSocket();
      socket?.emit('call:end', {
        toUserId: current.peer.id,
        conversationId: current.conversationId,
      });
    }
    cleanupCallMedia();
    setCallSession(null);
  };

  const handleToggleMute = () => {
    const stream = localStreamRef.current;
    if (!stream) return;
    const nextMuted = !isMuted;
    stream.getAudioTracks().forEach((track) => {
      track.enabled = !nextMuted;
    });
    setIsMuted(nextMuted);
  };

  const handleToggleCamera = () => {
    const stream = localStreamRef.current;
    if (!stream) return;
    const nextOff = !isCameraOff;
    stream.getVideoTracks().forEach((track) => {
      track.enabled = !nextOff;
    });
    setIsCameraOff(nextOff);
  };

  const handleSelectConversation = (conv) => {
    setActiveConversationId(conv.id);
    fetchMessages(conv.id);
  };

  const handleStartConversation = async (targetUser) => {
    const res = await apiClient.post('/conversations', { recipientId: targetUser.id });
    const conv = res.data.conversation;
    setConversations((prev) => {
      const exists = prev.some((c) => Number(c.id) === Number(conv.id));
      if (exists) return prev;
      return [conv, ...prev];
    });
    setActiveConversationId(conv.id);
    fetchMessages(conv.id);
  };

  const handleStartAiChat = async () => {
    const res = await apiClient.post('/conversations/ai');
    const conv = res.data.conversation;
    setConversations((prev) => {
      const exists = prev.some((c) => Number(c.id) === Number(conv.id));
      if (exists) return prev;
      return [conv, ...prev];
    });
    setActiveConversationId(conv.id);
    fetchMessages(conv.id);
  };

  const handleCreateGroup = async ({ name, description, memberIds }) => {
    const res = await apiClient.post('/conversations/group', { name, description, memberIds });
    const conv = res.data.conversation;
    setConversations((prev) => {
      const exists = prev.some((c) => Number(c.id) === Number(conv.id));
      if (exists) return prev;
      return [conv, ...prev];
    });
    setActiveConversationId(conv.id);
    fetchMessages(conv.id);
  };

  const handleAddGroupMembers = async (conversationId, memberIds) => {
    const res = await apiClient.post(`/conversations/${conversationId}/members`, { memberIds });
    const updatedConv = res.data.conversation;
    setConversations((prev) =>
      prev.map((c) => (Number(c.id) === Number(conversationId) ? updatedConv : c))
    );
    return updatedConv;
  };

  const handleSendMessage = async (conversationId, payload) => {
    const body = typeof payload === 'string' ? { content: payload, message_type: 'text' } : payload;
    try {
      const res = await apiClient.post(`/conversations/${conversationId}/messages`, body);
      const createdMessage = res.data.message;

      setMessagesByConv((prev) => {
        const existing = prev[conversationId] || [];
        if (existing.some((m) => Number(m.id) === Number(createdMessage.id))) {
          return prev;
        }
        return {
          ...prev,
          [conversationId]: [...existing, createdMessage],
        };
      });

      setConversations((prev) => {
        const idx = prev.findIndex((c) => Number(c.id) === Number(conversationId));
        if (idx === -1) return prev;
        const updated = {
          ...prev[idx],
          updated_at: createdMessage.created_at,
          last_message: createdMessage,
          unread_count: 0,
        };
        const rest = prev.filter((_, i) => i !== idx);
        return [updated, ...rest];
      });
    } catch (err) {
      throw new Error(getErrorMessage(err, 'Failed to send message.'));
    }
  };

  const activeConversation =
    conversations.find((c) => Number(c.id) === Number(activeConversationId)) || null;
  const activeMessages = activeConversationId ? messagesByConv[activeConversationId] || [] : [];

  return (
    <div className="h-screen w-screen stage-bg flex items-center justify-center overflow-hidden">
      <div className="w-full h-full xl:max-w-[1600px] xl:h-[calc(100vh-32px)] xl:rounded-3xl xl:border xl:border-[#F48C06]/30 dark:xl:border-[#6A040F] xl:shadow-[0_28px_70px_-15px_rgba(55,6,23,0.38),inset_0_1px_0_rgba(255,255,255,0.85)] dark:xl:shadow-[0_28px_70px_-15px_rgba(0,0,0,0.85),inset_0_1px_0_rgba(255,186,8,0.14)] flex overflow-hidden bg-[#fdf8f2] dark:bg-[#080a22]">
        {/* Left Sidebar: hidden on mobile when a chat is active */}
        <div
          className={`${
            activeConversation ? 'hidden md:flex' : 'flex'
          } w-full md:w-auto h-full`}
        >
          <Sidebar
            conversations={conversations}
            loadingConversations={loadingConversations}
            conversationsError={conversationsError}
            onRetryConversations={fetchConversations}
            activeConversationId={activeConversationId}
            onSelectConversation={handleSelectConversation}
            onStartConversation={handleStartConversation}
            onStartAiChat={handleStartAiChat}
            onCreateGroup={handleCreateGroup}
            onlineUserIds={onlineUserIds}
            aiTypingConvIds={aiTypingConvIds}
          />
        </div>

        {/* Right Chat Window: hidden on mobile when no chat is active */}
        <div
          className={`${
            activeConversation ? 'flex' : 'hidden md:flex'
          } flex-1 h-full min-w-0`}
        >
          <ChatWindow
            conversation={activeConversation}
            messages={activeMessages}
            loadingMessages={loadingMessages}
            messagesError={messagesError}
            onRetryMessages={() =>
              activeConversationId && fetchMessages(activeConversationId)
            }
            onSendMessage={handleSendMessage}
            onAddGroupMembers={handleAddGroupMembers}
            onStartAiChat={handleStartAiChat}
            onStartCall={handleStartCall}
            onBack={() => setActiveConversationId(null)}
            onlineUserIds={onlineUserIds}
            isAiTyping={Boolean(
              activeConversationId && aiTypingConvIds.has(Number(activeConversationId))
            )}
            aiError={activeConversationId ? aiErrorByConv[Number(activeConversationId)] || '' : ''}
          />
        </div>
      </div>

      <VideoCallModal
        callSession={callSession}
        localStream={localStream}
        remoteStream={remoteStream}
        isMuted={isMuted}
        isCameraOff={isCameraOff}
        onAccept={handleAcceptCall}
        onReject={handleRejectCall}
        onEnd={handleEndCall}
        onToggleMute={handleToggleMute}
        onToggleCamera={handleToggleCamera}
        onDismissNotice={() => {
          if (endNoticeTimerRef.current) clearTimeout(endNoticeTimerRef.current);
          setCallSession(null);
        }}
      />
    </div>
  );
}
