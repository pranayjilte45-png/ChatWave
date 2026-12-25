import { useState } from 'react';
import { Check, Copy, Sparkles, Square, Volume2 } from 'lucide-react';

export function detectSpeechLang(text, preferredBcp47 = '') {
  if (preferredBcp47 && preferredBcp47 !== 'auto') return preferredBcp47;
  const s = String(text || '');
  if (/[\u0900-\u097F]/.test(s)) return 'hi-IN'; // Devanagari (Hindi / Marathi)
  if (/[\u0B80-\u0BFF]/.test(s)) return 'ta-IN'; // Tamil
  if (/[\u0C00-\u0C7F]/.test(s)) return 'te-IN'; // Telugu
  if (/[\u0980-\u09FF]/.test(s)) return 'bn-IN'; // Bengali
  if (/[\u0A80-\u0AFF]/.test(s)) return 'gu-IN'; // Gujarati
  if (/[\u0A00-\u0A7F]/.test(s)) return 'pa-IN'; // Punjabi
  if (/[\u0C80-\u0CFF]/.test(s)) return 'kn-IN'; // Kannada
  if (/[\u0D00-\u0D7F]/.test(s)) return 'ml-IN'; // Malayalam
  if (/[\u0600-\u06FF]/.test(s)) return 'ar-SA'; // Arabic / Urdu script
  if (/[\u3040-\u30FF]/.test(s)) return 'ja-JP'; // Japanese
  if (/[\uAC00-\uD7AF]/.test(s)) return 'ko-KR'; // Korean
  if (/[\u4E00-\u9FFF]/.test(s)) return 'zh-CN'; // Chinese
  return 'en-IN';
}

export function stripMarkdownForSpeech(text) {
  return String(text || '')
    .replace(/```[\s\S]*?```/g, ' Code snippet provided. ')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/\*([^*]+)\*/g, '$1')
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/^[\s]*[-*•]\s+/gm, '')
    .replace(/[\u{1F300}-\u{1FAFF}]/gu, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function primeSpeechSynthesis() {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
  try {
    const u = new SpeechSynthesisUtterance(' ');
    u.volume = 0;
    u.rate = 2;
    window.speechSynthesis.speak(u);
  } catch {
    // ignore
  }
}

export function stopAiSpeech() {
  if (typeof window === 'undefined') return;
  try {
    window.ChatWaveNativeTTS?.stop?.();
  } catch {
    // ignore
  }
  if ('speechSynthesis' in window) {
    try {
      window.speechSynthesis.cancel();
    } catch {
      // ignore
    }
  }
}

function splitSpeechChunks(text, maxLen = 180) {
  const sentences = text.match(/[^.!?।\n]+[.!?।]?/g) || [text];
  const chunks = [];
  let current = '';
  for (const s of sentences) {
    const trimmed = s.trim();
    if (!trimmed) continue;
    if (current && current.length + 1 + trimmed.length > maxLen) {
      chunks.push(current);
      current = trimmed;
    } else {
      current = current ? `${current} ${trimmed}` : trimmed;
    }
  }
  if (current) chunks.push(current);
  return chunks.length > 0 ? chunks : [text];
}

export function speakAiText(text, preferredBcp47 = 'auto', callbacks = {}) {
  if (typeof window === 'undefined') {
    callbacks.onEnd?.();
    return false;
  }
  const clean = stripMarkdownForSpeech(text);
  if (!clean) {
    callbacks.onEnd?.();
    return false;
  }

  const lang = detectSpeechLang(clean, preferredBcp47);

  // Use native Android TTS bridge when running inside ChatWave-App APK
  if (window.ChatWaveNativeTTS?.speak) {
    try {
      callbacks.onStart?.();
      window.ChatWaveNativeTTS.speak(clean, lang);
      return true;
    } catch {
      // Fall through to web speechSynthesis
    }
  }

  if (!('speechSynthesis' in window)) {
    callbacks.onEnd?.();
    return false;
  }

  try {
    window.speechSynthesis.cancel();
    window.speechSynthesis.resume?.();
  } catch {
    // ignore
  }

  const voices = window.speechSynthesis.getVoices?.() || [];
  const exactVoice =
    voices.find((v) => v.lang?.toLowerCase() === lang.toLowerCase()) ||
    voices.find((v) => v.lang?.toLowerCase().startsWith(lang.split('-')[0].toLowerCase()));

  const chunks = splitSpeechChunks(clean);
  let idx = 0;
  let started = false;

  const speakNext = () => {
    if (idx >= chunks.length) {
      callbacks.onEnd?.();
      return;
    }
    const utterance = new SpeechSynthesisUtterance(chunks[idx]);
    utterance.lang = lang;
    utterance.rate = 1.02;
    if (exactVoice) utterance.voice = exactVoice;

    utterance.onstart = () => {
      if (!started) {
        started = true;
        callbacks.onStart?.();
      }
    };
    utterance.onend = () => {
      idx += 1;
      speakNext();
    };
    utterance.onerror = () => {
      callbacks.onEnd?.();
    };
    window.speechSynthesis.speak(utterance);
  };

  speakNext();
  return true;
}

function renderInlineFormatting(line, keyPrefix) {
  const tokenRegex = /(`[^`]+`|\*\*[^*]+\*\*|\*[^*]+\*)/g;
  const parts = [];
  let lastIndex = 0;
  let match;
  let idx = 0;

  while ((match = tokenRegex.exec(line)) !== null) {
    if (match.index > lastIndex) {
      parts.push(line.slice(lastIndex, match.index));
    }
    const token = match[0];
    if (token.startsWith('`') && token.endsWith('`')) {
      parts.push(
        <code
          key={`${keyPrefix}-c-${idx++}`}
          className="px-1.5 py-0.5 rounded-md bg-sky-500/15 dark:bg-sky-400/20 text-sky-800 dark:text-sky-200 font-mono text-[12.5px]"
        >
          {token.slice(1, -1)}
        </code>
      );
    } else if (token.startsWith('**') && token.endsWith('**')) {
      parts.push(
        <strong
          key={`${keyPrefix}-b-${idx++}`}
          className="font-extrabold text-[#03071E] dark:text-[#FFBA08]"
        >
          {token.slice(2, -2)}
        </strong>
      );
    } else if (token.startsWith('*') && token.endsWith('*')) {
      parts.push(<em key={`${keyPrefix}-i-${idx++}`}>{token.slice(1, -1)}</em>);
    }
    lastIndex = tokenRegex.lastIndex;
  }

  if (lastIndex < line.length) {
    parts.push(line.slice(lastIndex));
  }
  return parts;
}

function CodeBlock({ language, code }) {
  const [copied, setCopied] = useState(false);

  const handleCopy = () => {
    navigator.clipboard?.writeText?.(code).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  return (
    <div className="my-2 rounded-xl overflow-hidden border border-sky-500/30 bg-[#070b1e] text-[#f8fafc] shadow-sm">
      <div className="px-3 py-1.5 bg-[#0f172a] border-b border-white/10 flex items-center justify-between text-[11px]">
        <span className="font-mono font-bold uppercase tracking-wider text-sky-300">
          {language || 'code'}
        </span>
        <button
          type="button"
          onClick={handleCopy}
          className="inline-flex items-center gap-1 text-slate-300 hover:text-white cursor-pointer"
        >
          {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
          <span>{copied ? 'Copied' : 'Copy'}</span>
        </button>
      </div>
      <pre className="p-3 overflow-x-auto text-[12.5px] font-mono leading-relaxed">
        <code>{code}</code>
      </pre>
    </div>
  );
}

function renderMarkdownBlocks(text) {
  const raw = String(text || '');
  const segments = raw.split(/(```[\s\S]*?```)/g);
  const elements = [];

  segments.forEach((segment, segIdx) => {
    if (!segment) return;

    if (segment.startsWith('```') && segment.endsWith('```')) {
      const inner = segment.slice(3, -3);
      const firstNewline = inner.indexOf('\n');
      const language = firstNewline !== -1 ? inner.slice(0, firstNewline).trim() : '';
      const code = (firstNewline !== -1 ? inner.slice(firstNewline + 1) : inner).trim();
      elements.push(<CodeBlock key={`code-${segIdx}`} language={language} code={code} />);
      return;
    }

    const lines = segment.split('\n');
    let listBuffer = [];
    let listOrdered = false;

    const flushList = (keySuffix) => {
      if (listBuffer.length === 0) return;
      const Tag = listOrdered ? 'ol' : 'ul';
      elements.push(
        <Tag
          key={`list-${segIdx}-${keySuffix}`}
          className={`my-1.5 pl-5 space-y-1 ${listOrdered ? 'list-decimal' : 'list-disc'}`}
        >
          {listBuffer.map((item, idx) => (
            <li key={idx} className="leading-relaxed">
              {renderInlineFormatting(item, `li-${segIdx}-${keySuffix}-${idx}`)}
            </li>
          ))}
        </Tag>
      );
      listBuffer = [];
    };

    lines.forEach((line, lineIdx) => {
      const trimmed = line.trim();
      const bulletMatch = trimmed.match(/^[-*•]\s+(.+)$/);
      const numMatch = trimmed.match(/^\d+[.)]\s+(.+)$/);
      const headingMatch = trimmed.match(/^(#{1,3})\s+(.+)$/);

      if (bulletMatch) {
        if (listBuffer.length > 0 && listOrdered) flushList(lineIdx);
        listOrdered = false;
        listBuffer.push(bulletMatch[1]);
      } else if (numMatch) {
        if (listBuffer.length > 0 && !listOrdered) flushList(lineIdx);
        listOrdered = true;
        listBuffer.push(numMatch[1]);
      } else {
        flushList(lineIdx);
        if (!trimmed) {
          elements.push(<div key={`sp-${segIdx}-${lineIdx}`} className="h-1.5" />);
        } else if (headingMatch) {
          elements.push(
            <p
              key={`h-${segIdx}-${lineIdx}`}
              className="text-[14.5px] font-extrabold text-sky-700 dark:text-[#FFBA08] mt-1.5 mb-0.5"
            >
              {renderInlineFormatting(headingMatch[2], `h-${segIdx}-${lineIdx}`)}
            </p>
          );
        } else {
          elements.push(
            <p key={`p-${segIdx}-${lineIdx}`} className="leading-relaxed">
              {renderInlineFormatting(trimmed, `p-${segIdx}-${lineIdx}`)}
            </p>
          );
        }
      }
    });

    flushList('end');
  });

  return elements;
}

export default function AiMessageContent({
  content,
  isStreaming = false,
  preferredSpeechLang = 'auto',
}) {
  const [copied, setCopied] = useState(false);
  const [speaking, setSpeaking] = useState(false);

  const handleCopy = () => {
    navigator.clipboard?.writeText?.(content).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  const handleToggleSpeak = () => {
    if (speaking) {
      stopAiSpeech();
      setSpeaking(false);
      return;
    }
    speakAiText(content, preferredSpeechLang, {
      onStart: () => setSpeaking(true),
      onEnd: () => setSpeaking(false),
    });
  };

  return (
    <div className="space-y-2">
      {/* Attractive AI Card Header */}
      <div className="flex items-center justify-between gap-3 pb-1.5 border-b border-sky-500/20 dark:border-sky-400/20">
        <div className="inline-flex items-center gap-1.5">
          <span className="w-5 h-5 rounded-lg bg-gradient-to-br from-[#0ea5e9] via-[#6366f1] to-[#E85D04] text-white flex items-center justify-center shadow-xs">
            <Sparkles className="w-3 h-3" />
          </span>
          <span className="text-[11px] font-extrabold uppercase tracking-wider bg-gradient-to-r from-[#0284c7] via-[#4f46e5] to-[#DC2F02] dark:from-[#38bdf8] dark:via-[#a5b4fc] dark:to-[#FFBA08] bg-clip-text text-transparent">
            Pranay&apos;s AI
          </span>
          {isStreaming && (
            <span className="px-1.5 py-0.5 rounded-full bg-emerald-500/15 text-emerald-600 dark:text-emerald-300 text-[9px] font-extrabold animate-pulse">
              LIVE
            </span>
          )}
        </div>

        {!isStreaming && (
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={handleToggleSpeak}
              title={speaking ? 'Stop speaking' : 'Listen out loud'}
              aria-label={speaking ? 'Stop speaking' : 'Listen to AI response'}
              className={`px-2 py-0.5 rounded-lg text-[10.5px] font-bold inline-flex items-center gap-1 transition cursor-pointer ${
                speaking
                  ? 'bg-[#D00000] text-white'
                  : 'bg-sky-500/10 hover:bg-sky-500/20 text-sky-700 dark:text-sky-300'
              }`}
            >
              {speaking ? (
                <>
                  <Square className="w-2.5 h-2.5 fill-current" />
                  <span>Stop</span>
                </>
              ) : (
                <>
                  <Volume2 className="w-3 h-3" />
                  <span>Listen</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={handleCopy}
              title="Copy response"
              aria-label="Copy AI response"
              className="px-2 py-0.5 rounded-lg bg-black/5 hover:bg-black/10 dark:bg-white/10 dark:hover:bg-white/20 text-[10.5px] font-bold text-[#4b312b] dark:text-[#e2d2cd] inline-flex items-center gap-1 transition cursor-pointer"
            >
              {copied ? (
                <>
                  <Check className="w-3 h-3 text-emerald-500" />
                  <span>Copied</span>
                </>
              ) : (
                <>
                  <Copy className="w-3 h-3" />
                  <span>Copy</span>
                </>
              )}
            </button>
          </div>
        )}
      </div>

      {/* Formatted Rich AI Result */}
      <div className="text-[14px] space-y-1">
        {renderMarkdownBlocks(content)}
        {isStreaming && (
          <span className="inline-block w-2 h-4 ml-1 bg-[#E85D04] dark:bg-[#FFBA08] animate-pulse align-middle rounded-xs" />
        )}
      </div>
    </div>
  );
}
