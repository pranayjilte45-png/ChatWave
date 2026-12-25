import mysql from 'mysql2/promise';
import env from './env.js';

const pool = mysql.createPool({
  host: env.db.host,
  port: env.db.port,
  user: env.db.user,
  password: env.db.password,
  database: env.db.database,
  ssl: env.db.ssl ? { rejectUnauthorized: false } : undefined,
  waitForConnections: true,
  connectionLimit: 10,
  queueLimit: 0,
  charset: 'utf8mb4',
});

export async function testDatabaseConnection() {
  const connection = await pool.getConnection();
  try {
    await connection.ping();
  } finally {
    connection.release();
  }
}

export async function ensureDatabaseSchema() {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS users (
      id INT UNSIGNED NOT NULL AUTO_INCREMENT,
      name VARCHAR(100) NOT NULL,
      email VARCHAR(150) NOT NULL,
      password_hash VARCHAR(255) NOT NULL,
      about VARCHAR(255) NOT NULL DEFAULT 'Hey there! I am using ChatWave.',
      avatar_url MEDIUMTEXT NULL DEFAULT NULL,
      last_seen TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP,
      created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      PRIMARY KEY (id),
      UNIQUE KEY uq_users_email (email),
      KEY idx_users_name (name)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS conversations (
      id INT UNSIGNED NOT NULL AUTO_INCREMENT,
      direct_key VARCHAR(64) DEFAULT NULL,
      is_group TINYINT(1) NOT NULL DEFAULT 0,
      group_name VARCHAR(100) DEFAULT NULL,
      group_description VARCHAR(255) DEFAULT NULL,
      created_by INT UNSIGNED DEFAULT NULL,
      created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      PRIMARY KEY (id),
      UNIQUE KEY uq_conversations_direct_key (direct_key),
      KEY idx_conversations_updated_at (updated_at),
      CONSTRAINT fk_conv_created_by
        FOREIGN KEY (created_by) REFERENCES users (id) ON DELETE SET NULL
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS conversation_members (
      id INT UNSIGNED NOT NULL AUTO_INCREMENT,
      conversation_id INT UNSIGNED NOT NULL,
      user_id INT UNSIGNED NOT NULL,
      last_read_message_id INT UNSIGNED NOT NULL DEFAULT 0,
      joined_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
      PRIMARY KEY (id),
      UNIQUE KEY uq_conversation_members_pair (conversation_id, user_id),
      KEY idx_conversation_members_user (user_id),
      CONSTRAINT fk_cm_conversation
        FOREIGN KEY (conversation_id) REFERENCES conversations (id) ON DELETE CASCADE,
      CONSTRAINT fk_cm_user
        FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS messages (
      id INT UNSIGNED NOT NULL AUTO_INCREMENT,
      conversation_id INT UNSIGNED NOT NULL,
      sender_id INT UNSIGNED NOT NULL,
      content TEXT NOT NULL,
      message_type ENUM('text', 'gif', 'image', 'video', 'audio', 'file') NOT NULL DEFAULT 'text',
      media_url MEDIUMTEXT NULL DEFAULT NULL,
      status ENUM('sent', 'read') NOT NULL DEFAULT 'sent',
      read_at TIMESTAMP NULL DEFAULT NULL,
      created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
      PRIMARY KEY (id),
      KEY idx_messages_conv_created (conversation_id, created_at),
      KEY idx_messages_conv_sender_status (conversation_id, sender_id, status),
      CONSTRAINT fk_msg_conversation
        FOREIGN KEY (conversation_id) REFERENCES conversations (id) ON DELETE CASCADE,
      CONSTRAINT fk_msg_sender
        FOREIGN KEY (sender_id) REFERENCES users (id) ON DELETE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);

  const [msgCols] = await pool.query('SHOW COLUMNS FROM messages');
  const colMap = new Map(msgCols.map((c) => [c.Field, c]));
  if (!colMap.has('message_type')) {
    await pool.query(
      "ALTER TABLE messages ADD COLUMN message_type ENUM('text', 'gif', 'image', 'video', 'audio', 'file') NOT NULL DEFAULT 'text' AFTER content"
    );
  } else {
    const typeCol = String(colMap.get('message_type')?.Type || '').toLowerCase();
    if (!typeCol.includes("'audio'") || !typeCol.includes("'video'") || !typeCol.includes("'file'")) {
      await pool.query(
        "ALTER TABLE messages MODIFY COLUMN message_type ENUM('text', 'gif', 'image', 'video', 'audio', 'file') NOT NULL DEFAULT 'text'"
      );
    }
  }
  if (!colMap.has('media_url')) {
    await pool.query(
      'ALTER TABLE messages ADD COLUMN media_url MEDIUMTEXT NULL DEFAULT NULL AFTER message_type'
    );
  }
}

export default pool;
