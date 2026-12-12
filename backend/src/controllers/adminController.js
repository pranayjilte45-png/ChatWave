import crypto from 'crypto';
import jwt from 'jsonwebtoken';
import env from '../config/env.js';
import pool from '../config/db.js';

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
