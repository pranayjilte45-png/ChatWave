import pool from '../config/db.js';
import { getIO } from '../socket/index.js';

const AVATAR_DATA_URL_REGEX = /^data:image\/(jpeg|jpg|png|webp|gif);base64,[A-Za-z0-9+/=]+$/i;
const MAX_AVATAR_DATA_LENGTH = 700000; // ~500KB decoded

export async function listUsers(req, res, next) {
  try {
    const currentUserId = req.user.id;
    const search = String(req.query?.search || '').trim();
    const scope = String(req.query?.scope || '').trim().toLowerCase();

    // Never return the full directory of registered users on empty search.
    // Outside existing contacts, users can only be found by searching their name (>= 2 chars) or exact email.
    if (search) {
      if (search.length < 2) {
        return res.json({ users: [] });
      }
      const normalizedEmail = search.toLowerCase();
      const namePattern = `%${search}%`;
      const [rows] = await pool.execute(
        `SELECT id, name, email, about, avatar_url, last_seen
         FROM users
         WHERE id != ?
           AND email != 'ai@chatwave.bot'
           AND (name LIKE ? OR LOWER(email) = ?)
         ORDER BY name ASC
         LIMIT 25`,
        [currentUserId, namePattern, normalizedEmail]
      );
      return res.json({ users: rows });
    }

    // For group member selection with empty query, only return users the current user already chats with.
    if (scope === 'contacts') {
      const [contacts] = await pool.execute(
        `SELECT DISTINCT u.id, u.name, u.email, u.about, u.avatar_url, u.last_seen
         FROM users u
         JOIN conversation_members cm_other ON cm_other.user_id = u.id
         JOIN conversation_members cm_self ON cm_self.conversation_id = cm_other.conversation_id
         WHERE cm_self.user_id = ?
           AND u.id != ?
           AND u.email != 'ai@chatwave.bot'
         ORDER BY u.name ASC
         LIMIT 100`,
        [currentUserId, currentUserId]
      );
      return res.json({ users: contacts });
    }

    return res.json({ users: [] });
  } catch (error) {
    return next(error);
  }
}

export async function updateProfile(req, res, next) {
  try {
    const currentUserId = req.user.id;
    const hasName = req.body?.name !== undefined;
    const hasAbout = req.body?.about !== undefined;
    const hasAvatar = req.body?.avatar_url !== undefined;

    const name = hasName ? String(req.body.name || '').trim() : req.user.name;
    const about = hasAbout
      ? String(req.body.about || '').trim() || 'Hey there! I am using ChatWave.'
      : req.user.about;

    if (name.length < 2 || name.length > 100) {
      return res.status(400).json({ message: 'Name must be between 2 and 100 characters.' });
    }
    if (about.length > 255) {
      return res.status(400).json({ message: 'About text cannot exceed 255 characters.' });
    }

    let nextAvatarUrl = req.user.avatar_url ?? null;
    if (hasAvatar) {
      const rawAvatar = req.body.avatar_url;
      if (rawAvatar === null || rawAvatar === '') {
        nextAvatarUrl = null;
      } else {
        const avatarStr = String(rawAvatar).trim();
        if (avatarStr.length > MAX_AVATAR_DATA_LENGTH) {
          return res.status(400).json({ message: 'Profile image is too large (max ~500 KB).' });
        }
        if (!AVATAR_DATA_URL_REGEX.test(avatarStr)) {
          return res.status(400).json({ message: 'Invalid profile image format.' });
        }
        nextAvatarUrl = avatarStr;
      }
    }

    await pool.execute('UPDATE users SET name = ?, about = ?, avatar_url = ? WHERE id = ?', [
      name,
      about,
      nextAvatarUrl,
      currentUserId,
    ]);

    const [rows] = await pool.execute(
      'SELECT id, name, email, about, avatar_url, last_seen, created_at FROM users WHERE id = ? LIMIT 1',
      [currentUserId]
    );

    const updatedUser = rows[0];
    const io = getIO();
    if (io) {
      io.emit('user_updated', {
        id: updatedUser.id,
        name: updatedUser.name,
        email: updatedUser.email,
        about: updatedUser.about,
        avatar_url: updatedUser.avatar_url,
      });
    }

    return res.json({ user: updatedUser });
  } catch (error) {
    return next(error);
  }
}
