import { Server } from 'socket.io';
import jwt from 'jsonwebtoken';
import env, { corsOriginValidator } from '../config/env.js';
import pool from '../config/db.js';

let ioInstance = null;
const onlineSocketsByUser = new Map(); // userId -> Set<socketId>

async function verifyCallParticipants(conversationId, callerId, targetUserId) {
  const convId = Number(conversationId);
  if (!Number.isInteger(convId) || convId <= 0) return false;
  const [rows] = await pool.execute(
    'SELECT user_id FROM conversation_members WHERE conversation_id = ?',
    [convId]
  );
  const memberIds = rows.map((r) => Number(r.user_id));
  return memberIds.includes(Number(callerId)) && memberIds.includes(Number(targetUserId));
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

  ioInstance.on('connection', (socket) => {
    const userId = Number(socket.user.id);
    socket.join(`user:${userId}`);

    let userSockets = onlineSocketsByUser.get(userId);
    const wasOffline = !userSockets || userSockets.size === 0;
    if (!userSockets) {
      userSockets = new Set();
      onlineSocketsByUser.set(userId, userSockets);
    }
    userSockets.add(socket.id);

    // Send currently online user IDs to the newly connected socket
    socket.emit('online_users', Array.from(onlineSocketsByUser.keys()));

    if (wasOffline) {
      socket.broadcast.emit('user_online', { userId });
    }

    // WebRTC 1-to-1 Video / Audio Call Signaling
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
          fromUser: {
            id: socket.user.id,
            name: socket.user.name,
            email: socket.user.email,
            avatar_url: socket.user.avatar_url,
          },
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

    socket.on('disconnect', async () => {
      const sockets = onlineSocketsByUser.get(userId);
      if (sockets) {
        sockets.delete(socket.id);
        if (sockets.size === 0) {
          onlineSocketsByUser.delete(userId);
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
