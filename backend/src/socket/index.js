import { Server } from 'socket.io';
import jwt from 'jsonwebtoken';
import env, { corsOriginValidator } from '../config/env.js';
import pool from '../config/db.js';

let ioInstance = null;
const onlineSocketsByUser = new Map(); // userId -> Set<socketId>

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
