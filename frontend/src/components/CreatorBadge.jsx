import { ShieldCheck, Sparkles } from 'lucide-react';
import pranayPhoto from '../assets/pranay-jilte.jpg';

export default function CreatorBadge({ variant = 'card', onAdminClick }) {
  if (variant === 'banner') {
    return (
      <div className="mx-2.5 mt-2.5 mb-1 px-3 py-2.5 rounded-2xl bg-gradient-to-r from-[#fff3dc] via-[#ffe6bf] to-[#ffdba6] dark:from-[#370617] dark:via-[#6A040F] dark:to-[#370617] border border-[#E85D04]/35 dark:border-[#FAA307]/40 shadow-[0_6px_16px_-4px_rgba(220,47,2,0.28),inset_0_1px_0_rgba(255,255,255,0.85)] dark:shadow-[0_8px_18px_-4px_rgba(0,0,0,0.6),inset_0_1px_0_rgba(255,186,8,0.2)] flex items-center gap-3 shrink-0">
        <div className="relative shrink-0">
          <img
            src={pranayPhoto}
            alt="Pranay Jilte"
            className="w-10 h-10 rounded-full object-cover object-center ring-2 ring-[#E85D04] dark:ring-[#FFBA08] shadow-[0_4px_10px_rgba(220,47,2,0.4)]"
          />
          <span className="absolute -bottom-0.5 -right-0.5 w-4 h-4 rounded-full bg-gradient-to-b from-[#FFBA08] to-[#DC2F02] text-white flex items-center justify-center shadow-sm ring-1 ring-white dark:ring-[#370617]">
            <Sparkles className="w-2.5 h-2.5" />
          </span>
        </div>
        <div className="min-w-0 flex-1">
          <p className="text-[12px] sm:text-[13px] font-black tracking-wider uppercase text-[#03071E] dark:text-[#fff8ef] leading-tight">
            DESIGNED BY <span className="text-[#DC2F02] dark:text-[#FFBA08]">PRANAY</span>
          </p>
          <p className="text-[10px] font-bold text-[#6A040F] dark:text-[#FAA307] truncate">
            Pranay Jilte • ChatWave Creator
          </p>
        </div>
        {onAdminClick && (
          <button
            type="button"
            onClick={onAdminClick}
            title="Admin Dashboard"
            aria-label="Admin Dashboard"
            className="p-1.5 rounded-lg text-[#6A040F]/70 dark:text-[#FFBA08]/75 hover:text-[#DC2F02] dark:hover:text-[#FFBA08] hover:bg-black/5 dark:hover:bg-white/10 transition shrink-0 cursor-pointer"
          >
            <ShieldCheck className="w-3.5 h-3.5" />
          </button>
        )}
      </div>
    );
  }

  return (
    <div className="perspective-card card-3d inline-flex items-center gap-4 px-5 py-3 rounded-2xl bg-gradient-to-br from-white via-[#fff7eb] to-[#ffebd0] dark:from-[#370617] dark:via-[#240516] dark:to-[#03071E] border border-[#E85D04]/30 dark:border-[#FAA307]/40">
      <div className="relative shrink-0">
        <img
          src={pranayPhoto}
          alt="Pranay Jilte"
          className="w-14 h-14 rounded-full object-cover object-center ring-2 ring-[#E85D04] dark:ring-[#FFBA08] ring-offset-2 ring-offset-white dark:ring-offset-[#370617] shadow-[0_8px_18px_rgba(220,47,2,0.38)]"
        />
        <span className="absolute -bottom-0.5 -right-0.5 w-5 h-5 rounded-full bg-gradient-to-b from-[#FFBA08] to-[#DC2F02] text-white flex items-center justify-center shadow-md ring-2 ring-white dark:ring-[#370617]">
          <Sparkles className="w-2.5 h-2.5" />
        </span>
      </div>
      <div className="text-left">
        <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-[#DC2F02] dark:text-[#FFBA08]">
          Pranay Jilte • Creator
        </p>
        <p className="text-sm sm:text-base font-black tracking-wide uppercase text-[#03071E] dark:text-[#fff8ef]">
          DESIGNED BY PRANAY
        </p>
      </div>
    </div>
  );
}
