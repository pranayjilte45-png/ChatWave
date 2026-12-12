import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import pool from '../config/db.js';
import env from '../config/env.js';

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const SALT_ROUNDS = 12;

function signToken(userId) {
  return jwt.sign({ userId }, env.jwtSecret, { expiresIn: env.jwtExpiresIn });
}

export async function register(req, res, next) {
  try {
    const name = String(req.body?.name || '').trim();
    const email = String(req.body?.email || '').trim().toLowerCase();
    const password = String(req.body?.password || '');
    const about = String(req.body?.about || '').trim() || 'Hey there! I am using ChatWave.';

    if (name.length < 2 || name.length > 100) {
      return res.status(400).json({ message: 'Name must be between 2 and 100 characters.' });
    }
    if (!EMAIL_REGEX.test(email) || email.length > 150) {
      return res.status(400).json({ message: 'Please provide a valid email address.' });
    }
    if (password.length < 6 || password.length > 128) {
      return res.status(400).json({ message: 'Password must be between 6 and 128 characters.' });
    }
    if (about.length > 255) {
      return res.status(400).json({ message: 'About text cannot exceed 255 characters.' });
    }

    const [existing] = await pool.execute('SELECT id FROM users WHERE email = ? LIMIT 1', [email]);
    if (existing.length > 0) {
      return res.status(409).json({ message: 'An account with this email already exists.' });
    }

    const passwordHash = await bcrypt.hash(password, SALT_ROUNDS);
    const [result] = await pool.execute(
      'INSERT INTO users (name, email, password_hash, about) VALUES (?, ?, ?, ?)',
      [name, email, passwordHash, about]
    );

    const [rows] = await pool.execute(
      'SELECT id, name, email, about, avatar_url, last_seen, created_at FROM users WHERE id = ? LIMIT 1',
      [result.insertId]
    );

    const user = rows[0];
    const token = signToken(user.id);

    return res.status(201).json({ token, user });
  } catch (error) {
    if (error.code === 'ER_DUP_ENTRY') {
      return res.status(409).json({ message: 'An account with this email already exists.' });
    }
    return next(error);
  }
}

export async function login(req, res, next) {
  try {
    const email = String(req.body?.email || '').trim().toLowerCase();
    const password = String(req.body?.password || '');

    if (!email || !password) {
      return res.status(400).json({ message: 'Email and password are required.' });
    }
    if (email === 'ai@chatwave.bot') {
      return res.status(403).json({ message: 'System AI bot account cannot be logged into.' });
    }

    const [rows] = await pool.execute(
      'SELECT id, name, email, password_hash, about, avatar_url, last_seen, created_at FROM users WHERE email = ? LIMIT 1',
      [email]
    );

    if (rows.length === 0) {
      return res.status(401).json({ message: 'Invalid email or password.' });
    }

    const userRecord = rows[0];
    const passwordMatches = await bcrypt.compare(password, userRecord.password_hash);
    if (!passwordMatches) {
      return res.status(401).json({ message: 'Invalid email or password.' });
    }

    await pool.execute('UPDATE users SET last_seen = CURRENT_TIMESTAMP WHERE id = ?', [userRecord.id]);

    const user = {
      id: userRecord.id,
      name: userRecord.name,
      email: userRecord.email,
      about: userRecord.about,
      avatar_url: userRecord.avatar_url,
      last_seen: new Date().toISOString(),
      created_at: userRecord.created_at,
    };

    const token = signToken(user.id);
    return res.json({ token, user });
  } catch (error) {
    return next(error);
  }
}

export async function getCurrentUser(req, res) {
  return res.json({ user: req.user });
}
