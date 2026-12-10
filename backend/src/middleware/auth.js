import jwt from 'jsonwebtoken';
import env from '../config/env.js';
import pool from '../config/db.js';

export async function authenticateRequest(req, res, next) {
  try {
    const authHeader = req.headers.authorization || '';
    if (!authHeader.startsWith('Bearer ')) {
      return res.status(401).json({ message: 'Authentication token is required.' });
    }

    const token = authHeader.slice(7).trim();
    if (!token) {
      return res.status(401).json({ message: 'Authentication token is required.' });
    }

    const decoded = jwt.verify(token, env.jwtSecret);
    const [rows] = await pool.execute(
      'SELECT id, name, email, about, avatar_url, last_seen, created_at FROM users WHERE id = ? LIMIT 1',
      [decoded.userId]
    );

    if (rows.length === 0) {
      return res.status(401).json({ message: 'User account no longer exists.' });
    }

    req.user = rows[0];
    return next();
  } catch (error) {
    if (error.name === 'TokenExpiredError') {
      return res.status(401).json({ message: 'Session expired. Please sign in again.' });
    }
    return res.status(401).json({ message: 'Invalid authentication token.' });
  }
}
