import crypto from 'crypto';
import jwt from 'jsonwebtoken';
import env from '../config/env.js';
import pool from '../config/db.js';
import { getIO } from '../socket/index.js';

function safeStringEqual(a, b) {
  const bufA = Buffer.from(String(a), 'utf8');
  const bufB = Buffer.from(String(b), 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

export async function adminLogin(req, res) {
  if (!env.adminEmail || !env.adminPassword) {
    return res.status(503).json({
      message: 'Admin credentials are not configured on the server (.env).',
    });
  }

  const email = String(req.body?.email || '').trim().toLowerCase();
  const password = String(req.body?.password || '');

  if (!email || !password) {
    return res.status(400).json({ message: 'Admin email and password are required.' });
  }

  const emailMatch = safeStringEqual(email, env.adminEmail);
  const passwordMatch = safeStringEqual(password, env.adminPassword);

  if (!emailMatch || !passwordMatch) {
    return res.status(401).json({ message: 'Invalid admin email or password.' });
  }

  const token = jwt.sign({ role: 'admin', email: env.adminEmail }, env.jwtSecret, {
    expiresIn: '12h',
  });

  return res.json({
    token,
    admin: { email: env.adminEmail, role: 'admin' },
  });
}

export function authenticateAdmin(req, res, next) {
  try {
    const authHeader = req.headers.authorization || '';
    if (!authHeader.startsWith('Bearer ')) {
      return res.status(401).json({ message: 'Admin authentication token is required.' });
    }

    const token = authHeader.slice(7).trim();
    const decoded = jwt.verify(token, env.jwtSecret);
    if (decoded?.role !== 'admin') {
      return res.status(403).json({ message: 'Admin privileges required.' });
    }

    req.admin = decoded;
    return next();
  } catch (error) {
    if (error.name === 'TokenExpiredError') {
      return res.status(401).json({ message: 'Admin session expired. Please sign in again.' });
    }
    return res.status(401).json({ message: 'Invalid admin token.' });
  }
}

export async function getAdminDashboard(req, res, next) {
  try {
    const search = String(req.query?.search || '').trim();

    const [[userCountRow]] = await pool.query(
      "SELECT COUNT(*) AS total_users FROM users WHERE email != 'ai@chatwave.bot'"
    );
    const [[convCountRow]] = await pool.query(
      'SELECT COUNT(*) AS total_conversations, SUM(CASE WHEN is_group = 1 THEN 1 ELSE 0 END) AS total_groups FROM conversations'
    );
    const [[msgCountRow]] = await pool.query('SELECT COUNT(*) AS total_messages FROM messages');

    let users;
    if (search) {
      const pattern = `%${search}%`;
      const [rows] = await pool.execute(
        `SELECT id, name, email, about, avatar_url, last_seen, created_at
         FROM users
         WHERE email != 'ai@chatwave.bot' AND (name LIKE ? OR email LIKE ?)
         ORDER BY created_at DESC`,
        [pattern, pattern]
      );
      users = rows;
    } else {
      const [rows] = await pool.execute(
        `SELECT id, name, email, about, avatar_url, last_seen, created_at
         FROM users
         WHERE email != 'ai@chatwave.bot'
         ORDER BY created_at DESC`
      );
      users = rows;
    }

    return res.json({
      stats: {
        totalUsers: Number(userCountRow.total_users || 0),
        totalConversations: Number(convCountRow.total_conversations || 0),
        totalGroups: Number(convCountRow.total_groups || 0),
        totalMessages: Number(msgCountRow.total_messages || 0),
      },
      users,
    });
  } catch (error) {
    return next(error);
  }
}

function emitConversationCleared(memberIds, conversationId) {
  try {
    const io = getIO();
    if (!io) return;
    const convId = Number(conversationId);
    for (const memberId of memberIds) {
      io.to(`user:${memberId}`).emit('conversation_cleared', {
        conversationId: convId,
      });
    }
  } catch {
    // Socket.IO may not be initialized in standalone test scripts
  }
}

export async function getAdminConversations(req, res, next) {
  try {
    const userIdParam = req.query?.userId ? Number(req.query.userId) : null;
    const search = String(req.query?.search || '').trim();

    if (req.query?.userId && (!Number.isInteger(userIdParam) || userIdParam <= 0)) {
      return res.status(400).json({ message: 'Invalid userId filter.' });
    }

    const conditions = [];
    const params = [];

    if (userIdParam) {
      conditions.push(
        'EXISTS (SELECT 1 FROM conversation_members cmf WHERE cmf.conversation_id = c.id AND cmf.user_id = ?)'
      );
      params.push(userIdParam);
    }

    if (search) {
      const pattern = `%${search}%`;
      conditions.push(
        `(c.group_name LIKE ? OR EXISTS (
          SELECT 1 FROM conversation_members cms
          JOIN users us ON us.id = cms.user_id
          WHERE cms.conversation_id = c.id AND (us.name LIKE ? OR us.email LIKE ?)
        ))`
      );
      params.push(pattern, pattern, pattern);
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

    const [convRows] = await pool.execute(
      `SELECT
         c.id,
         c.is_group,
         c.group_name,
         c.updated_at,
         COALESCE(mc.msg_count, 0) AS message_count,
         lm.id AS last_message_id,
         lm.content AS last_message_content,
         lm.message_type AS last_message_type,
         lm.created_at AS last_message_created_at
       FROM conversations c
       LEFT JOIN (
         SELECT conversation_id, COUNT(*) AS msg_count, MAX(id) AS max_msg_id
         FROM messages
         GROUP BY conversation_id
       ) mc ON mc.conversation_id = c.id
       LEFT JOIN messages lm ON lm.id = mc.max_msg_id
       ${whereClause}
       ORDER BY COALESCE(lm.created_at, c.updated_at) DESC, c.id DESC
       LIMIT 100`,
      params
    );

    if (convRows.length === 0) {
      return res.json({ conversations: [] });
    }

    const convIds = convRows.map((c) => Number(c.id));
    const placeholders = convIds.map(() => '?').join(', ');

    const [memberRows] = await pool.execute(
      `SELECT cm.conversation_id, u.id, u.name, u.email, u.avatar_url
       FROM conversation_members cm
       JOIN users u ON u.id = cm.user_id
       WHERE cm.conversation_id IN (${placeholders})
       ORDER BY u.name ASC`,
      convIds
    );

    const membersByConv = new Map();
    for (const row of memberRows) {
      const convId = Number(row.conversation_id);
      if (!membersByConv.has(convId)) membersByConv.set(convId, []);
      membersByConv.get(convId).push({
        id: Number(row.id),
        name: row.name,
        email: row.email,
        avatar_url: row.avatar_url || null,
      });
    }

    const conversations = convRows.map((c) => {
      const id = Number(c.id);
      return {
        id,
        is_group: Boolean(c.is_group),
        group_name: c.group_name || null,
        updated_at: c.updated_at,
        message_count: Number(c.message_count || 0),
        members: membersByConv.get(id) || [],
        last_message: c.last_message_id
          ? {
              id: Number(c.last_message_id),
              content: c.last_message_content,
              message_type: c.last_message_type,
              created_at: c.last_message_created_at,
            }
          : null,
      };
    });

    return res.json({ conversations });
  } catch (error) {
    return next(error);
  }
}

export async function clearAdminConversation(req, res, next) {
  try {
    const conversationId = Number(req.params.conversationId);
    if (!Number.isInteger(conversationId) || conversationId <= 0) {
      return res.status(400).json({ message: 'Invalid conversation ID.' });
    }

    const [convRows] = await pool.execute(
      'SELECT id, is_group, group_name FROM conversations WHERE id = ?',
      [conversationId]
    );
    if (convRows.length === 0) {
      return res.status(404).json({ message: 'Conversation not found.' });
    }

    const [memberRows] = await pool.execute(
      'SELECT user_id FROM conversation_members WHERE conversation_id = ?',
      [conversationId]
    );
    const memberIds = memberRows.map((m) => Number(m.user_id));

    const [deleteRes] = await pool.execute(
      'DELETE FROM messages WHERE conversation_id = ?',
      [conversationId]
    );
    await pool.execute(
      'UPDATE conversation_members SET last_read_message_id = 0 WHERE conversation_id = ?',
      [conversationId]
    );
    await pool.execute(
      'UPDATE conversations SET updated_at = CURRENT_TIMESTAMP WHERE id = ?',
      [conversationId]
    );

    emitConversationCleared(memberIds, conversationId);

    return res.json({
      message: 'Chat messages cleared successfully.',
      conversationId,
      deletedCount: Number(deleteRes.affectedRows || 0),
    });
  } catch (error) {
    return next(error);
  }
}

export async function clearUserAllChats(req, res, next) {
  try {
    const userId = Number(req.params.userId);
    if (!Number.isInteger(userId) || userId <= 0) {
      return res.status(400).json({ message: 'Invalid user ID.' });
    }

    const [userRows] = await pool.execute(
      "SELECT id, name, email FROM users WHERE id = ? AND email != 'ai@chatwave.bot'",
      [userId]
    );
    if (userRows.length === 0) {
      return res.status(404).json({ message: 'User not found.' });
    }

    const [convMemberRows] = await pool.execute(
      'SELECT DISTINCT conversation_id FROM conversation_members WHERE user_id = ?',
      [userId]
    );
    const conversationIds = convMemberRows.map((r) => Number(r.conversation_id));

    if (conversationIds.length === 0) {
      return res.json({
        message: `No chats found for ${userRows[0].name}.`,
        userId,
        clearedConversations: 0,
        deletedMessages: 0,
      });
    }

    const placeholders = conversationIds.map(() => '?').join(', ');
    const [allMemberRows] = await pool.execute(
      `SELECT conversation_id, user_id FROM conversation_members WHERE conversation_id IN (${placeholders})`,
      conversationIds
    );

    const [deleteRes] = await pool.execute(
      `DELETE FROM messages WHERE conversation_id IN (${placeholders})`,
      conversationIds
    );
    await pool.execute(
      `UPDATE conversation_members SET last_read_message_id = 0 WHERE conversation_id IN (${placeholders})`,
      conversationIds
    );
    await pool.execute(
      `UPDATE conversations SET updated_at = CURRENT_TIMESTAMP WHERE id IN (${placeholders})`,
      conversationIds
    );

    const membersByConv = new Map();
    for (const row of allMemberRows) {
      const cId = Number(row.conversation_id);
      if (!membersByConv.has(cId)) membersByConv.set(cId, []);
      membersByConv.get(cId).push(Number(row.user_id));
    }

    for (const cId of conversationIds) {
      emitConversationCleared(membersByConv.get(cId) || [], cId);
    }

    return res.json({
      message: `Cleared all chats for ${userRows[0].name}.`,
      userId,
      clearedConversations: conversationIds.length,
      deletedMessages: Number(deleteRes.affectedRows || 0),
    });
  } catch (error) {
    return next(error);
  }
}
