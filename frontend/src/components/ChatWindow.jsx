import { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  Bot,
  Check,
  CheckCheck,
  Download,
  FileText,
  Film,
  Globe,
  Info,
  Loader2,
  Lock,
  Maximize2,
  MessageCircle,
  Mic,
  Paperclip,
  Phone,
  SendHorizontal,
  Sparkles,
  Square,
  Trash2,
  Video,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import {
  formatDayLabel,
  formatLastSeen,
  formatMessageTime,
  getDayKey,
} from '../utils/formatters';
import Avatar from './Avatar';
import CreatorBadge from './CreatorBadge';
import GroupInfoDrawer from './GroupInfoDrawer';
import GifPicker from './GifPicker';
import AiMessageContent, { primeSpeechSynthesis, speakAiText, stopAiSpeech } from './AiMessageContent';

const AI_LANGUAGES = [
  { id: 'auto', label: 'Auto (Any Language)', bcp47: 'en-IN', promptName: 'auto' },
  { id: 'Hindi', label: 'Hindi (हिंदी)', bcp47: 'hi-IN', promptName: 'Hindi' },
  { id: 'Hinglish', label: 'Hinglish', bcp47: 'hi-IN', promptName: 'Hinglish' },
  { id: 'English (India)', label: 'English (India)', bcp47: 'en-IN', promptName: 'English' },
  { id: 'English (US)', label: 'English (US)', bcp47: 'en-US', promptName: 'English' },
  { id: 'Marathi', label: 'Marathi (मराठी)', bcp47: 'mr-IN', promptName: 'Marathi' },
  { id: 'Tamil', label: 'Tamil (தமிழ்)', bcp47: 'ta-IN', promptName: 'Tamil' },
  { id: 'Telugu', label: 'Telugu (తెలుగు)', bcp47: 'te-IN', promptName: 'Telugu' },
  { id: 'Bengali', label: 'Bengali (বাংলা)', bcp47: 'bn-IN', promptName: 'Bengali' },
  { id: 'Gujarati', label: 'Gujarati (ગુજરાતી)', bcp47: 'gu-IN', promptName: 'Gujarati' },
  { id: 'Punjabi', label: 'Punjabi (ਪੰਜਾਬੀ)', bcp47: 'pa-IN', promptName: 'Punjabi' },
  { id: 'Urdu', label: 'Urdu (اردو)', bcp47: 'ur-PK', promptName: 'Urdu' },
  { id: 'Spanish', label: 'Spanish (Español)', bcp47: 'es-ES', promptName: 'Spanish' },
  { id: 'French', label: 'French (Français)', bcp47: 'fr-FR', promptName: 'French' },
  { id: 'German', label: 'German (Deutsch)', bcp47: 'de-DE', promptName: 'German' },
  { id: 'Arabic', label: 'Arabic (العربية)', bcp47: 'ar-SA', promptName: 'Arabic' },
  { id: 'Japanese', label: 'Japanese (日本語)', bcp47: 'ja-JP', promptName: 'Japanese' },
  { id: 'Korean', label: 'Korean (한국어)', bcp47: 'ko-KR', promptName: 'Korean' },
  { id: 'Chinese', label: 'Chinese (中文)', bcp47: 'zh-CN', promptName: 'Chinese' },
  { id: 'custom', label: 'Other Language...', bcp47: 'en-US', promptName: 'custom' },
];

const MAX_MEDIA_BYTES = 4 * 1024 * 1024; // 4 MB binary (~5.3 MB base64)

function formatRecordingTimer(totalSeconds) {
  const mins = Math.floor(totalSeconds / 60);
  const secs = totalSeconds % 60;
  return `${mins}:${String(secs).padStart(2, '0')}`;
}

function formatBytes(bytes) {
  if (!bytes || bytes < 1024) return `${bytes || 0} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

async function blobToWavDataUrl(blob) {
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return await readFileAsDataUrl(blob);

    const arrayBuffer = await blob.arrayBuffer();
    const audioCtx = new AudioCtx();
    let decoded;
    try {
      decoded = await audioCtx.decodeAudioData(arrayBuffer.slice(0));
    } finally {
      audioCtx.close().catch(() => {});
    }

    const numChannels = Math.max(1, decoded.numberOfChannels || 1);
    const srcRate = decoded.sampleRate || 44100;
    const srcLength = decoded.length;
    const targetRate = 16000;
    const ratio = srcRate / targetRate;
    const outLength = Math.max(1, Math.round(srcLength / ratio));

    const mono = new Float32Array(srcLength);
    for (let ch = 0; ch < numChannels; ch += 1) {
      const chData = decoded.getChannelData(ch);
      for (let i = 0; i < srcLength; i += 1) {
        mono[i] += chData[i] / numChannels;
      }
    }

    const wavBuffer = new ArrayBuffer(44 + outLength * 2);
    const view = new DataView(wavBuffer);
    const writeStr = (offset, str) => {
      for (let i = 0; i < str.length; i += 1) {
        view.setUint8(offset + i, str.charCodeAt(i));
      }
    };

    writeStr(0, 'RIFF');
    view.setUint32(4, 36 + outLength * 2, true);
    writeStr(8, 'WAVE');
    writeStr(12, 'fmt ');
    view.setUint32(16, 16, true);
    view.setUint16(20, 1, true);
    view.setUint16(22, 1, true);
    view.setUint32(24, targetRate, true);
    view.setUint32(28, targetRate * 2, true);
    view.setUint16(32, 2, true);
    view.setUint16(34, 16, true);
    writeStr(36, 'data');
    view.setUint32(40, outLength * 2, true);

    for (let i = 0; i < outLength; i += 1) {
      const pos = i * ratio;
      const idx = Math.floor(pos);
      const frac = pos - idx;
      const s0 = mono[Math.min(idx, srcLength - 1)] || 0;
      const s1 = mono[Math.min(idx + 1, srcLength - 1)] || s0;
      const sample = Math.max(-1, Math.min(1, s0 + (s1 - s0) * frac));
      view.setInt16(44 + i * 2, sample < 0 ? sample * 0x8000 : sample * 0x7fff, true);
    }

    const wavBlob = new Blob([wavBuffer], { type: 'audio/wav' });
    return await readFileAsDataUrl(wavBlob);
  } catch {
    return await readFileAsDataUrl(blob);
  }
}

function readFileAsDataUrl(fileOrBlob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Could not read file.'));
    reader.readAsDataURL(fileOrBlob);
  });
}

function compressImageIfLarge(file) {
  return new Promise((resolve, reject) => {
    if (file.type === 'image/gif' || file.size <= 1.5 * 1024 * 1024) {
      readFileAsDataUrl(file).then(resolve).catch(reject);
      return;
    }
    const img = new Image();
    const objectUrl = URL.createObjectURL(file);
    img.onload = () => {
      URL.revokeObjectURL(objectUrl);
      const maxDim = 1600;
      const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(img.width * scale));
      canvas.height = Math.max(1, Math.round(img.height * scale));
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        readFileAsDataUrl(file).then(resolve).catch(reject);
        return;
      }
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      resolve(canvas.toDataURL('image/jpeg', 0.85));
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error('Could not process image.'));
    };
    img.src = objectUrl;
  });
}

function pickSupportedAudioMimeType() {
  if (typeof MediaRecorder === 'undefined' || !MediaRecorder.isTypeSupported) return '';
  const candidates = [
    'audio/webm;codecs=opus',
    'audio/webm',
    'audio/mp4',
    'audio/ogg;codecs=opus',
    'audio/ogg',
  ];
  return candidates.find((type) => MediaRecorder.isTypeSupported(type)) || '';
}

export default function ChatWindow({
  conversation,
  messages,
  loadingMessages,
  messagesError,
  onRetryMessages,
  onSendMessage,
  onAddGroupMembers,
  onStartAiChat,
  onStartCall,
  onStartGroupCall,
  onJoinGroupCall,
  activeGroupCallState,
  onBack,
  onlineUserIds,
  isAiTyping,
  aiStreamingText = '',
  aiError,
}) {
  const { user } = useAuth();
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState('');
  const [groupInfoOpen, setGroupInfoOpen] = useState(false);
  const [gifPickerOpen, setGifPickerOpen] = useState(false);
  const [pendingMedia, setPendingMedia] = useState(null);
  const [previewModal, setPreviewModal] = useState(null);

  const [isRecording, setIsRecording] = useState(false);
  const [recordingSeconds, setRecordingSeconds] = useState(0);

  // Any-Language AI Voice Conversation State
  const [aiLanguage, setAiLanguage] = useState('auto');
  const [customAiLang, setCustomAiLang] = useState('');
  const [autoSpeakAi, setAutoSpeakAi] = useState(true);
  const [isVoiceListening, setIsVoiceListening] = useState(false);
  const [liveTranscript, setLiveTranscript] = useState('');

  const bottomRef = useRef(null);
  const inputRef = useRef(null);
  const mediaInputRef = useRef(null);
  const recorderRef = useRef(null);
  const recordingStreamRef = useRef(null);
  const recordingChunksRef = useRef([]);
  const recordingTimerRef = useRef(null);
  const recordingSecondsRef = useRef(0);
  const recordingActionRef = useRef('preview'); // 'preview' | 'send' | 'cancel'
  const recognitionRef = useRef(null);
  const lastSpokenAiMsgIdRef = useRef(null);
  const prevConvIdForSpeechRef = useRef(null);

  const cleanupRecording = () => {
    if (recordingTimerRef.current) {
      clearInterval(recordingTimerRef.current);
      recordingTimerRef.current = null;
    }
    if (recordingStreamRef.current) {
      recordingStreamRef.current.getTracks().forEach((t) => t.stop());
      recordingStreamRef.current = null;
    }
    recorderRef.current = null;
    recordingChunksRef.current = [];
    setIsRecording(false);
    setRecordingSeconds(0);
    recordingSecondsRef.current = 0;
  };

  const stopSpeechRecognition = () => {
    if (recognitionRef.current) {
      try {
        recognitionRef.current.abort();
      } catch {
        // ignore
      }
      recognitionRef.current = null;
    }
    setIsVoiceListening(false);
    setLiveTranscript('');
  };

  useEffect(() => {
    return () => {
      cleanupRecording();
      stopSpeechRecognition();
      stopAiSpeech();
    };
  }, []);

  useEffect(() => {
    cleanupRecording();
    stopSpeechRecognition();
    stopAiSpeech();
    setDraft('');
    setSendError('');
    setPendingMedia(null);
    setPreviewModal(null);
    setGroupInfoOpen(false);
    setGifPickerOpen(false);
    if (conversation) {
      inputRef.current?.focus();
    }
  }, [conversation?.id]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, conversation?.id, isAiTyping, aiStreamingText]);

  const activeLangOption =
    AI_LANGUAGES.find((l) => l.id === aiLanguage) || AI_LANGUAGES[0];
  const resolvedAiLanguage =
    aiLanguage === 'custom'
      ? customAiLang.trim() || 'auto'
      : activeLangOption.promptName;
  const resolvedSpeechBcp47 =
    aiLanguage === 'custom' ? 'auto' : aiLanguage === 'auto' ? 'auto' : activeLangOption.bcp47;

  // Auto-speak newly arrived AI replies when Auto-Speak is enabled
  useEffect(() => {
    const isCurrentAi = Boolean(
      conversation && !conversation.is_group && conversation.partner?.email === 'ai@chatwave.bot'
    );
    if (!isCurrentAi) return;

    if (prevConvIdForSpeechRef.current !== conversation.id) {
      prevConvIdForSpeechRef.current = conversation.id;
      const latest = messages[messages.length - 1];
      lastSpokenAiMsgIdRef.current = latest ? Number(latest.id) : null;
      return;
    }

    const latest = messages[messages.length - 1];
    if (!latest) return;
    const latestId = Number(latest.id);
    if (
      lastSpokenAiMsgIdRef.current !== latestId &&
      Number(latest.sender_id) !== Number(user?.id) &&
      latest.message_type === 'text'
    ) {
      lastSpokenAiMsgIdRef.current = latestId;
      if (autoSpeakAi && latest.content) {
        speakAiText(latest.content, resolvedSpeechBcp47);
      }
    }
  }, [messages, conversation, user?.id, autoSpeakAi, resolvedSpeechBcp47]);

  if (!conversation) {
    return (
      <section className="relative flex-1 h-full hidden md:flex flex-col items-center justify-center home-bg border-b-[6px] border-[#E85D04] px-8 text-center overflow-hidden">
        {/* 3D Floating Decorative Orbs */}
        <div className="pointer-events-none absolute top-14 left-16 w-28 h-28 rounded-full orb-3d opacity-35" />
        <div className="pointer-events-none absolute bottom-16 right-20 w-36 h-36 rounded-full orb-3d opacity-30" />

        <div className="relative z-10 flex flex-col items-center max-w-lg bg-white/85 dark:bg-[#03071E]/75 backdrop-blur-md p-8 rounded-3xl border border-white/30 dark:border-[#6A040F] shadow-2xl">
          <div className="perspective-card w-24 h-24 rounded-3xl bg-gradient-to-br from-[#FFBA08] via-[#E85D04] to-[#9D0208] flex items-center justify-center mb-6 shadow-[0_18px_36px_-8px_rgba(220,47,2,0.5),0_6px_0_#6A040F,inset_0_2px_2px_rgba(255,255,255,0.55)]">
            <MessageCircle className="w-11 h-11 text-white drop-shadow-md" />
          </div>

          <h2 className="text-3xl font-extrabold tracking-tight text-[#03071E] dark:text-[#fff8ef] mb-2.5">
            Welcome to ChatWave
          </h2>
          <p className="text-sm text-[#6b4d46] dark:text-[#d5beb6] leading-relaxed mb-6">
            Send and receive 1-to-1, group, GIF, or AI messages in real time. Select a conversation or start chatting with Pranay&apos;s AI.
          </p>

          <button
            type="button"
            onClick={() => onStartAiChat?.()}
            className="mb-6 px-5 py-2.5 rounded-2xl bg-gradient-to-r from-[#0ea5e9] via-[#6366f1] to-[#E85D04] text-white text-sm font-extrabold inline-flex items-center gap-2 shadow-[0_8px_20px_rgba(56,189,248,0.35),inset_0_1px_0_rgba(255,255,255,0.45)] hover:brightness-110 transition cursor-pointer"
          >
            <Bot className="w-4 h-4" />
            <span>Talk with Pranay&apos;s AI</span>
            <Sparkles className="w-4 h-4" />
          </button>

          <CreatorBadge variant="card" />

          <div className="mt-8 px-4 py-1.5 rounded-full bg-white/80 dark:bg-[#03071E]/80 border border-[#F48C06]/25 dark:border-[#6A040F] shadow-sm flex items-center gap-1.5 text-xs font-medium text-[#6A040F] dark:text-[#FAA307]">
            <Lock className="w-3.5 h-3.5 text-[#E85D04] dark:text-[#FFBA08]" />
            <span>Secured with JWT authentication &amp; MySQL persistence</span>
          </div>
        </div>
      </section>
    );
  }

  const isGroup = Boolean(conversation.is_group);
  const partner = conversation.partner;
  const isAi = !isGroup && partner?.email === 'ai@chatwave.bot';
  const members = conversation.members || [];
  const isOnline = !isGroup && (isAi || onlineUserIds.has(partner?.id));

  const onlineMemberCount = isGroup
    ? members.filter((m) => Number(m.id) === Number(user?.id) || onlineUserIds.has(m.id)).length
    : 0;

  const headerTitle = isGroup ? conversation.group_name : partner?.name || 'Unknown User';

  const handleSubmit = async (e) => {
    e?.preventDefault();
    if (sending) return;

    if (pendingMedia) {
      const caption = draft.trim();
      const content =
        pendingMedia.type === 'file'
          ? caption
            ? `${pendingMedia.fileName} — ${caption}`
            : pendingMedia.fileName
          : caption || (pendingMedia.type === 'audio' ? pendingMedia.defaultLabel || 'Voice note' : '');

      if (isAi && autoSpeakAi) {
        primeSpeechSynthesis();
      }
      setSending(true);
      setSendError('');
      try {
        await onSendMessage(conversation.id, {
          content,
          message_type: pendingMedia.type,
          media_url: pendingMedia.dataUrl,
          ...(isAi ? { ai_language: resolvedAiLanguage } : {}),
        });
        setPendingMedia(null);
        setDraft('');
        inputRef.current?.focus();
      } catch (err) {
        setSendError(err?.message || 'Failed to send media.');
      } finally {
        setSending(false);
      }
      return;
    }

    const content = draft.trim();
    if (!content) return;

    if (isAi && autoSpeakAi) {
      primeSpeechSynthesis();
    }
    setSending(true);
    setSendError('');
    try {
      await onSendMessage(conversation.id, {
        content,
        message_type: 'text',
        ...(isAi ? { ai_language: resolvedAiLanguage } : {}),
      });
      setDraft('');
      inputRef.current?.focus();
    } catch (err) {
      setSendError(err?.message || 'Failed to send message.');
    } finally {
      setSending(false);
    }
  };

  const handleMediaFileChange = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setSendError('');
    const mime = String(file.type || '').toLowerCase();
    let mediaType = 'file';
    if (mime.startsWith('image/')) mediaType = 'image';
    else if (mime.startsWith('video/')) mediaType = 'video';
    else if (mime.startsWith('audio/')) mediaType = 'audio';

    if (mediaType !== 'image' && file.size > MAX_MEDIA_BYTES) {
      setSendError(`File "${file.name}" is too large (${formatBytes(file.size)}). Max size is 4 MB.`);
      return;
    }

    try {
      const dataUrl =
        mediaType === 'image' ? await compressImageIfLarge(file) : await readFileAsDataUrl(file);
      if (dataUrl.length > 5500000) {
        setSendError('Selected file is too large to send (max ~4 MB).');
        return;
      }
      setGifPickerOpen(false);
      setPendingMedia({
        type: mediaType,
        dataUrl,
        fileName: file.name || 'Attachment',
        fileSizeLabel: formatBytes(file.size),
      });
    } catch (err) {
      setSendError(err?.message || 'Failed to load selected file.');
    }
  };

  const handleStartRecording = async () => {
    if (isRecording || sending) return;
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      setSendError('Voice note recording is not supported in this browser (requires HTTPS).');
      return;
    }

    setSendError('');
    setGifPickerOpen(false);
    if (isAi && autoSpeakAi) {
      primeSpeechSynthesis();
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mimeType = pickSupportedAudioMimeType();
      const recorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);

      recordingStreamRef.current = stream;
      recorderRef.current = recorder;
      recordingChunksRef.current = [];
      recordingActionRef.current = 'preview';
      recordingSecondsRef.current = 0;
      setRecordingSeconds(0);
      setIsRecording(true);

      recorder.ondataavailable = (event) => {
        if (event.data && event.data.size > 0) {
          recordingChunksRef.current.push(event.data);
        }
      };

      recorder.onstop = async () => {
        const action = recordingActionRef.current;
        const durationSec = recordingSecondsRef.current;
        const chunks = [...recordingChunksRef.current];
        const finalType = recorder.mimeType || mimeType || 'audio/webm';
        cleanupRecording();

        if (action === 'cancel' || chunks.length === 0) {
          return;
        }

        const blob = new Blob(chunks, { type: finalType });
        if (blob.size > MAX_MEDIA_BYTES) {
          setSendError('Voice note is too long (max ~4 MB). Please record a shorter clip.');
          return;
        }

        try {
          const dataUrl = await blobToWavDataUrl(blob);
          const label = `Voice note (${formatRecordingTimer(Math.max(1, durationSec))})`;

          if (action === 'send') {
            setSending(true);
            try {
              await onSendMessage(conversation.id, {
                content: label,
                message_type: 'audio',
                media_url: dataUrl,
                ...(isAi ? { ai_language: resolvedAiLanguage } : {}),
              });
            } catch (err) {
              setSendError(err?.message || 'Failed to send voice note.');
            } finally {
              setSending(false);
            }
          } else {
            setPendingMedia({
              type: 'audio',
              dataUrl,
              fileName: label,
              defaultLabel: label,
              fileSizeLabel: formatBytes(blob.size),
            });
          }
        } catch (err) {
          setSendError(err?.message || 'Failed to process voice note.');
        }
      };

      recorder.start(250);
      recordingTimerRef.current = setInterval(() => {
        recordingSecondsRef.current += 1;
        setRecordingSeconds(recordingSecondsRef.current);
        if (recordingSecondsRef.current >= 180) {
          recordingActionRef.current = 'preview';
          recorderRef.current?.stop();
        }
      }, 1000);
    } catch {
      cleanupRecording();
      setSendError('Microphone permission denied or unavailable.');
    }
  };

  const handleToggleAiVoiceChat = () => {
    if (isVoiceListening) {
      if (recognitionRef.current) {
        try {
          recognitionRef.current.stop();
        } catch {
          stopSpeechRecognition();
        }
      }
      return;
    }

    if (isRecording) {
      handleStopRecording('send');
      return;
    }

    stopAiSpeech();
    if (autoSpeakAi) {
      primeSpeechSynthesis();
    }
    const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRec) {
      handleStartRecording();
      return;
    }

    setSendError('');
    setGifPickerOpen(false);
    const recognition = new SpeechRec();
    recognition.lang =
      aiLanguage === 'auto' || aiLanguage === 'custom'
        ? navigator.language || 'en-IN'
        : activeLangOption.bcp47;
    recognition.interimResults = true;
    recognition.continuous = false;
    recognition.maxAlternatives = 1;

    let finalTranscript = '';

    recognition.onstart = () => {
      setIsVoiceListening(true);
      setLiveTranscript('');
    };

    recognition.onresult = (event) => {
      let interim = '';
      for (let i = event.resultIndex; i < event.results.length; i += 1) {
        const piece = event.results[i][0]?.transcript || '';
        if (event.results[i].isFinal) {
          finalTranscript += `${piece} `;
        } else {
          interim += piece;
        }
      }
      setLiveTranscript((finalTranscript + interim).trim());
    };

    recognition.onerror = (event) => {
      stopSpeechRecognition();
      if (event.error === 'not-allowed' || event.error === 'service-not-allowed') {
        setSendError('Microphone permission denied. Please allow mic access or use Voice Note.');
      } else if (event.error === 'no-speech') {
        setSendError("Didn't hear any speech — tap Voice Chat and speak clearly, or use Voice Note.");
      } else if (event.error !== 'aborted') {
        handleStartRecording();
      }
    };

    recognition.onend = async () => {
      const spokenText = finalTranscript.trim();
      setIsVoiceListening(false);
      setLiveTranscript('');
      recognitionRef.current = null;
      if (!spokenText || sending) return;

      setSending(true);
      setSendError('');
      try {
        await onSendMessage(conversation.id, {
          content: spokenText,
          message_type: 'text',
          ai_language: resolvedAiLanguage,
        });
      } catch (err) {
        setSendError(err?.message || 'Failed to send voice message to AI.');
      } finally {
        setSending(false);
      }
    };

    recognitionRef.current = recognition;
    try {
      recognition.start();
    } catch {
      stopSpeechRecognition();
      handleStartRecording();
    }
  };

  const handleStopRecording = (action = 'preview') => {
    if (!recorderRef.current) return;
    recordingActionRef.current = action;
    try {
      if (recorderRef.current.state !== 'inactive') {
        recorderRef.current.stop();
      } else {
        cleanupRecording();
      }
    } catch {
      cleanupRecording();
    }
  };

  const handleSendGif = async (mediaUrl) => {
    if (!mediaUrl || sending) return;
    setSending(true);
    setSendError('');
    try {
      const caption = draft.trim();
      await onSendMessage(conversation.id, {
        content: caption,
        message_type: 'gif',
        media_url: mediaUrl,
      });
      setDraft('');
      setGifPickerOpen(false);
      inputRef.current?.focus();
    } catch (err) {
      setSendError(err?.message || 'Failed to send GIF.');
    } finally {
      setSending(false);
    }
  };

  const handleKeyDown = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSubmit();
    }
  };

  return (
    <section className="flex-1 h-full flex flex-col min-w-0 bg-[#f6ede4] dark:bg-[#03071E]">
      {/* 3D Chat Header */}
      <header className="h-[64px] px-3 sm:px-5 bg-gradient-to-b from-[#fffaf4] to-[#f4e5d5] dark:from-[#1b0820] dark:to-[#0d0a24] border-b border-[#eddcc9] dark:border-[#370617] shadow-[0_2px_8px_rgba(55,6,23,0.08),inset_0_1px_0_rgba(255,255,255,0.85)] dark:shadow-[0_2px_10px_rgba(0,0,0,0.45),inset_0_1px_0_rgba(255,186,8,0.1)] flex items-center justify-between shrink-0 z-10">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onBack}
            aria-label="Back to conversations"
            className="md:hidden p-1.5 -ml-1 rounded-xl bg-white/80 dark:bg-[#370617] text-[#6A040F] dark:text-[#FFBA08] shadow-sm cursor-pointer"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>

          <button
            type="button"
            onClick={() => isGroup && setGroupInfoOpen(true)}
            className={`flex items-center gap-3 min-w-0 text-left ${
              isGroup ? 'cursor-pointer group' : 'cursor-default'
            }`}
          >
            <Avatar
              name={headerTitle}
              seed={isGroup ? `group:${conversation.id}` : partner?.email}
              src={isGroup ? null : partner?.avatar_url}
              isGroup={isGroup}
              isAi={isAi}
              size="sm"
              online={isOnline}
            />

            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <h2 className="text-[15px] font-bold text-[#03071E] dark:text-[#fff8ef] truncate group-hover:text-[#DC2F02] dark:group-hover:text-[#FFBA08] transition">
                  {headerTitle}
                </h2>
                {isAi && (
                  <span className="px-1.5 py-0.5 rounded-md bg-sky-100 dark:bg-sky-950 text-[9px] font-extrabold uppercase tracking-wider text-sky-700 dark:text-sky-300 shrink-0">
                    AI Assistant
                  </span>
                )}
              </div>
              <p className="text-xs truncate">
                {isGroup ? (
                  <span className="text-[#7a5850] dark:text-[#cbb5ad]">
                    {members.length} members • {onlineMemberCount} online
                  </span>
                ) : isAi ? (
                  isAiTyping ? (
                    <span className="text-sky-600 dark:text-sky-400 font-bold">
                      thinking &amp; typing...
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1.5 text-sky-600 dark:text-sky-400 font-bold">
                      <span className="w-2 h-2 rounded-full bg-[#25d366] shadow-[0_0_6px_#25d366]" />
                      Always online • Ask me anything
                    </span>
                  )
                ) : isOnline ? (
                  <span className="inline-flex items-center gap-1.5 text-[#E85D04] dark:text-[#FFBA08] font-bold">
                    <span className="w-2 h-2 rounded-full bg-[#25d366] shadow-[0_0_6px_#25d366]" />
                    Online now
                  </span>
                ) : (
                  <span className="text-[#7a5850] dark:text-[#cbb5ad]">
                    {partner?.last_seen
                      ? formatLastSeen(partner.last_seen)
                      : partner?.about || 'offline'}
                  </span>
                )}
              </p>
            </div>
          </button>
        </div>

        {isGroup ? (
          <div className="flex items-center gap-1.5">
            {activeGroupCallState?.active ? (
              <button
                type="button"
                onClick={() => onJoinGroupCall?.(conversation, activeGroupCallState.callType)}
                className="px-3 py-1.5 rounded-full bg-[#25d366] hover:bg-[#1ea952] text-white text-xs font-extrabold inline-flex items-center gap-1.5 shadow-[0_3px_10px_rgba(37,211,102,0.45)] animate-pulse cursor-pointer"
              >
                <Video className="w-3.5 h-3.5" />
                <span>Join Call ({activeGroupCallState.participantCount})</span>
              </button>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => onStartGroupCall?.(conversation, 'audio')}
                  title="Start group voice call"
                  aria-label="Start group voice call"
                  className="p-2 rounded-xl bg-white/85 dark:bg-[#370617] text-[#DC2F02] dark:text-[#FFBA08] border border-[#E85D04]/30 shadow-sm hover:bg-[#E85D04] hover:text-white transition cursor-pointer"
                >
                  <Phone className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => onStartGroupCall?.(conversation, 'video')}
                  title="Start group video call"
                  aria-label="Start group video call"
                  className="p-2 rounded-xl bg-gradient-to-b from-[#FAA307] to-[#DC2F02] text-white shadow-[0_3px_8px_rgba(220,47,2,0.35),inset_0_1px_0_rgba(255,255,255,0.45)] hover:brightness-110 transition cursor-pointer"
                >
                  <Video className="w-4 h-4" />
                </button>
              </>
            )}

            <button
              type="button"
              onClick={() => setGroupInfoOpen(true)}
              title="Group info & add members"
              aria-label="Group info"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/85 dark:bg-[#370617] text-xs font-bold text-[#DC2F02] dark:text-[#FFBA08] border border-[#E85D04]/30 shadow-sm hover:brightness-95 transition cursor-pointer"
            >
              <Info className="w-4 h-4" />
              <span className="hidden sm:inline">Group Info</span>
            </button>
          </div>
        ) : (
          <div className="flex items-center gap-2">
            {!isAi && (
              <>
                <button
                  type="button"
                  onClick={() => onStartCall?.(conversation, 'audio')}
                  title={isOnline ? 'Start voice call' : 'Voice call (user offline)'}
                  aria-label="Voice call"
                  className="p-2 rounded-xl bg-white/85 dark:bg-[#370617] text-[#DC2F02] dark:text-[#FFBA08] border border-[#E85D04]/30 shadow-sm hover:bg-[#E85D04] hover:text-white dark:hover:bg-[#E85D04] dark:hover:text-white transition cursor-pointer"
                >
                  <Phone className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => onStartCall?.(conversation, 'video')}
                  title={isOnline ? 'Start video call' : 'Video call (user offline)'}
                  aria-label="Video call"
                  className="p-2 rounded-xl bg-gradient-to-b from-[#FAA307] to-[#DC2F02] text-white shadow-[0_3px_8px_rgba(220,47,2,0.35),inset_0_1px_0_rgba(255,255,255,0.45)] hover:brightness-110 transition cursor-pointer"
                >
                  <Video className="w-4 h-4" />
                </button>
              </>
            )}

            {isAi && (
              <button
                type="button"
                onClick={handleToggleAiVoiceChat}
                title={
                  isVoiceListening || isRecording
                    ? 'Stop & send voice to AI'
                    : 'Talk in voice with AI (any language)'
                }
                aria-label="Talk in voice with AI"
                className={`px-3 py-1.5 rounded-full text-xs font-extrabold inline-flex items-center gap-1.5 transition cursor-pointer shadow-sm ${
                  isVoiceListening || isRecording
                    ? 'bg-[#D00000] text-white animate-pulse'
                    : 'bg-gradient-to-r from-[#0ea5e9] via-[#6366f1] to-[#E85D04] text-white hover:brightness-110'
                }`}
              >
                <Mic className="w-3.5 h-3.5" />
                <span>{isVoiceListening || isRecording ? 'Listening...' : 'Voice Chat'}</span>
              </button>
            )}

            {partner?.about && (
              <p className="hidden lg:block text-xs font-medium text-[#6A040F] dark:text-[#FAA307] max-w-[220px] truncate bg-white/80 dark:bg-[#370617]/70 px-3.5 py-1.5 rounded-full shadow-[0_2px_6px_rgba(55,6,23,0.06),inset_0_1px_0_rgba(255,255,255,0.9)] dark:shadow-sm">
                {partner.about}
              </p>
            )}
          </div>
        )}
      </header>

      {/* Any-Language Voice & Speech Bar for Pranay's AI */}
      {isAi && (
        <div className="px-3 sm:px-5 py-2 bg-gradient-to-r from-[#eef6ff] via-[#f5f3ff] to-[#fff5e8] dark:from-[#08152e] dark:via-[#140d2b] dark:to-[#1e0a16] border-b border-sky-500/20 dark:border-sky-400/20 flex flex-wrap items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="inline-flex items-center gap-1 text-[11px] font-extrabold text-sky-700 dark:text-sky-300">
              <Globe className="w-3.5 h-3.5" />
              AI Voice Language:
            </span>
            <select
              value={aiLanguage}
              onChange={(e) => setAiLanguage(e.target.value)}
              aria-label="Select AI reply and voice language"
              className="px-2.5 py-1 rounded-xl bg-white dark:bg-[#03071E] border border-sky-500/30 dark:border-sky-400/30 text-xs font-bold text-[#03071E] dark:text-[#fff8ef] outline-none cursor-pointer"
            >
              {AI_LANGUAGES.map((lang) => (
                <option key={lang.id} value={lang.id}>
                  {lang.label}
                </option>
              ))}
            </select>

            {aiLanguage === 'custom' && (
              <input
                type="text"
                value={customAiLang}
                onChange={(e) => setCustomAiLang(e.target.value)}
                placeholder="Type any language (e.g. Nepali)"
                className="px-2.5 py-1 rounded-xl bg-white dark:bg-[#03071E] border border-[#E85D04]/40 text-xs text-[#03071E] dark:text-[#fff8ef] outline-none w-44"
              />
            )}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                if (autoSpeakAi) stopAiSpeech();
                setAutoSpeakAi((prev) => !prev);
              }}
              title={autoSpeakAi ? 'Auto-speak AI replies is ON' : 'Auto-speak AI replies is OFF'}
              className={`px-2.5 py-1 rounded-xl text-[11px] font-extrabold inline-flex items-center gap-1 border transition cursor-pointer ${
                autoSpeakAi
                  ? 'bg-emerald-500/15 border-emerald-500/35 text-emerald-700 dark:text-emerald-300'
                  : 'bg-white/75 dark:bg-[#03071E] border-black/10 dark:border-white/15 text-[#6b4d46] dark:text-[#cbb5ad]'
              }`}
            >
              {autoSpeakAi ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
              <span>{autoSpeakAi ? 'Voice Reply ON' : 'Voice Reply OFF'}</span>
            </button>
          </div>
        </div>
      )}

      {/* Live SpeechRecognition Listening Indicator */}
      {isAi && isVoiceListening && (
        <div className="px-4 py-2.5 bg-gradient-to-r from-[#0ea5e9] via-[#6366f1] to-[#E85D04] text-white flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="w-3 h-3 rounded-full bg-white animate-ping shrink-0" />
            <div className="min-w-0">
              <p className="text-xs font-extrabold">
                Listening in {aiLanguage === 'auto' ? 'Auto Language' : resolvedAiLanguage}... Speak now!
              </p>
              {liveTranscript && (
                <p className="text-xs text-white/90 truncate italic">&ldquo;{liveTranscript}&rdquo;</p>
              )}
            </div>
          </div>
          <button
            type="button"
            onClick={stopSpeechRecognition}
            className="px-2.5 py-1 rounded-lg bg-black/25 hover:bg-black/40 text-xs font-bold shrink-0 cursor-pointer"
          >
            Cancel
          </button>
        </div>
      )}

      {/* Messages Area */}
      <div className="relative flex-1 overflow-y-auto chat-wallpaper px-3 sm:px-6 md:px-10 py-4">
        {loadingMessages ? (
          <div className="h-full flex flex-col items-center justify-center gap-2 text-sm text-[#7a5850] dark:text-[#cbb5ad]">
            <Loader2 className="w-6 h-6 animate-spin text-[#E85D04]" />
            <span>Loading messages...</span>
          </div>
        ) : messagesError ? (
          <div className="h-full flex flex-col items-center justify-center text-center">
            <p className="text-sm text-[#D00000] dark:text-[#FFBA08] mb-3">{messagesError}</p>
            <button
              type="button"
              onClick={onRetryMessages}
              className="btn-3d px-4 py-1.5 rounded-xl text-white text-xs font-bold cursor-pointer"
            >
              Retry
            </button>
          </div>
        ) : messages.length === 0 ? (
          <div className="h-full flex items-center justify-center">
            <div className="card-3d bg-white/95 dark:bg-[#111330]/95 backdrop-blur-sm px-6 py-4 rounded-2xl text-center max-w-xs border border-[#F48C06]/25 dark:border-[#6A040F]">
              <p className="text-sm font-bold text-[#03071E] dark:text-[#fff8ef]">
                {isGroup ? `Welcome to ${headerTitle}!` : `Say hello to ${headerTitle}!`}
              </p>
              <p className="text-xs text-[#7a5850] dark:text-[#cbb5ad] mt-1">
                Messages are saved to MySQL and delivered instantly.
              </p>
            </div>
          </div>
        ) : (
          <div className="space-y-2">
            {messages.map((msg, index) => {
              const isOwn = Number(msg.sender_id) === Number(user?.id);
              const prevMsg = index > 0 ? messages[index - 1] : null;
              const showDateDivider =
                !prevMsg || getDayKey(prevMsg.created_at) !== getDayKey(msg.created_at);
              const showSenderLabel =
                isGroup &&
                !isOwn &&
                (!prevMsg ||
                  showDateDivider ||
                  Number(prevMsg.sender_id) !== Number(msg.sender_id));

              return (
                <div key={msg.id}>
                  {showDateDivider && (
                    <div className="flex justify-center my-3.5">
                      <span className="px-4 py-1 rounded-full bg-white/95 dark:bg-[#370617] text-[#6A040F] dark:text-[#FFBA08] text-[11px] font-bold shadow-[0_3px_8px_rgba(55,6,23,0.1),inset_0_1px_0_rgba(255,255,255,0.9)] dark:shadow-[0_3px_8px_rgba(0,0,0,0.45)] uppercase tracking-wide">
                        {formatDayLabel(msg.created_at)}
                      </span>
                    </div>
                  )}

                  <div className={`flex ${isOwn ? 'justify-end' : 'justify-start'}`}>
                    <div
                      className={`relative px-3.5 py-2 rounded-2xl text-[14.2px] leading-snug break-words ${
                        !isOwn && isAi
                          ? 'max-w-[90%] sm:max-w-[78%] bubble-3d-other border border-sky-500/35 dark:border-sky-400/30 shadow-[0_8px_24px_-6px_rgba(14,165,233,0.22)] text-[#03071E] dark:text-[#fff8ef] rounded-tl-none'
                          : isOwn
                            ? 'max-w-[82%] sm:max-w-[70%] bubble-3d-own text-[#03071E] dark:text-[#fff8ef] rounded-tr-none'
                            : 'max-w-[82%] sm:max-w-[70%] bubble-3d-other text-[#03071E] dark:text-[#fff8ef] rounded-tl-none'
                      }`}
                    >
                      {showSenderLabel && (
                        <p className="text-[11px] font-extrabold text-[#DC2F02] dark:text-[#FFBA08] mb-1">
                          {msg.sender_name || 'Member'}
                        </p>
                      )}
                      {msg.message_type === 'gif' && msg.media_url ? (
                        <div className="space-y-1.5">
                          <img
                            src={msg.media_url}
                            alt={msg.content || 'Animated GIF'}
                            loading="lazy"
                            onClick={() =>
                              setPreviewModal({
                                type: 'image',
                                url: msg.media_url,
                                title: msg.content || 'Animated GIF',
                              })
                            }
                            className="rounded-xl max-w-[230px] sm:max-w-[270px] max-h-[260px] w-full object-cover bg-black/15 shadow-sm cursor-pointer hover:brightness-95 transition"
                          />
                          {msg.content && (
                            <p className="whitespace-pre-wrap pt-0.5">{msg.content}</p>
                          )}
                        </div>
                      ) : msg.message_type === 'image' && msg.media_url ? (
                        <div className="space-y-1.5">
                          <img
                            src={msg.media_url}
                            alt={msg.content || 'Shared photo'}
                            loading="lazy"
                            onClick={() =>
                              setPreviewModal({
                                type: 'image',
                                url: msg.media_url,
                                title: msg.content || 'Shared photo',
                              })
                            }
                            className="rounded-xl max-w-[240px] sm:max-w-[280px] max-h-[300px] w-full object-cover bg-black/10 shadow-sm cursor-pointer hover:brightness-95 transition"
                          />
                          {msg.content && (
                            <p className="whitespace-pre-wrap pt-0.5">{msg.content}</p>
                          )}
                        </div>
                      ) : msg.message_type === 'video' && msg.media_url ? (
                        <div className="space-y-1.5">
                          <div className="relative">
                            <video
                              src={msg.media_url}
                              controls
                              playsInline
                              preload="metadata"
                              className="rounded-xl max-w-[240px] sm:max-w-[290px] max-h-[260px] w-full bg-black shadow-sm"
                            />
                            <button
                              type="button"
                              onClick={() =>
                                setPreviewModal({
                                  type: 'video',
                                  url: msg.media_url,
                                  title: msg.content || 'Shared video',
                                })
                              }
                              title="Open fullscreen preview"
                              aria-label="Open fullscreen video preview"
                              className="absolute top-2 right-2 p-1.5 rounded-lg bg-black/65 hover:bg-black/85 text-white transition cursor-pointer"
                            >
                              <Maximize2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                          {msg.content && (
                            <p className="whitespace-pre-wrap pt-0.5">{msg.content}</p>
                          )}
                        </div>
                      ) : msg.message_type === 'audio' && msg.media_url ? (
                        <div className="space-y-1.5 min-w-[215px] sm:min-w-[250px]">
                          <div className="flex items-center gap-2 text-xs font-bold text-[#DC2F02] dark:text-[#FFBA08]">
                            <span className="w-6 h-6 rounded-full bg-[#E85D04]/15 dark:bg-[#FFBA08]/15 flex items-center justify-center shrink-0">
                              <Mic className="w-3.5 h-3.5" />
                            </span>
                            <span className="truncate">{msg.content || 'Voice note'}</span>
                          </div>
                          <audio
                            src={msg.media_url}
                            controls
                            preload="metadata"
                            className="w-full h-9"
                          />
                        </div>
                      ) : msg.message_type === 'file' && msg.media_url ? (
                        <div className="flex items-center gap-2.5 p-2 rounded-xl bg-black/5 dark:bg-white/10 min-w-[200px]">
                          <span className="w-9 h-9 rounded-xl bg-[#E85D04]/20 text-[#DC2F02] dark:text-[#FFBA08] flex items-center justify-center shrink-0">
                            <FileText className="w-5 h-5" />
                          </span>
                          <div className="flex-1 min-w-0">
                            <p className="text-xs font-bold truncate">
                              {msg.content || 'Attachment'}
                            </p>
                            <p className="text-[10px] opacity-75">Tap download to save</p>
                          </div>
                          <a
                            href={msg.media_url}
                            download={msg.content ? msg.content.split(' — ')[0] : 'chatwave-file'}
                            title="Download file"
                            className="p-2 rounded-lg bg-[#E85D04] hover:bg-[#DC2F02] text-white transition shrink-0"
                          >
                            <Download className="w-4 h-4" />
                          </a>
                        </div>
                      ) : !isOwn && isAi ? (
                        <AiMessageContent
                          content={msg.content}
                          preferredSpeechLang={resolvedSpeechBcp47}
                        />
                      ) : (
                        <span className="whitespace-pre-wrap">{msg.content}</span>
                      )}
                      <span
                        className={`inline-flex items-center gap-1 float-right ml-2.5 mt-1.5 text-[11px] select-none ${
                          isOwn
                            ? 'text-[#7f4b28] dark:text-[#ffd7a3]'
                            : 'text-[#84625a] dark:text-[#b29d97]'
                        }`}
                      >
                        <span>{formatMessageTime(msg.created_at)}</span>
                        {isOwn &&
                          (msg.status === 'read' ? (
                            <CheckCheck className="w-3.5 h-3.5 text-[#0284c7] dark:text-[#FFBA08]" />
                          ) : (
                            <Check className="w-3.5 h-3.5 text-[#7f4b28] dark:text-[#ffd7a3]" />
                          ))}
                      </span>
                    </div>
                  </div>
                </div>
              );
            })}
            {isAiTyping && aiStreamingText ? (
              <div className="flex justify-start">
                <div className="max-w-[90%] sm:max-w-[78%] px-3.5 py-2.5 rounded-2xl rounded-tl-none bubble-3d-other border border-sky-500/40 dark:border-sky-400/35 shadow-[0_8px_24px_-6px_rgba(14,165,233,0.28)] text-[#03071E] dark:text-[#fff8ef]">
                  <AiMessageContent
                    content={aiStreamingText}
                    isStreaming
                    preferredSpeechLang={resolvedSpeechBcp47}
                  />
                </div>
              </div>
            ) : (
              isAiTyping && (
                <div className="flex justify-start">
                  <div className="bubble-3d-other px-4 py-2.5 rounded-2xl rounded-tl-none border border-sky-500/30 inline-flex items-center gap-2 text-xs font-bold text-[#03071E] dark:text-[#FFBA08]">
                    <Bot className="w-4 h-4 text-sky-500 animate-bounce" />
                    <span>Pranay&apos;s AI is thinking...</span>
                  </div>
                </div>
              )
            )}
            <div ref={bottomRef} />
          </div>
        )}
      </div>

      {/* Send / AI error banner */}
      {(sendError || aiError) && (
        <div className="px-4 py-1.5 bg-red-50 dark:bg-[#370617] border-t border-[#D00000]/40 text-xs text-[#9D0208] dark:text-[#FFBA08] flex items-center justify-between">
          <span>{sendError || aiError}</span>
          {sendError && (
            <button
              type="button"
              onClick={() => setSendError('')}
              className="font-semibold underline cursor-pointer"
            >
              Dismiss
            </button>
          )}
        </div>
      )}

      {/* Pre-Send Media / Voice Note Preview */}
      {pendingMedia && (
        <div className="px-3 sm:px-4 py-2.5 bg-[#fff8ee] dark:bg-[#140c28] border-t border-[#eddcc9] dark:border-[#370617] flex items-center gap-3 shrink-0">
          <div className="shrink-0">
            {pendingMedia.type === 'image' && (
              <img
                src={pendingMedia.dataUrl}
                alt={pendingMedia.fileName}
                onClick={() =>
                  setPreviewModal({
                    type: 'image',
                    url: pendingMedia.dataUrl,
                    title: pendingMedia.fileName,
                  })
                }
                className="w-16 h-16 rounded-xl object-cover border border-[#E85D04]/40 cursor-pointer"
              />
            )}
            {pendingMedia.type === 'video' && (
              <video
                src={pendingMedia.dataUrl}
                controls
                className="w-28 h-16 rounded-xl object-cover bg-black border border-[#E85D04]/40"
              />
            )}
            {pendingMedia.type === 'audio' && (
              <audio src={pendingMedia.dataUrl} controls className="h-9 max-w-[220px] sm:max-w-[260px]" />
            )}
            {pendingMedia.type === 'file' && (
              <div className="w-12 h-12 rounded-xl bg-[#E85D04]/15 text-[#DC2F02] dark:text-[#FFBA08] flex items-center justify-center">
                <FileText className="w-6 h-6" />
              </div>
            )}
          </div>

          <div className="flex-1 min-w-0">
            <p className="text-xs font-extrabold text-[#03071E] dark:text-[#fff8ef] truncate">
              {pendingMedia.fileName}
            </p>
            <p className="text-[11px] text-[#7a5850] dark:text-[#cbb5ad]">
              {pendingMedia.fileSizeLabel} • Ready to send (add optional caption below)
            </p>
          </div>

          <button
            type="button"
            onClick={() => setPendingMedia(null)}
            title="Remove attachment"
            aria-label="Remove attachment"
            className="p-1.5 rounded-lg bg-black/5 hover:bg-red-500/20 text-[#9D0208] dark:text-[#FFBA08] transition cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* GIF Picker Panel */}
      <GifPicker
        open={gifPickerOpen}
        onClose={() => setGifPickerOpen(false)}
        onSendGif={handleSendGif}
        sending={sending}
      />

      {/* 3D Message Input Bar */}
      <form
        onSubmit={handleSubmit}
        className="px-3 sm:px-4 py-3 bg-gradient-to-b from-[#fffaf4] to-[#f4e5d5] dark:from-[#1b0820] dark:to-[#0d0a24] border-t border-[#eddcc9] dark:border-[#370617] flex items-end gap-2 shrink-0"
      >
        <input
          ref={mediaInputRef}
          type="file"
          accept="image/*,video/*,audio/*,.pdf,.doc,.docx,.txt,.zip"
          onChange={handleMediaFileChange}
          className="hidden"
        />

        {isRecording ? (
          <div className="flex-1 flex items-center justify-between gap-2 bg-white dark:bg-[#03071E] border border-[#D00000]/50 rounded-2xl px-3.5 py-2 shadow-sm">
            <div className="flex items-center gap-2.5 min-w-0">
              <span className="w-2.5 h-2.5 rounded-full bg-[#D00000] animate-ping shrink-0" />
              <span className="text-xs sm:text-sm font-extrabold text-[#D00000] dark:text-[#FFBA08]">
                Recording {formatRecordingTimer(recordingSeconds)}
              </span>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => handleStopRecording('cancel')}
                title="Cancel recording"
                aria-label="Cancel voice recording"
                className="p-2 rounded-xl bg-red-50 hover:bg-red-100 dark:bg-[#370617] text-[#D00000] dark:text-[#ff8f8f] transition cursor-pointer"
              >
                <Trash2 className="w-4 h-4" />
              </button>

              <button
                type="button"
                onClick={() => handleStopRecording('preview')}
                title="Stop and preview voice note"
                aria-label="Stop and preview voice note"
                className="px-2.5 py-1.5 rounded-xl bg-[#fff3dc] hover:bg-[#ffe1b2] dark:bg-[#2a0e1d] text-[#9D0208] dark:text-[#FFBA08] text-xs font-bold inline-flex items-center gap-1 transition cursor-pointer"
              >
                <Square className="w-3.5 h-3.5 fill-current" />
                <span>Preview</span>
              </button>

              <button
                type="button"
                onClick={() => handleStopRecording('send')}
                title="Send voice note now"
                aria-label="Send voice note"
                className="btn-3d w-9 h-9 rounded-xl text-white flex items-center justify-center cursor-pointer"
              >
                <SendHorizontal className="w-4 h-4" />
              </button>
            </div>
          </div>
        ) : (
          <>
            <button
              type="button"
              onClick={() => mediaInputRef.current?.click()}
              disabled={sending}
              title="Attach photo, video, audio, or document"
              aria-label="Attach media"
              className="h-11 w-10 rounded-2xl bg-white dark:bg-[#03071E] text-[#DC2F02] dark:text-[#FFBA08] border border-[#e7d4c0] dark:border-[#370617] hover:border-[#E85D04] flex items-center justify-center shrink-0 transition cursor-pointer disabled:opacity-50"
            >
              <Paperclip className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={() => setGifPickerOpen((prev) => !prev)}
              title="Send a GIF"
              aria-label="Toggle GIF picker"
              className={`h-11 px-2.5 rounded-2xl font-extrabold text-xs inline-flex items-center gap-1 transition shrink-0 cursor-pointer border ${
                gifPickerOpen
                  ? 'bg-[#E85D04] text-white border-[#E85D04] shadow-sm'
                  : 'bg-white dark:bg-[#03071E] text-[#DC2F02] dark:text-[#FFBA08] border-[#e7d4c0] dark:border-[#370617] hover:border-[#E85D04]'
              }`}
            >
              <Film className="w-4 h-4" />
              <span className="hidden sm:inline">GIF</span>
            </button>

            <textarea
              ref={inputRef}
              rows={1}
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder={
                pendingMedia
                  ? 'Add a caption (optional)...'
                  : isAi
                    ? "Ask Pranay's AI anything..."
                    : isGroup
                      ? `Message ${headerTitle}...`
                      : 'Type a message...'
              }
              className="input-3d flex-1 resize-none max-h-32 px-3.5 py-2.5 rounded-2xl bg-white dark:bg-[#03071E] text-sm text-[#03071E] dark:text-[#fff8ef] placeholder-[#8e6f68] dark:placeholder-[#9e8480] border border-[#e7d4c0] dark:border-[#370617] focus:border-[#E85D04] dark:focus:border-[#FAA307] outline-none leading-5 transition"
            />

            {draft.trim() || pendingMedia ? (
              <button
                type="submit"
                disabled={sending}
                aria-label="Send message"
                className="btn-3d w-11 h-11 rounded-2xl disabled:opacity-45 disabled:shadow-none disabled:cursor-not-allowed text-white flex items-center justify-center shrink-0 cursor-pointer"
              >
                {sending ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <SendHorizontal className="w-5 h-5" />
                )}
              </button>
            ) : (
              <button
                type="button"
                onClick={handleStartRecording}
                disabled={sending}
                title="Record voice note"
                aria-label="Record voice note"
                className="btn-3d w-11 h-11 rounded-2xl text-white flex items-center justify-center shrink-0 cursor-pointer disabled:opacity-50"
              >
                <Mic className="w-5 h-5" />
              </button>
            )}
          </>
        )}
      </form>

      {/* Fullscreen Media Lightbox Preview Modal */}
      {previewModal && (
        <div
          onClick={() => setPreviewModal(null)}
          className="fixed inset-0 z-50 bg-black/85 backdrop-blur-sm flex flex-col items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-4xl flex items-center justify-between text-white mb-3 px-2"
          >
            <p className="text-sm font-bold truncate pr-4">{previewModal.title}</p>
            <div className="flex items-center gap-2 shrink-0">
              <a
                href={previewModal.url}
                download="chatwave-media"
                className="px-3 py-1.5 rounded-xl bg-white/15 hover:bg-white/25 text-xs font-bold inline-flex items-center gap-1.5 transition"
              >
                <Download className="w-4 h-4" />
                Save
              </a>
              <button
                type="button"
                onClick={() => setPreviewModal(null)}
                aria-label="Close media preview"
                className="p-2 rounded-xl bg-white/15 hover:bg-white/25 transition cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          </div>

          <div
            onClick={(e) => e.stopPropagation()}
            className="max-w-4xl max-h-[82vh] flex items-center justify-center"
          >
            {previewModal.type === 'video' ? (
              <video
                src={previewModal.url}
                controls
                autoPlay
                playsInline
                className="max-w-full max-h-[80vh] rounded-2xl shadow-2xl bg-black"
              />
            ) : (
              <img
                src={previewModal.url}
                alt={previewModal.title}
                className="max-w-full max-h-[80vh] rounded-2xl object-contain shadow-2xl"
              />
            )}
          </div>
        </div>
      )}

      <GroupInfoDrawer
        open={groupInfoOpen}
        onClose={() => setGroupInfoOpen(false)}
        conversation={conversation}
        onlineUserIds={onlineUserIds}
        onAddMembers={onAddGroupMembers}
      />
    </section>
  );
}
