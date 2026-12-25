import bcrypt from 'bcrypt';
import crypto from 'crypto';
import pool from '../config/db.js';
import env from '../config/env.js';

export const AI_BOT_EMAIL = 'ai@chatwave.bot';
const AI_BOT_NAME = "Pranay's AI";
const AI_BOT_ABOUT = 'Your 24/7 Voice & Text AI Assistant • Any Language!';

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

function buildSystemPrompt(preferredLanguage) {
  const langRule =
    preferredLanguage && preferredLanguage !== 'auto'
      ? `Always reply in **${preferredLanguage}** (unless the user explicitly asks to translate into another language).`
      : 'Automatically detect the language of the user message or voice audio (English, Hindi, Hinglish, Marathi, Tamil, Telugu, Bengali, Spanish, Arabic, or any language) and reply naturally in that same language.';

  return [
    "You are Pranay's AI, a fast, friendly, and intelligent voice + text assistant built into ChatWave (designed by Pranay Jilte).",
    langRule,
    'If the user sends a voice audio clip, listen carefully to what they say, understand their language/accent, and answer directly (or translate/convert if requested).',
    'Format answers attractively and clearly using concise paragraphs, bold key points (**text**), clean bullet points, and fenced code blocks (```lang) when helpful. Avoid unnecessary fluff.',
  ].join(' ');
}

function parseDataUrl(dataUrl) {
  if (!dataUrl || typeof dataUrl !== 'string') return null;
  const match = dataUrl.match(/^data:([^;,]+)(?:;[^,]+)?,(.*)$/s);
  if (!match) return null;
  let mimeType = match[1].toLowerCase().trim();
  if (mimeType === 'audio/wave' || mimeType === 'audio/x-wav') {
    mimeType = 'audio/wav';
  }
  const data = (match[2] || '').trim();
  if (!data || data.length < 32) return null;
  return { mimeType, data };
}

function buildGeminiContents(historyRows, aiUserId) {
  const contents = [];
  const lastIdx = historyRows.length - 1;

  for (let i = 0; i < historyRows.length; i += 1) {
    const m = historyRows[i];
    const isAssistant = Number(m.sender_id) === Number(aiUserId);
    const role = isAssistant ? 'model' : 'user';
    const parts = [];
    const text = String(m.content || '').trim();

    // Attach binary inlineData only for the newest user media/voice message to keep context fast
    if (!isAssistant && i === lastIdx && m.media_url) {
      const parsed = parseDataUrl(m.media_url);
      if (parsed && (m.message_type === 'audio' || m.message_type === 'image')) {
        parts.push({ inlineData: { mimeType: parsed.mimeType, data: parsed.data } });
      }
    }

    if (m.message_type === 'audio') {
      parts.push({
        text: text
          ? `User sent a voice message (${text}). Listen to the attached voice audio and respond directly.`
          : 'User sent a voice message. Listen to the attached voice audio and respond directly.',
      });
    } else if (m.message_type === 'image') {
      parts.push({ text: text || 'User shared an image. Describe or respond to it.' });
    } else if (m.message_type === 'gif') {
      parts.push({ text: text ? `[Sent a GIF: ${text}]` : '[Sent an animated GIF]' });
    } else if (m.message_type === 'video') {
      parts.push({ text: text ? `[Sent a video: ${text}]` : '[Sent a video]' });
    } else if (m.message_type === 'file') {
      parts.push({ text: text ? `[Sent a file: ${text}]` : '[Sent a file]' });
    } else if (text) {
      parts.push({ text });
    }

    if (parts.length > 0) {
      contents.push({ role, parts });
    }
  }

  return contents;
}

async function callGeminiStream(historyRows, aiUserId, { preferredLanguage, onChunk }) {
  const contents = buildGeminiContents(historyRows, aiUserId);
  const systemPrompt = buildSystemPrompt(preferredLanguage);

  // Ordered by measured latency: gemini-flash-lite-latest (~1.4s TTFT) first
  const models = ['gemini-flash-lite-latest', 'gemini-3.5-flash-lite', 'gemini-flash-latest'];
  let lastError = null;

  for (const model of models) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 18000);
    try {
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${model}:streamGenerateContent?alt=sse`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-goog-api-key': env.geminiApiKey,
          },
          body: JSON.stringify({
            systemInstruction: { parts: [{ text: systemPrompt }] },
            contents,
            generationConfig: { maxOutputTokens: 750, temperature: 0.7 },
          }),
          signal: controller.signal,
        }
      );

      if (!res.ok) {
        const errBody = await res.text().catch(() => '');
        if (res.status === 400 && /media data|audio|unable to process input/i.test(errBody)) {
          const mediaErr = new Error(
            'Voice clip could not be processed — please refresh and record clearly for at least 1 second.'
          );
          mediaErr.noRetry = true;
          throw mediaErr;
        }
        throw new Error(`Gemini ${model} HTTP ${res.status}: ${errBody.slice(0, 150)}`);
      }

      const reader = res.body?.getReader();
      if (!reader) {
        throw new Error(`Gemini ${model} stream body unavailable`);
      }

      const decoder = new TextDecoder('utf-8');
      let buffer = '';
      let fullText = '';

      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });

        let newlineIdx;
        while ((newlineIdx = buffer.indexOf('\n')) !== -1) {
          const line = buffer.slice(0, newlineIdx).trim();
          buffer = buffer.slice(newlineIdx + 1);
          if (!line.startsWith('data:')) continue;

          const jsonStr = line.slice(5).trim();
          if (!jsonStr || jsonStr === '[DONE]') continue;

          try {
            const payload = JSON.parse(jsonStr);
            const parts = payload?.candidates?.[0]?.content?.parts || [];
            let chunkText = '';
            for (const p of parts) {
              if (p?.text) chunkText += p.text;
            }
            if (chunkText) {
              fullText += chunkText;
              onChunk?.(chunkText, fullText);
            }
          } catch {
            // Ignore partial/keepalive JSON lines
          }
        }
      }

      const finalResult = fullText.trim();
      if (!finalResult) {
        throw new Error(`Empty Gemini ${model} response`);
      }
      return finalResult;
    } catch (err) {
      lastError = err;
      if (err?.noRetry) break;
    } finally {
      clearTimeout(timer);
    }
  }

  throw lastError || new Error('Gemini API request failed');
}

async function callOpenAiCompatible(endpoint, headers, model, historyMessages, preferredLanguage) {
  const messages = [{ role: 'system', content: buildSystemPrompt(preferredLanguage) }, ...historyMessages];

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 20000);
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

export async function generateAiReply(historyRows, aiUserId, options = {}) {
  const { preferredLanguage = 'auto', onChunk } = options;

  if (env.geminiApiKey) {
    return callGeminiStream(historyRows, aiUserId, { preferredLanguage, onChunk });
  }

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

  if (env.openaiApiKey) {
    const reply = await callOpenAiCompatible(
      'https://api.openai.com/v1/chat/completions',
      { Authorization: `Bearer ${env.openaiApiKey}` },
      'gpt-4o-mini',
      historyMessages,
      preferredLanguage
    );
    onChunk?.(reply, reply);
    return reply;
  }

  const fallback = await callOpenAiCompatible(
    'https://text.pollinations.ai/openai',
    {},
    'openai',
    historyMessages,
    preferredLanguage
  );
  onChunk?.(fallback, fallback);
  return fallback;
}
