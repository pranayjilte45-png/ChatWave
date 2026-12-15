import pool from '../config/db.js';
import { getIO } from '../socket/index.js';

const AVATAR_DATA_URL_REGEX = /^data:image\/(jpeg|jpg|png|webp|gif);base64,[A-Za-z0-9+/=]+$/i;
const MAX_AVATAR_DATA_LENGTH = 700000; // ~500KB decoded

export async function listUsers(req, res, next) {
  try {
    const currentUserId = req.user.id;
    const search = String(req.query?.search || '').trim();
    const scope = String(req.query?.scope || '').trim().toLowerCase();

    // Only allow exact email lookup globally so registered users stay private.
    if (search) {
      const normalizedEmail = search.toLowerCase();
      if (normalizedEmail !== 'ai@chatwave.bot') {
        const [exactRows] = await pool.execute(
          `SELECT id, name, email, about, avatar_url, last_seen
           FROM users
           WHERE id != ? AND email != 'ai@chatwave.bot' AND LOWER(email) = ?
           LIMIT 1`,
          [currentUserId, normalizedEmail]
        );
        if (exactRows.length > 0 || scope !== 'contacts') {
          return res.json({ users: exactRows });
        }
      } else if (scope !== 'contacts') {
        return res.json({ users: [] });
      }
    }

    // For group member selection, only return users the current user already chats with.
    if (scope === 'contacts') {
      if (search) {
        const pattern = `%${search}%`;
        const [contactMatches] = await pool.execute(
          `SELECT DISTINCT u.id, u.name, u.email, u.about, u.avatar_url, u.last_seen
           FROM users u
           JOIN conversation_members cm_other ON cm_other.user_id = u.id
           JOIN conversation_members cm_self ON cm_self.conversation_id = cm_other.conversation_id
           WHERE cm_self.user_id = ?
             AND u.id != ?
             AND u.email != 'ai@chatwave.bot'
             AND (u.name LIKE ? OR u.email LIKE ?)
           ORDER BY u.name ASC
           LIMIT 50`,
          [currentUserId, currentUserId, pattern, pattern]
        );
        return res.json({ users: contactMatches });
      }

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
