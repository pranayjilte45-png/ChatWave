import { useCallback, useEffect, useRef, useState } from 'react';
import apiClient, { getErrorMessage } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { connectSocket, disconnectSocket } from '../socket/socket';
import Sidebar from './Sidebar';
import ChatWindow from './ChatWindow';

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

  const activeConvIdRef = useRef(activeConversationId);
  activeConvIdRef.current = activeConversationId;

  const userIdRef = useRef(user?.id);
  userIdRef.current = user?.id;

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

  const fetchMessages = useCallback(
    async (conversationId) => {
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
    },
    []
  );

  // Connect Socket.IO and listen for real-time events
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

      // Append message if not already in state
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

      // If recipient currently has this conversation open, mark as read right away
      if (isActiveChat && !isCurrentUserSender) {
        markConversationRead(convId);
      }

      // Update or insert conversation in sidebar and move to top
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
        [convId]: message || 'ChatWave AI could not reply right now.',
      }));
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

    return () => {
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
      disconnectSocket();
    };
  }, [token, user?.id, fetchConversations, markConversationRead]);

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
            onBack={() => setActiveConversationId(null)}
            onlineUserIds={onlineUserIds}
            isAiTyping={Boolean(activeConversationId && aiTypingConvIds.has(Number(activeConversationId)))}
            aiError={activeConversationId ? aiErrorByConv[Number(activeConversationId)] || '' : ''}
          />
        </div>
      </div>
    </div>
  );
}
