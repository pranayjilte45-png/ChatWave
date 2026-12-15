import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { EyeOff, Info, Lock, ShieldAlert, ShieldCheck, X } from 'lucide-react';

function isEditableTarget(target) {
  if (!target || !(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  return tag === 'INPUT' || tag === 'TEXTAREA' || target.isContentEditable;
}

export function ScreenWatermark({ user }) {
  const label = useMemo(() => {
    const identity = user?.email || user?.name || 'Verified Session';
    return `CHATWAVE PROTECTED • ${identity}`;
  }, [user?.email, user?.name]);

  const cells = useMemo(() => Array.from({ length: 12 }, (_, idx) => idx), []);

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none select-none fixed sm:absolute inset-0 z-20 overflow-hidden grid grid-cols-2 sm:grid-cols-3 gap-10 p-6 opacity-[0.06] dark:opacity-[0.075]"
    >
      {cells.map((idx) => (
        <div
          key={idx}
          className="flex items-center justify-center -rotate-[24deg] whitespace-nowrap text-[11px] font-black tracking-widest uppercase text-[#6A040F] dark:text-[#FFBA08]"
        >
          {label}
        </div>
      ))}
    </div>
  );
}

export function SecurityStatusModal({ open, onClose }) {
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-[100] bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="card-3d w-full max-w-md rounded-3xl bg-[#fdf8f2] dark:bg-[#080a22] border border-[#F48C06]/40 dark:border-[#6A040F] overflow-hidden">
        <div className="px-5 py-3.5 bg-gradient-to-r from-[#03071E] via-[#6A040F] to-[#E85D04] text-white flex items-center justify-between">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-5 h-5 text-[#FFBA08]" />
            <h3 className="text-sm sm:text-base font-extrabold tracking-wide">
              Screen Privacy Shield
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close security info"
            className="p-1.5 rounded-lg hover:bg-white/15 transition cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-3.5 text-xs text-[#4b312b] dark:text-[#e2d2cd]">
          <div className="p-3 rounded-2xl bg-emerald-50 dark:bg-[#0d281f] border border-emerald-500/35 text-emerald-800 dark:text-emerald-300 flex items-center gap-2 font-bold">
            <ShieldCheck className="w-4 h-4 shrink-0" />
            <span>Anti-Capture &amp; Privacy Protections Are Active</span>
          </div>

          <ul className="space-y-2 leading-relaxed">
            <li className="flex items-start gap-2">
              <Lock className="w-3.5 h-3.5 text-[#E85D04] dark:text-[#FFBA08] shrink-0 mt-0.5" />
              <span>
                <strong>Auto Blackout Curtain:</strong> Instantly blacks out all chats, media, and video calls when switching tabs, losing window focus, or triggering Snipping Tool (<code className="px-1 rounded bg-black/5 dark:bg-white/10">Win+Shift+S</code>).
              </span>
            </li>
            <li className="flex items-start gap-2">
              <Lock className="w-3.5 h-3.5 text-[#E85D04] dark:text-[#FFBA08] shrink-0 mt-0.5" />
              <span>
                <strong>Capture &amp; Print Shortcuts Blocked:</strong> Blocks <code className="px-1 rounded bg-black/5 dark:bg-white/10">PrintScreen</code>, Save/Print-to-PDF (<code className="px-1 rounded bg-black/5 dark:bg-white/10">Ctrl+P</code>), right-click saving, dragging media, and copying chat messages.
              </span>
            </li>
            <li className="flex items-start gap-2">
              <Lock className="w-3.5 h-3.5 text-[#E85D04] dark:text-[#FFBA08] shrink-0 mt-0.5" />
              <span>
                <strong>Dynamic Leak-Trace Watermark:</strong> Stamps your signed-in account across chat &amp; call views.
              </span>
            </li>
          </ul>

          <div className="p-3 rounded-2xl bg-[#fff3dc] dark:bg-[#190820] border border-[#F48C06]/35 flex items-start gap-2 text-[11px] text-[#6A040F] dark:text-[#FAA307]">
            <Info className="w-4 h-4 shrink-0 mt-0.5" />
            <span>
              <strong>Browser Security Note:</strong> Web browsers block page-level capture, printing, and focus-loss snips, while hardware/OS-level recorders (e.g., OBS or an external camera) operate outside any website&apos;s sandbox.
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function ScreenSecurityGuard({ children }) {
  const [focusShielded, setFocusShielded] = useState(false);
  const [captureShieldReason, setCaptureShieldReason] = useState('');
  const [toastNotice, setToastNotice] = useState('');

  const captureTimerRef = useRef(null);
  const toastTimerRef = useRef(null);

  const showNotice = useCallback((message) => {
    setToastNotice(message);
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => {
      setToastNotice('');
    }, 2600);
  }, []);

  const triggerCaptureBlackout = useCallback((reason, durationMs = 3200) => {
    setCaptureShieldReason(reason);
    if (captureTimerRef.current) clearTimeout(captureTimerRef.current);
    captureTimerRef.current = setTimeout(() => {
      setCaptureShieldReason('');
    }, durationMs);
  }, []);

  useEffect(() => {
    const handleVisibilityChange = () => {
      if (document.hidden) {
        setFocusShielded(true);
      } else if (document.hasFocus()) {
        setFocusShielded(false);
      }
    };

    const handleBlur = () => {
      setFocusShielded(true);
    };

    const handleFocus = () => {
      setFocusShielded(false);
    };

    const handleBeforePrint = () => {
      triggerCaptureBlackout('Printing and Save-as-PDF are disabled by ChatWave Security.', 4000);
    };

    const handleKeyDown = (e) => {
      const key = String(e.key || '').toLowerCase();
      const hasPrimaryMod = e.ctrlKey || e.metaKey;

      if (key === 'printscreen' || e.keyCode === 44) {
        e.preventDefault();
        triggerCaptureBlackout('Screenshot attempt blocked by ChatWave Security Shield.', 3500);
        navigator.clipboard?.writeText?.('').catch(() => {});
        return;
      }

      if (hasPrimaryMod && !e.shiftKey && key === 'p') {
        e.preventDefault();
        triggerCaptureBlackout('Printing & Save-as-PDF are disabled.', 3000);
        return;
      }

      if (hasPrimaryMod && !e.shiftKey && key === 's') {
        e.preventDefault();
        showNotice('Saving page content is disabled.');
        return;
      }

      if (
        (e.ctrlKey && e.shiftKey && key === 's') ||
        (e.metaKey && e.shiftKey && ['s', '3', '4', '5'].includes(key))
      ) {
        e.preventDefault();
        triggerCaptureBlackout('Screen capture shortcut blocked by ChatWave Security Shield.', 3500);
        return;
      }

      if (
        key === 'f12' ||
        ((e.ctrlKey || e.metaKey) && e.shiftKey && ['i', 'j', 'c'].includes(key)) ||
        (hasPrimaryMod && e.altKey && ['i', 'j', 'c'].includes(key)) ||
        (hasPrimaryMod && !e.shiftKey && key === 'u')
      ) {
        e.preventDefault();
        triggerCaptureBlackout('Developer inspection shortcuts are blocked in secure mode.', 3000);
      }
    };

    const handleKeyUp = (e) => {
      const key = String(e.key || '').toLowerCase();
      if (key === 'printscreen' || e.keyCode === 44) {
        triggerCaptureBlackout('Screenshot attempt blocked by ChatWave Security Shield.', 3500);
        navigator.clipboard?.writeText?.('').catch(() => {});
      }
    };

    const handleContextMenu = (e) => {
      if (isEditableTarget(e.target)) return;
      e.preventDefault();
      showNotice('Right-click & media saving are disabled by ChatWave Security.');
    };

    const handleDragStart = (e) => {
      if (isEditableTarget(e.target)) return;
      e.preventDefault();
    };

    const handleCopyOrCut = (e) => {
      if (isEditableTarget(e.target)) return;
      e.preventDefault();
      showNotice('Copying chat content is disabled by ChatWave Security.');
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('blur', handleBlur);
    window.addEventListener('focus', handleFocus);
    window.addEventListener('beforeprint', handleBeforePrint);
    window.addEventListener('keydown', handleKeyDown, true);
    window.addEventListener('keyup', handleKeyUp, true);
    document.addEventListener('contextmenu', handleContextMenu, true);
    document.addEventListener('dragstart', handleDragStart, true);
    document.addEventListener('copy', handleCopyOrCut, true);
    document.addEventListener('cut', handleCopyOrCut, true);

    return () => {
      if (captureTimerRef.current) clearTimeout(captureTimerRef.current);
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('blur', handleBlur);
      window.removeEventListener('focus', handleFocus);
      window.removeEventListener('beforeprint', handleBeforePrint);
      window.removeEventListener('keydown', handleKeyDown, true);
      window.removeEventListener('keyup', handleKeyUp, true);
      document.removeEventListener('contextmenu', handleContextMenu, true);
      document.removeEventListener('dragstart', handleDragStart, true);
      document.removeEventListener('copy', handleCopyOrCut, true);
      document.removeEventListener('cut', handleCopyOrCut, true);
    };
  }, [showNotice, triggerCaptureBlackout]);

  const isCurtainVisible = focusShielded || Boolean(captureShieldReason);

  return (
    <div className="anti-capture-surface relative h-full w-full">
      {children}

      {/* Floating security notice pill */}
      {toastNotice && !isCurtainVisible && (
        <div className="fixed top-4 left-1/2 -translate-x-1/2 z-[9500] px-4 py-2 rounded-full bg-[#03071E]/95 text-[#FFBA08] border border-[#E85D04]/60 shadow-2xl flex items-center gap-2 text-xs font-extrabold pointer-events-none">
          <ShieldAlert className="w-4 h-4 text-[#E85D04] shrink-0" />
          <span>{toastNotice}</span>
        </div>
      )}

      {/* Opaque Anti-Screenshot / Anti-Recording Blackout Curtain */}
      {isCurtainVisible && (
        <div
          onClick={() => {
            window.focus();
            setFocusShielded(false);
          }}
          className="fixed inset-0 z-[9999] bg-[#03071E] flex flex-col items-center justify-center p-6 text-center select-none cursor-pointer"
        >
          <div className="w-20 h-20 rounded-3xl bg-gradient-to-br from-[#FFBA08] via-[#E85D04] to-[#9D0208] flex items-center justify-center mb-5 shadow-[0_18px_40px_rgba(220,47,2,0.55)]">
            <EyeOff className="w-10 h-10 text-white" />
          </div>
          <h2 className="text-xl sm:text-2xl font-black text-white tracking-tight mb-2">
            ChatWave Security Shield Active
          </h2>
          <p className="text-xs sm:text-sm text-[#FAA307] max-w-md leading-relaxed mb-6">
            {captureShieldReason ||
              'Screen content is automatically blacked out when unfocused or during screenshot/recording attempts.'}
          </p>
          {!captureShieldReason && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                window.focus();
                setFocusShielded(false);
              }}
              className="btn-3d px-5 py-2.5 rounded-xl text-white text-xs sm:text-sm font-extrabold cursor-pointer"
            >
              Click to Resume Secure View
            </button>
          )}
        </div>
      )}
    </div>
  );
}
