import { Server } from 'socket.io';
import jwt from 'jsonwebtoken';
import env, { corsOriginValidator } from '../config/env.js';
import pool from '../config/db.js';

let ioInstance = null;
const onlineSocketsByUser = new Map(); // userId -> Set<socketId>
// conversationId -> { callType, startedBy, groupName, participants: Map<userId, userSummary> }
const activeGroupCalls = new Map();

async function getConversationMeta(conversationId) {
  const convId = Number(conversationId);
  if (!Number.isInteger(convId) || convId <= 0) return null;

  const [convRows] = await pool.execute(
    'SELECT id, is_group, group_name FROM conversations WHERE id = ? LIMIT 1',
    [convId]
  );
  if (convRows.length === 0) return null;

  const [memberRows] = await pool.execute(
    'SELECT user_id FROM conversation_members WHERE conversation_id = ?',
    [convId]
  );

  return {
    id: convId,
    isGroup: Boolean(convRows[0].is_group),
    groupName: convRows[0].group_name || 'Group Chat',
    memberIds: memberRows.map((r) => Number(r.user_id)),
  };
}

async function verifyCallParticipants(conversationId, callerId, targetUserId) {
  const meta = await getConversationMeta(conversationId);
  if (!meta) return false;
  return meta.memberIds.includes(Number(callerId)) && meta.memberIds.includes(Number(targetUserId));
}

function serializeUser(u) {
  return {
    id: Number(u.id),
    name: u.name,
    email: u.email,
    avatar_url: u.avatar_url || null,
  };
}

async function emitGroupCallStateToMembers(conversationId, callRecord) {
  if (!ioInstance) return;
  const meta = await getConversationMeta(conversationId);
  if (!meta) return;

  const payload = callRecord
    ? {
        conversationId: Number(conversationId),
        active: true,
        callType: callRecord.callType,
        participantCount: callRecord.participants.size,
      }
    : {
        conversationId: Number(conversationId),
        active: false,
        participantCount: 0,
      };

  meta.memberIds.forEach((uid) => {
    ioInstance.to(`user:${uid}`).emit('group-call:state', payload);
  });
}

async function removeUserFromGroupCall(conversationId, userId, socket) {
  const convId = Number(conversationId);
  const callRecord = activeGroupCalls.get(convId);
  if (!callRecord) return;

  if (!callRecord.participants.has(Number(userId))) return;
  callRecord.participants.delete(Number(userId));
  socket?.leave(`group-call:${convId}`);

  ioInstance?.to(`group-call:${convId}`).emit('group-call:user-left', {
    conversationId: convId,
    userId: Number(userId),
  });

  if (callRecord.participants.size === 0) {
    activeGroupCalls.delete(convId);
    const meta = await getConversationMeta(convId).catch(() => null);
    if (meta) {
      meta.memberIds.forEach((uid) => {
        ioInstance?.to(`user:${uid}`).emit('group-call:ended', { conversationId: convId });
      });
    }
    await emitGroupCallStateToMembers(convId, null);
  } else {
    await emitGroupCallStateToMembers(convId, callRecord);
  }
}

export function initSocket(httpServer) {
  ioInstance = new Server(httpServer, {
    cors: {
      origin: corsOriginValidator,
      methods: ['GET', 'POST'],
      credentials: true,
    },
  });

  // JWT authentication middleware for Socket.IO connections
  ioInstance.use(async (socket, next) => {
    try {
      const token = socket.handshake.auth?.token;
      if (!token) {
        return next(new Error('Authentication token missing'));
      }

      const decoded = jwt.verify(token, env.jwtSecret);
      const [rows] = await pool.execute(
        'SELECT id, name, email, about, avatar_url FROM users WHERE id = ? LIMIT 1',
        [decoded.userId]
      );

      if (rows.length === 0) {
        return next(new Error('User not found'));
      }

      socket.user = rows[0];
      return next();
    } catch {
      return next(new Error('Invalid authentication token'));
    }
  });

  ioInstance.on('connection', async (socket) => {
    const userId = Number(socket.user.id);
    const userSummary = serializeUser(socket.user);
    socket.join(`user:${userId}`);

    let userSockets = onlineSocketsByUser.get(userId);
    const wasOffline = !userSockets || userSockets.size === 0;
    if (!userSockets) {
      userSockets = new Set();
      onlineSocketsByUser.set(userId, userSockets);
    }
    userSockets.add(socket.id);

    socket.emit('online_users', Array.from(onlineSocketsByUser.keys()));

    if (wasOffline) {
      socket.broadcast.emit('user_online', { userId });
    }

    // Inform newly connected user about any active group calls in their groups
    if (activeGroupCalls.size > 0) {
      try {
        const [memberRows] = await pool.execute(
          'SELECT conversation_id FROM conversation_members WHERE user_id = ?',
          [userId]
        );
        for (const row of memberRows) {
          const cid = Number(row.conversation_id);
          const rec = activeGroupCalls.get(cid);
          if (rec && rec.participants.size > 0) {
            socket.emit('group-call:state', {
              conversationId: cid,
              active: true,
              callType: rec.callType,
              participantCount: rec.participants.size,
            });
          }
        }
      } catch {
        // Non-fatal
      }
    }

    // 1-to-1 WebRTC Video / Audio Call Signaling
    socket.on('call:offer', async ({ toUserId, conversationId, callType, offer }) => {
      try {
        const targetId = Number(toUserId);
        if (!targetId || targetId === userId || !offer) return;

        const isAllowed = await verifyCallParticipants(conversationId, userId, targetId);
        if (!isAllowed) {
          socket.emit('call:unavailable', {
            toUserId: targetId,
            conversationId,
            reason: 'You do not have permission to call this user.',
          });
          return;
        }

        const targetSockets = onlineSocketsByUser.get(targetId);
        if (!targetSockets || targetSockets.size === 0) {
          socket.emit('call:unavailable', {
            toUserId: targetId,
            conversationId,
            reason: 'User is currently offline.',
          });
          return;
        }

        ioInstance.to(`user:${targetId}`).emit('call:incoming', {
          fromUser: userSummary,
          conversationId: Number(conversationId),
          callType: callType === 'audio' ? 'audio' : 'video',
          offer,
        });
      } catch (err) {
        console.error('call:offer error:', err.message);
      }
    });

    socket.on('call:answer', ({ toUserId, conversationId, answer }) => {
      const targetId = Number(toUserId);
      if (!targetId || !answer) return;
      ioInstance.to(`user:${targetId}`).emit('call:answered', {
        fromUserId: userId,
        conversationId: Number(conversationId),
        answer,
      });
    });

    socket.on('call:ice-candidate', ({ toUserId, candidate }) => {
      const targetId = Number(toUserId);
      if (!targetId || !candidate) return;
      ioInstance.to(`user:${targetId}`).emit('call:ice-candidate', {
        fromUserId: userId,
        candidate,
      });
    });

    socket.on('call:reject', ({ toUserId, conversationId, reason }) => {
      const targetId = Number(toUserId);
      if (!targetId) return;
      ioInstance.to(`user:${targetId}`).emit('call:rejected', {
        fromUserId: userId,
        conversationId: Number(conversationId),
        reason: reason || 'Call declined.',
      });
    });

    socket.on('call:end', ({ toUserId, conversationId }) => {
      const targetId = Number(toUserId);
      if (!targetId) return;
      ioInstance.to(`user:${targetId}`).emit('call:ended', {
        fromUserId: userId,
        conversationId: Number(conversationId),
      });
    });

    // Multi-User Group WebRTC Video / Audio Call Signaling
    socket.on('group-call:start', async ({ conversationId, callType }) => {
      try {
        const meta = await getConversationMeta(conversationId);
        if (!meta || !meta.isGroup || !meta.memberIds.includes(userId)) return;

        let callRecord = activeGroupCalls.get(meta.id);
        const isBrandNew = !callRecord || callRecord.participants.size === 0;
        if (!callRecord) {
          callRecord = {
            callType: callType === 'audio' ? 'audio' : 'video',
            startedBy: userSummary,
            groupName: meta.groupName,
            participants: new Map(),
          };
          activeGroupCalls.set(meta.id, callRecord);
        }

        const existingParticipants = Array.from(callRecord.participants.values()).filter(
          (p) => p.id !== userId
        );
        callRecord.participants.set(userId, userSummary);
        socket.join(`group-call:${meta.id}`);

        socket.emit('group-call:participants', {
          conversationId: meta.id,
          callType: callRecord.callType,
          participants: existingParticipants,
        });

        if (existingParticipants.length > 0) {
          socket.to(`group-call:${meta.id}`).emit('group-call:user-joined', {
            conversationId: meta.id,
            user: userSummary,
          });
        }

        if (isBrandNew) {
          meta.memberIds
            .filter((uid) => uid !== userId)
            .forEach((uid) => {
              ioInstance.to(`user:${uid}`).emit('group-call:incoming', {
                conversationId: meta.id,
                groupName: meta.groupName,
                callType: callRecord.callType,
                startedBy: userSummary,
              });
            });
        }

        await emitGroupCallStateToMembers(meta.id, callRecord);
      } catch (err) {
        console.error('group-call:start error:', err.message);
      }
    });

    socket.on('group-call:join', async ({ conversationId }) => {
      try {
        const meta = await getConversationMeta(conversationId);
        if (!meta || !meta.isGroup || !meta.memberIds.includes(userId)) return;

        let callRecord = activeGroupCalls.get(meta.id);
        if (!callRecord) {
          callRecord = {
            callType: 'video',
            startedBy: userSummary,
            groupName: meta.groupName,
            participants: new Map(),
          };
          activeGroupCalls.set(meta.id, callRecord);
        }

        const existingParticipants = Array.from(callRecord.participants.values()).filter(
          (p) => p.id !== userId
        );
        callRecord.participants.set(userId, userSummary);
        socket.join(`group-call:${meta.id}`);

        socket.emit('group-call:participants', {
          conversationId: meta.id,
          callType: callRecord.callType,
          participants: existingParticipants,
        });

        socket.to(`group-call:${meta.id}`).emit('group-call:user-joined', {
          conversationId: meta.id,
          user: userSummary,
        });

        await emitGroupCallStateToMembers(meta.id, callRecord);
      } catch (err) {
        console.error('group-call:join error:', err.message);
      }
    });

    socket.on('group-call:signal', ({ conversationId, toUserId, signalType, offer, answer, candidate }) => {
      const targetId = Number(toUserId);
      const convId = Number(conversationId);
      if (!targetId || !convId || !signalType) return;

      ioInstance.to(`user:${targetId}`).emit('group-call:signal', {
        conversationId: convId,
        fromUser: userSummary,
        signalType,
        offer,
        answer,
        candidate,
      });
    });

    socket.on('group-call:leave', async ({ conversationId }) => {
      await removeUserFromGroupCall(conversationId, userId, socket);
    });

    socket.on('disconnect', async () => {
      const sockets = onlineSocketsByUser.get(userId);
      if (sockets) {
        sockets.delete(socket.id);
        if (sockets.size === 0) {
          onlineSocketsByUser.delete(userId);
          for (const [convId, rec] of activeGroupCalls.entries()) {
            if (rec.participants.has(userId)) {
              await removeUserFromGroupCall(convId, userId, socket);
            }
          }
          const lastSeen = new Date().toISOString();
          try {
            await pool.execute('UPDATE users SET last_seen = CURRENT_TIMESTAMP WHERE id = ?', [
              userId,
            ]);
          } catch {
            // Non-fatal if DB is temporarily unavailable on shutdown
          }
          ioInstance.emit('user_offline', { userId, lastSeen });
        }
      }
    });
  });

  return ioInstance;
}

export function getIO() {
  return ioInstance;
}
