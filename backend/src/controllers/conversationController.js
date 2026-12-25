import pool from '../config/db.js';
import { getIO } from '../socket/index.js';
import { ensureAiBotUser, generateAiReply } from '../services/aiService.js';

function mapConversationRow(row, members = []) {
  const isGroup = Boolean(row.is_group);
  return {
    id: row.id,
    is_group: isGroup,
    group_name: row.group_name || null,
    group_description: row.group_description || null,
    created_by: row.created_by ? Number(row.created_by) : null,
    created_at: row.created_at,
    updated_at: row.updated_at,
    unread_count: Number(row.unread_count || 0),
    partner:
      !isGroup && row.partner_id
        ? {
            id: row.partner_id,
            name: row.partner_name,
            email: row.partner_email,
            about: row.partner_about,
            avatar_url: row.partner_avatar_url,
            last_seen: row.partner_last_seen,
          }
        : null,
    members: isGroup ? members : [],
    last_message: row.last_message_id
      ? {
          id: row.last_message_id,
          conversation_id: row.id,
          sender_id: row.last_message_sender_id,
          sender_name: row.last_message_sender_name || null,
          content: row.last_message_content,
          message_type: row.last_message_type || 'text',
          media_url: row.last_message_media_url || null,
          status: row.last_message_status,
          created_at: row.last_message_created_at,
        }
      : null,
  };
}

async function fetchMembersByConversationIds(conversationIds) {
  const map = new Map();
  if (!conversationIds || conversationIds.length === 0) return map;

  const placeholders = conversationIds.map(() => '?').join(',');
  const [rows] = await pool.execute(
    `SELECT cm.conversation_id, u.id, u.name, u.email, u.about, u.avatar_url, u.last_seen
     FROM conversation_members cm
     INNER JOIN users u ON u.id = cm.user_id
     WHERE cm.conversation_id IN (${placeholders})
     ORDER BY u.name ASC`,
    conversationIds
  );

  for (const r of rows) {
    const convId = Number(r.conversation_id);
    if (!map.has(convId)) map.set(convId, []);
    map.get(convId).push({
      id: r.id,
      name: r.name,
      email: r.email,
      about: r.about,
      avatar_url: r.avatar_url,
      last_seen: r.last_seen,
    });
  }
  return map;
}

const CONVERSATION_SELECT_SQL = `
  SELECT
    c.id,
    c.is_group,
    c.group_name,
    c.group_description,
    c.created_by,
    c.created_at,
    c.updated_at,
    partner.id AS partner_id,
    partner.name AS partner_name,
    partner.email AS partner_email,
    partner.about AS partner_about,
    partner.avatar_url AS partner_avatar_url,
    partner.last_seen AS partner_last_seen,
    lm.id AS last_message_id,
    lm.sender_id AS last_message_sender_id,
    lm_sender.name AS last_message_sender_name,
    lm.content AS last_message_content,
    lm.message_type AS last_message_type,
    lm.media_url AS last_message_media_url,
    lm.status AS last_message_status,
    lm.created_at AS last_message_created_at,
    (
      SELECT COUNT(*)
      FROM messages m_unread
      WHERE m_unread.conversation_id = c.id
        AND m_unread.sender_id != ?
        AND m_unread.id > COALESCE(cm_self.last_read_message_id, 0)
    ) AS unread_count
  FROM conversations c
  INNER JOIN conversation_members cm_self
    ON cm_self.conversation_id = c.id AND cm_self.user_id = ?
  LEFT JOIN conversation_members cm_partner
    ON cm_partner.conversation_id = c.id AND cm_partner.user_id != ? AND c.is_group = 0
  LEFT JOIN users partner
    ON partner.id = cm_partner.user_id
  LEFT JOIN (
    SELECT m2.conversation_id, MAX(m2.id) AS last_msg_id
    FROM messages m2
    GROUP BY m2.conversation_id
  ) lm_ref
    ON lm_ref.conversation_id = c.id
  LEFT JOIN messages lm
    ON lm.id = lm_ref.last_msg_id
  LEFT JOIN users lm_sender
    ON lm_sender.id = lm.sender_id
`;

async function fetchConversationByIdForUser(conversationId, userId) {
  const [rows] = await pool.execute(`${CONVERSATION_SELECT_SQL} WHERE c.id = ? LIMIT 1`, [
    userId,
    userId,
    userId,
    conversationId,
  ]);

  if (rows.length === 0) return null;
  const row = rows[0];
  let members = [];
  if (row.is_group) {
    const membersMap = await fetchMembersByConversationIds([row.id]);
    members = membersMap.get(Number(row.id)) || [];
  }
  return mapConversationRow(row, members);
}

async function assertConversationMember(conversationId, userId) {
  const [convRows] = await pool.execute(
    'SELECT id, is_group FROM conversations WHERE id = ? LIMIT 1',
    [conversationId]
  );
  if (convRows.length === 0) {
    return { errorStatus: 404, errorMessage: 'Conversation not found.' };
  }

  const [memberRows] = await pool.execute(
    'SELECT user_id FROM conversation_members WHERE conversation_id = ?',
    [conversationId]
  );

  const memberIds = memberRows.map((r) => Number(r.user_id));
  if (!memberIds.includes(Number(userId))) {
    return { errorStatus: 403, errorMessage: 'You do not have access to this conversation.' };
  }

  return { memberIds, isGroup: Boolean(convRows[0].is_group) };
}

async function markIncomingMessagesRead(conversationId, readerId, isGroup = false) {
  const [maxRows] = await pool.execute(
    'SELECT COALESCE(MAX(id), 0) AS max_id FROM messages WHERE conversation_id = ?',
    [conversationId]
  );
  const maxMsgId = Number(maxRows[0]?.max_id || 0);

  if (maxMsgId > 0) {
    await pool.execute(
      `UPDATE conversation_members
       SET last_read_message_id = GREATEST(COALESCE(last_read_message_id, 0), ?)
       WHERE conversation_id = ? AND user_id = ?`,
      [maxMsgId, conversationId, readerId]
    );
  }

  // For 1-to-1 chats, mark incoming sent messages as 'read' immediately.
  // For group chats, mark a message as 'read' once all members have last_read_message_id >= message.id.
  let unreadRows = [];
  if (!isGroup) {
    const [rows] = await pool.execute(
      `SELECT id, sender_id
       FROM messages
       WHERE conversation_id = ? AND sender_id != ? AND status = 'sent'`,
      [conversationId, readerId]
    );
    unreadRows = rows;
  } else {
    const [minReadRows] = await pool.execute(
      `SELECT MIN(COALESCE(last_read_message_id, 0)) AS min_read_id
       FROM conversation_members
       WHERE conversation_id = ?`,
      [conversationId]
    );
    const minReadId = Number(minReadRows[0]?.min_read_id || 0);
    if (minReadId > 0) {
      const [rows] = await pool.execute(
        `SELECT id, sender_id
         FROM messages
         WHERE conversation_id = ? AND id <= ? AND status = 'sent'`,
        [conversationId, minReadId]
      );
      unreadRows = rows;
    }
  }

  if (unreadRows.length === 0) return;

  const messageIds = unreadRows.map((r) => r.id);
  const senderIds = [...new Set(unreadRows.map((r) => Number(r.sender_id)))];
  const placeholders = messageIds.map(() => '?').join(',');

  await pool.execute(
    `UPDATE messages
     SET status = 'read', read_at = CURRENT_TIMESTAMP
     WHERE id IN (${placeholders}) AND status = 'sent'`,
    messageIds
  );

  const io = getIO();
  if (io) {
    senderIds.forEach((senderId) => {
      io.to(`user:${senderId}`).emit('messages_read', {
        conversationId: Number(conversationId),
        readerId: Number(readerId),
        messageIds,
      });
    });
  }
}

export async function getConversations(req, res, next) {
  try {
    const userId = req.user.id;
    const [rows] = await pool.execute(
      `${CONVERSATION_SELECT_SQL}
       ORDER BY COALESCE(lm.created_at, c.updated_at) DESC, c.id DESC`,
      [userId, userId, userId]
    );

    const groupIds = rows.filter((r) => r.is_group).map((r) => Number(r.id));
    const membersMap = await fetchMembersByConversationIds(groupIds);

    const conversations = rows.map((row) =>
      mapConversationRow(row, row.is_group ? membersMap.get(Number(row.id)) || [] : [])
    );

    return res.json({ conversations });
  } catch (error) {
    return next(error);
  }
}

export async function createOrGetConversation(req, res, next) {
  const currentUserId = Number(req.user.id);
  const recipientId = Number(req.body?.recipientId);

  if (!Number.isInteger(recipientId) || recipientId <= 0) {
    return res.status(400).json({ message: 'Valid recipientId is required.' });
  }
  if (recipientId === currentUserId) {
    return res.status(400).json({ message: 'You cannot start a conversation with yourself.' });
  }

  try {
    const [recipientRows] = await pool.execute('SELECT id FROM users WHERE id = ? LIMIT 1', [
      recipientId,
    ]);
    if (recipientRows.length === 0) {
      return res.status(404).json({ message: 'Recipient user not found.' });
    }

    const low = Math.min(currentUserId, recipientId);
    const high = Math.max(currentUserId, recipientId);
    const directKey = `${low}:${high}`;

    const [existingRows] = await pool.execute(
      'SELECT id FROM conversations WHERE direct_key = ? LIMIT 1',
      [directKey]
    );

    let conversationId;
    if (existingRows.length > 0) {
      conversationId = existingRows[0].id;
    } else {
      const connection = await pool.getConnection();
      try {
        await connection.beginTransaction();
        const [convResult] = await connection.execute(
          'INSERT INTO conversations (direct_key, is_group) VALUES (?, 0)',
          [directKey]
        );
        conversationId = convResult.insertId;

        await connection.execute(
          'INSERT INTO conversation_members (conversation_id, user_id) VALUES (?, ?), (?, ?)',
          [conversationId, currentUserId, conversationId, recipientId]
        );
        await connection.commit();
      } catch (txError) {
        await connection.rollback();
        if (txError.code === 'ER_DUP_ENTRY') {
          const [retryRows] = await pool.execute(
            'SELECT id FROM conversations WHERE direct_key = ? LIMIT 1',
            [directKey]
          );
          if (retryRows.length > 0) {
            conversationId = retryRows[0].id;
          } else {
            throw txError;
          }
        } else {
          throw txError;
        }
      } finally {
        connection.release();
      }
    }

    const conversation = await fetchConversationByIdForUser(conversationId, currentUserId);
    return res.status(existingRows.length > 0 ? 200 : 201).json({ conversation });
  } catch (error) {
    return next(error);
  }
}

export async function startAiConversation(req, res, next) {
  const currentUserId = Number(req.user.id);
  try {
    const aiUserId = await ensureAiBotUser();
    const low = Math.min(currentUserId, aiUserId);
    const high = Math.max(currentUserId, aiUserId);
    const directKey = `${low}:${high}`;

    const [existingRows] = await pool.execute(
      'SELECT id FROM conversations WHERE direct_key = ? LIMIT 1',
      [directKey]
    );

    let conversationId;
    let created = false;
    if (existingRows.length > 0) {
      conversationId = existingRows[0].id;
    } else {
      created = true;
      const connection = await pool.getConnection();
      try {
        await connection.beginTransaction();
        const [convResult] = await connection.execute(
          'INSERT INTO conversations (direct_key, is_group) VALUES (?, 0)',
          [directKey]
        );
        conversationId = convResult.insertId;

        await connection.execute(
          'INSERT INTO conversation_members (conversation_id, user_id) VALUES (?, ?), (?, ?)',
          [conversationId, currentUserId, conversationId, aiUserId]
        );

        const welcomeText = `Hello ${req.user.name}! I'm Pranay's AI. Ask me anything, get help with coding or ideas, or just chat!`;
        await connection.execute(
          `INSERT INTO messages (conversation_id, sender_id, content, message_type, status)
           VALUES (?, ?, ?, 'text', 'sent')`,
          [conversationId, aiUserId, welcomeText]
        );
        await connection.commit();
      } catch (txError) {
        await connection.rollback();
        if (txError.code === 'ER_DUP_ENTRY') {
          const [retryRows] = await pool.execute(
            'SELECT id FROM conversations WHERE direct_key = ? LIMIT 1',
            [directKey]
          );
          if (retryRows.length > 0) {
            conversationId = retryRows[0].id;
            created = false;
          } else {
            throw txError;
          }
        } else {
          throw txError;
        }
      } finally {
        connection.release();
      }
    }

    const conversation = await fetchConversationByIdForUser(conversationId, currentUserId);
    return res.status(created ? 201 : 200).json({ conversation });
  } catch (error) {
    return next(error);
  }
}

export async function createGroupConversation(req, res, next) {
  const currentUserId = Number(req.user.id);
  const groupName = String(req.body?.name || '').trim();
  const groupDescription = String(req.body?.description || '').trim() || null;
  const rawMemberIds = Array.isArray(req.body?.memberIds) ? req.body.memberIds : [];

  if (groupName.length < 2 || groupName.length > 100) {
    return res.status(400).json({ message: 'Group name must be between 2 and 100 characters.' });
  }
  if (groupDescription && groupDescription.length > 255) {
    return res.status(400).json({ message: 'Group description cannot exceed 255 characters.' });
  }

  const otherMemberIds = [
    ...new Set(
      rawMemberIds
        .map((id) => Number(id))
        .filter((id) => Number.isInteger(id) && id > 0 && id !== currentUserId)
    ),
  ];

  if (otherMemberIds.length === 0) {
    return res.status(400).json({ message: 'Please select at least 1 other user for the group.' });
  }

  try {
    const placeholders = otherMemberIds.map(() => '?').join(',');
    const [validUsers] = await pool.execute(
      `SELECT id FROM users WHERE id IN (${placeholders})`,
      otherMemberIds
    );

    if (validUsers.length !== otherMemberIds.length) {
      return res.status(400).json({ message: 'One or more selected users do not exist.' });
    }

    const allMemberIds = [currentUserId, ...otherMemberIds];
    const connection = await pool.getConnection();
    let conversationId;

    try {
      await connection.beginTransaction();
      const [convResult] = await connection.execute(
        `INSERT INTO conversations (direct_key, is_group, group_name, group_description, created_by)
         VALUES (NULL, 1, ?, ?, ?)`,
        [groupName, groupDescription, currentUserId]
      );
      conversationId = convResult.insertId;

      const valuePlaceholders = allMemberIds.map(() => '(?, ?)').join(', ');
      const values = allMemberIds.flatMap((uid) => [conversationId, uid]);
      await connection.execute(
        `INSERT INTO conversation_members (conversation_id, user_id) VALUES ${valuePlaceholders}`,
        values
      );
      await connection.commit();
    } catch (txError) {
      await connection.rollback();
      throw txError;
    } finally {
      connection.release();
    }

    const conversation = await fetchConversationByIdForUser(conversationId, currentUserId);

    const io = getIO();
    if (io) {
      for (const memberId of otherMemberIds) {
        const memberConv = await fetchConversationByIdForUser(conversationId, memberId);
        if (memberConv) {
          io.to(`user:${memberId}`).emit('conversation_created', { conversation: memberConv });
        }
      }
    }

    return res.status(201).json({ conversation });
  } catch (error) {
    return next(error);
  }
}

export async function addGroupMembers(req, res, next) {
  const conversationId = Number(req.params.conversationId);
  if (!Number.isInteger(conversationId) || conversationId <= 0) {
    return res.status(400).json({ message: 'Invalid conversation ID.' });
  }

  const rawMemberIds = Array.isArray(req.body?.memberIds) ? req.body.memberIds : [];
  const candidateIds = [
    ...new Set(rawMemberIds.map((id) => Number(id)).filter((id) => Number.isInteger(id) && id > 0)),
  ];

  if (candidateIds.length === 0) {
    return res.status(400).json({ message: 'Select at least one user to add.' });
  }

  try {
    const authCheck = await assertConversationMember(conversationId, req.user.id);
    if (authCheck.errorStatus) {
      return res.status(authCheck.errorStatus).json({ message: authCheck.errorMessage });
    }
    if (!authCheck.isGroup) {
      return res.status(400).json({ message: 'Members can only be added to group chats.' });
    }

    const newIds = candidateIds.filter((id) => !authCheck.memberIds.includes(id));
    if (newIds.length === 0) {
      const existingConv = await fetchConversationByIdForUser(conversationId, req.user.id);
      return res.json({ conversation: existingConv });
    }

    const placeholders = newIds.map(() => '?').join(',');
    const [validUsers] = await pool.execute(
      `SELECT id FROM users WHERE id IN (${placeholders})`,
      newIds
    );
    if (validUsers.length !== newIds.length) {
      return res.status(400).json({ message: 'One or more selected users do not exist.' });
    }

    const valuePlaceholders = newIds.map(() => '(?, ?)').join(', ');
    const values = newIds.flatMap((uid) => [conversationId, uid]);
    await pool.execute(
      `INSERT INTO conversation_members (conversation_id, user_id) VALUES ${valuePlaceholders}`,
      values
    );

    const updatedConv = await fetchConversationByIdForUser(conversationId, req.user.id);

    const io = getIO();
    if (io) {
      for (const existingId of authCheck.memberIds) {
        const convForMember = await fetchConversationByIdForUser(conversationId, existingId);
        if (convForMember) {
          io.to(`user:${existingId}`).emit('conversation_updated', { conversation: convForMember });
        }
      }
      for (const addedId of newIds) {
        const convForNew = await fetchConversationByIdForUser(conversationId, addedId);
        if (convForNew) {
          io.to(`user:${addedId}`).emit('conversation_created', { conversation: convForNew });
        }
      }
    }

    return res.json({ conversation: updatedConv });
  } catch (error) {
    return next(error);
  }
}

export async function getMessages(req, res, next) {
  try {
    const conversationId = Number(req.params.conversationId);
    if (!Number.isInteger(conversationId) || conversationId <= 0) {
      return res.status(400).json({ message: 'Invalid conversation ID.' });
    }

    const authCheck = await assertConversationMember(conversationId, req.user.id);
    if (authCheck.errorStatus) {
      return res.status(authCheck.errorStatus).json({ message: authCheck.errorMessage });
    }

    await markIncomingMessagesRead(conversationId, req.user.id, authCheck.isGroup);

    const [messages] = await pool.execute(
      `SELECT
         m.id,
         m.conversation_id,
         m.sender_id,
         u.name AS sender_name,
         u.avatar_url AS sender_avatar_url,
         m.content,
         m.message_type,
         m.media_url,
         m.status,
         m.read_at,
         m.created_at
       FROM messages m
       INNER JOIN users u ON u.id = m.sender_id
       WHERE m.conversation_id = ?
       ORDER BY m.created_at ASC, m.id ASC`,
      [conversationId]
    );

    return res.json({ messages });
  } catch (error) {
    return next(error);
  }
}

export async function markConversationRead(req, res, next) {
  try {
    const conversationId = Number(req.params.conversationId);
    if (!Number.isInteger(conversationId) || conversationId <= 0) {
      return res.status(400).json({ message: 'Invalid conversation ID.' });
    }

    const authCheck = await assertConversationMember(conversationId, req.user.id);
    if (authCheck.errorStatus) {
      return res.status(authCheck.errorStatus).json({ message: authCheck.errorMessage });
    }

    await markIncomingMessagesRead(conversationId, req.user.id, authCheck.isGroup);
    return res.json({ success: true });
  } catch (error) {
    return next(error);
  }
}

export async function sendMessage(req, res, next) {
  try {
    const conversationId = Number(req.params.conversationId);
    if (!Number.isInteger(conversationId) || conversationId <= 0) {
      return res.status(400).json({ message: 'Invalid conversation ID.' });
    }

    const allowedTypes = new Set(['text', 'gif', 'image', 'video', 'audio', 'file']);
    const requestedType = String(req.body?.message_type || 'text').trim().toLowerCase();
    const messageType = allowedTypes.has(requestedType) ? requestedType : 'text';
    const content = String(req.body?.content || '').trim();
    const rawMediaUrl = req.body?.media_url ? String(req.body.media_url).trim() : null;

    if (messageType === 'text') {
      if (!content) {
        return res.status(400).json({ message: 'Message content cannot be empty.' });
      }
      if (content.length > 5000) {
        return res.status(400).json({ message: 'Message cannot exceed 5000 characters.' });
      }
    } else if (messageType === 'gif') {
      if (!rawMediaUrl) {
        return res.status(400).json({ message: 'GIF URL or image data is required.' });
      }
      const isHttpUrl = /^https?:\/\/.+/i.test(rawMediaUrl) && rawMediaUrl.length <= 2000;
      const isGifDataUrl =
        /^data:image\/(gif|webp);base64,[A-Za-z0-9+/=]+$/i.test(rawMediaUrl) &&
        rawMediaUrl.length <= 5500000;
      if (!isHttpUrl && !isGifDataUrl) {
        return res.status(400).json({ message: 'Invalid or oversized GIF (max ~4 MB).' });
      }
      if (content.length > 500) {
        return res.status(400).json({ message: 'GIF caption cannot exceed 500 characters.' });
      }
    } else {
      if (!rawMediaUrl) {
        return res.status(400).json({ message: 'Media payload is required.' });
      }
      const MAX_MEDIA_LEN = 5500000; // ~4 MB binary encoded as base64 (safe within TiDB row limits)
      if (rawMediaUrl.length > MAX_MEDIA_LEN) {
        return res.status(400).json({ message: 'Media file is too large (max ~4 MB).' });
      }
      const isHttpUrl = /^https?:\/\/.+/i.test(rawMediaUrl) && rawMediaUrl.length <= 2000;
      const DATA_URL_BY_TYPE = {
        image: /^data:image\/(jpeg|jpg|png|webp|gif);base64,[A-Za-z0-9+/=]+$/i,
        video: /^data:video\/(mp4|webm|ogg|quicktime)(?:;\s*codecs=[^;]+)?;\s*base64,[A-Za-z0-9+/=]+$/i,
        audio: /^data:(audio|video)\/(webm|ogg|mp4|mpeg|mp3|wav|aac|x-m4a|3gpp)(?:;\s*codecs=[^;]+)?;\s*base64,[A-Za-z0-9+/=]+$/i,
        file: /^data:[a-z0-9.+/-]+(?:;\s*[^;,]+=[^;,]+)*;\s*base64,[A-Za-z0-9+/=]+$/i,
      };
      const pattern = DATA_URL_BY_TYPE[messageType];
      if (!isHttpUrl && !(pattern && pattern.test(rawMediaUrl))) {
        return res.status(400).json({ message: `Unsupported ${messageType} format.` });
      }
      if (content.length > 500) {
        return res.status(400).json({ message: 'Caption cannot exceed 500 characters.' });
      }
    }

    const authCheck = await assertConversationMember(conversationId, req.user.id);
    if (authCheck.errorStatus) {
      return res.status(authCheck.errorStatus).json({ message: authCheck.errorMessage });
    }

    const mediaUrlToStore = messageType === 'text' ? null : rawMediaUrl;
    const [insertResult] = await pool.execute(
      `INSERT INTO messages (conversation_id, sender_id, content, message_type, media_url, status)
       VALUES (?, ?, ?, ?, ?, 'sent')`,
      [conversationId, req.user.id, content, messageType, mediaUrlToStore]
    );

    await pool.execute(
      `UPDATE conversation_members
       SET last_read_message_id = GREATEST(COALESCE(last_read_message_id, 0), ?)
       WHERE conversation_id = ? AND user_id = ?`,
      [insertResult.insertId, conversationId, req.user.id]
    );

    await pool.execute('UPDATE conversations SET updated_at = CURRENT_TIMESTAMP WHERE id = ?', [
      conversationId,
    ]);

    const [msgRows] = await pool.execute(
      `SELECT
         m.id,
         m.conversation_id,
         m.sender_id,
         u.name AS sender_name,
         u.avatar_url AS sender_avatar_url,
         m.content,
         m.message_type,
         m.media_url,
         m.status,
         m.read_at,
         m.created_at
       FROM messages m
       INNER JOIN users u ON u.id = m.sender_id
       WHERE m.id = ?
       LIMIT 1`,
      [insertResult.insertId]
    );

    const message = msgRows[0];
    const recipientIds = authCheck.memberIds.filter((id) => id !== Number(req.user.id));
    const aiUserId =
      !authCheck.isGroup && recipientIds.length === 1
        ? await ensureAiBotUser().catch(() => null)
        : null;
    const isAiChat = Boolean(aiUserId && recipientIds[0] === aiUserId);

    const io = getIO();
    if (io) {
      io.to(`user:${req.user.id}`).emit('new_message', { message });

      if (!isAiChat) {
        for (const recipientId of recipientIds) {
          const recipientConversation = await fetchConversationByIdForUser(
            conversationId,
            recipientId
          );
          io.to(`user:${recipientId}`).emit('new_message', {
            message,
            conversation: recipientConversation,
          });
        }
      }
    }

    // Trigger real-time streaming AI reply asynchronously if this 1-to-1 chat is with Pranay's AI
    if (isAiChat) {
      const preferredLanguage = String(req.body?.ai_language || 'auto').trim().slice(0, 60);
      processAiReplyAsync(
        conversationId,
        Number(req.user.id),
        aiUserId,
        insertResult.insertId,
        preferredLanguage
      );
    }

    return res.status(201).json({ message });
  } catch (error) {
    return next(error);
  }
}

async function processAiReplyAsync(
  conversationId,
  humanUserId,
  aiUserId,
  triggerMessageId,
  preferredLanguage = 'auto'
) {
  const io = getIO();
  const convId = Number(conversationId);
  try {
    if (io) {
      io.to(`user:${humanUserId}`).emit('messages_read', {
        conversationId: convId,
        readerId: aiUserId,
        messageIds: [triggerMessageId],
      });
      io.to(`user:${humanUserId}`).emit('ai_typing', {
        conversationId: convId,
        isTyping: true,
      });
    }

    const [, [recentRows]] = await Promise.all([
      pool.execute(
        `UPDATE messages SET status = 'read', read_at = CURRENT_TIMESTAMP WHERE id = ? AND status = 'sent'`,
        [triggerMessageId]
      ),
      pool.execute(
        `SELECT id, sender_id, content, message_type,
                CASE WHEN id = ? THEN media_url ELSE NULL END AS media_url
         FROM messages
         WHERE conversation_id = ?
         ORDER BY id DESC
         LIMIT 8`,
        [triggerMessageId, convId]
      ),
    ]);
    const historyRows = [...recentRows].reverse();

    let lastEmitAt = 0;
    const aiReplyText = await generateAiReply(historyRows, aiUserId, {
      preferredLanguage,
      onChunk: (_chunk, fullText) => {
        if (!io) return;
        const now = Date.now();
        if (now - lastEmitAt >= 45 || fullText.length <= 24) {
          lastEmitAt = now;
          io.to(`user:${humanUserId}`).emit('ai_stream', {
            conversationId: convId,
            fullText,
          });
        }
      },
    });

    if (io) {
      io.to(`user:${humanUserId}`).emit('ai_stream', {
        conversationId: convId,
        fullText: aiReplyText,
      });
    }

    const [aiInsert] = await pool.execute(
      `INSERT INTO messages (conversation_id, sender_id, content, message_type, status)
       VALUES (?, ?, ?, 'text', 'sent')`,
      [convId, aiUserId, aiReplyText]
    );

    const [, [aiMsgRows]] = await Promise.all([
      pool.execute('UPDATE conversations SET updated_at = CURRENT_TIMESTAMP WHERE id = ?', [convId]),
      pool.execute(
        `SELECT
           m.id,
           m.conversation_id,
           m.sender_id,
           u.name AS sender_name,
           u.avatar_url AS sender_avatar_url,
           m.content,
           m.message_type,
           m.media_url,
           m.status,
           m.read_at,
           m.created_at
         FROM messages m
         INNER JOIN users u ON u.id = m.sender_id
         WHERE m.id = ?
         LIMIT 1`,
        [aiInsert.insertId]
      ),
    ]);

    if (io && aiMsgRows.length > 0) {
      const aiConversation = await fetchConversationByIdForUser(convId, humanUserId);
      io.to(`user:${humanUserId}`).emit('ai_typing', {
        conversationId: convId,
        isTyping: false,
      });
      io.to(`user:${humanUserId}`).emit('new_message', {
        message: aiMsgRows[0],
        conversation: aiConversation,
      });
    }
  } catch (error) {
    console.error('AI reply generation error:', error.message);
    if (io) {
      io.to(`user:${humanUserId}`).emit('ai_typing', {
        conversationId: convId,
        isTyping: false,
      });
      io.to(`user:${humanUserId}`).emit('ai_error', {
        conversationId: convId,
        message: "Pranay's AI could not reply right now. Please try again.",
      });
    }
  }
}
