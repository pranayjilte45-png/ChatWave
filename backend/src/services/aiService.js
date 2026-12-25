import bcrypt from 'bcrypt';
import crypto from 'crypto';
import pool from '../config/db.js';
import env from '../config/env.js';

export const AI_BOT_EMAIL = 'ai@chatwave.bot';
const AI_BOT_NAME = "Pranay's AI";
const AI_BOT_ABOUT = 'Your 24/7 AI Assistant • Ask me anything!';

let cachedAiUserId = null;

export async function ensureAiBotUser() {
  if (cachedAiUserId) {
    return cachedAiUserId;
  }

  const [existing] = await pool.execute('SELECT id, name FROM users WHERE email = ? LIMIT 1', [
    AI_BOT_EMAIL,
  ]);
  if (existing.length > 0) {
    cachedAiUserId = Number(existing[0].id);
    if (existing[0].name !== AI_BOT_NAME) {
      await pool.execute('UPDATE users SET name = ?, about = ? WHERE id = ?', [
        AI_BOT_NAME,
        AI_BOT_ABOUT,
        cachedAiUserId,
      ]);
    }
    return cachedAiUserId;
  }

  const lockedPassword = crypto.randomBytes(32).toString('hex');
  const passwordHash = await bcrypt.hash(lockedPassword, 10);

  try {
    const [result] = await pool.execute(
      'INSERT INTO users (name, email, password_hash, about) VALUES (?, ?, ?, ?)',
      [AI_BOT_NAME, AI_BOT_EMAIL, passwordHash, AI_BOT_ABOUT]
    );
    cachedAiUserId = Number(result.insertId);
    return cachedAiUserId;
  } catch (err) {
    if (err.code === 'ER_DUP_ENTRY') {
      const [retry] = await pool.execute('SELECT id FROM users WHERE email = ? LIMIT 1', [
        AI_BOT_EMAIL,
      ]);
      if (retry.length > 0) {
        cachedAiUserId = Number(retry[0].id);
        return cachedAiUserId;
      }
    }
    throw err;
  }
}

const SYSTEM_PROMPT =
  "You are Pranay's AI, a friendly, concise, and helpful AI assistant built into the ChatWave messaging web app (designed by Pranay Jilte). Respond naturally in the language the user writes in (English, Hindi, or Hinglish). Keep answers clear, well-structured, and conversational.";

async function callGemini(historyMessages) {
  const contents = historyMessages.map((m) => ({
    role: m.role === 'assistant' ? 'model' : 'user',
    parts: [{ text: m.content }],
  }));

  const models = ['gemini-flash-latest', 'gemini-flash-lite-latest'];
  let lastError = null;

  for (const model of models) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 20000);
    try {
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-goog-api-key': env.geminiApiKey,
          },
          body: JSON.stringify({
            systemInstruction: { parts: [{ text: SYSTEM_PROMPT }] },
            contents,
            generationConfig: { maxOutputTokens: 700, temperature: 0.7 },
          }),
          signal: controller.signal,
        }
      );
      if (!res.ok) {
        const errBody = await res.text().catch(() => '');
        throw new Error(`Gemini ${model} HTTP ${res.status}: ${errBody.slice(0, 150)}`);
      }
      const data = await res.json();
      const text = data?.candidates?.[0]?.content?.parts?.[0]?.text?.trim();
      if (!text) throw new Error(`Empty Gemini ${model} response`);
      return text;
    } catch (err) {
      lastError = err;
    } finally {
      clearTimeout(timer);
    }
  }

  throw lastError || new Error('Gemini API request failed');
}

async function callOpenAiCompatible(endpoint, headers, model, historyMessages) {
  const messages = [{ role: 'system', content: SYSTEM_PROMPT }, ...historyMessages];

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 25000);
  try {
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...headers },
      body: JSON.stringify({ model, messages }),
      signal: controller.signal,
    });
    if (!res.ok) {
      throw new Error(`AI endpoint HTTP ${res.status}`);
    }
    const data = await res.json();
    const text = data?.choices?.[0]?.message?.content?.trim();
    if (!text) throw new Error('Empty AI response');
    return text;
  } finally {
    clearTimeout(timer);
  }
}

export async function generateAiReply(historyRows, aiUserId) {
  const historyMessages = historyRows
    .map((m) => {
      const isAssistant = Number(m.sender_id) === Number(aiUserId);
      let text = String(m.content || '').trim();
      if (m.message_type === 'gif') {
        text = text ? `[Sent a GIF with caption: ${text}]` : '[Sent an animated GIF]';
      } else if (m.message_type === 'image') {
        text = text ? `[Sent a photo with caption: ${text}]` : '[Sent a photo]';
      } else if (m.message_type === 'video') {
        text = text ? `[Sent a video with caption: ${text}]` : '[Sent a video]';
      } else if (m.message_type === 'audio') {
        text = text ? `[Sent a voice note: ${text}]` : '[Sent a voice note]';
      } else if (m.message_type === 'file') {
        text = text ? `[Sent a file: ${text}]` : '[Sent a file]';
      }
      return text ? { role: isAssistant ? 'assistant' : 'user', content: text } : null;
    })
    .filter(Boolean);

  if (env.geminiApiKey) {
    return callGemini(historyMessages);
  }
  if (env.openaiApiKey) {
    return callOpenAiCompatible(
      'https://api.openai.com/v1/chat/completions',
      { Authorization: `Bearer ${env.openaiApiKey}` },
      'gpt-4o-mini',
      historyMessages
    );
  }
  return callOpenAiCompatible('https://text.pollinations.ai/openai', {}, 'openai', historyMessages);
}
