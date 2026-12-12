import { useEffect, useState } from 'react';
import { Bot, Users } from 'lucide-react';
import { getAvatarColor, getInitials } from '../utils/formatters';

export default function Avatar({
  name,
  seed,
  src,
  size = 'md',
  online = false,
  isGroup = false,
  isAi = false,
}) {
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    setImgFailed(false);
  }, [src]);

  const sizeClasses = {
    sm: 'w-9 h-9 text-xs',
    md: 'w-11 h-11 text-sm',
    lg: 'w-14 h-14 text-lg',
    xl: 'w-24 h-24 text-2xl',
  };

  const iconSizes = {
    sm: 'w-4 h-4',
    md: 'w-5 h-5',
    lg: 'w-6 h-6',
    xl: 'w-10 h-10',
  };

  const dotClasses = {
    sm: 'w-2.5 h-2.5 border-[1.5px]',
    md: 'w-3 h-3 border-2',
    lg: 'w-3.5 h-3.5 border-2',
    xl: 'w-4 h-4 border-2',
  };

  const bg = getAvatarColor(seed || name);
  const initials = getInitials(name);
  const showImage = Boolean(!isGroup && !isAi && src && !imgFailed);

  return (
    <div className="relative inline-flex shrink-0">
      {isAi ? (
        <div
          className={`${sizeClasses[size] || sizeClasses.md} rounded-full bg-gradient-to-br from-[#38bdf8] via-[#6366f1] to-[#E85D04] flex items-center justify-center text-white select-none shadow-[0_4px_14px_rgba(56,189,248,0.45),inset_0_1px_1px_rgba(255,255,255,0.6)]`}
        >
          <Bot className={iconSizes[size] || iconSizes.md} />
        </div>
      ) : isGroup ? (
        <div
          className={`${sizeClasses[size] || sizeClasses.md} rounded-full bg-gradient-to-br from-[#FFBA08] via-[#E85D04] to-[#9D0208] flex items-center justify-center text-white select-none shadow-[0_4px_12px_rgba(220,47,2,0.35),inset_0_1px_1px_rgba(255,255,255,0.5)]`}
        >
          <Users className={iconSizes[size] || iconSizes.md} />
        </div>
      ) : showImage ? (
        <img
          src={src}
          alt={name || 'User avatar'}
          onError={() => setImgFailed(true)}
          className={`${sizeClasses[size] || sizeClasses.md} rounded-full object-cover object-center select-none ring-1 ring-black/10 dark:ring-white/15 shadow-[0_4px_10px_rgba(0,0,0,0.2)]`}
        />
      ) : (
        <div
          style={{
            background: `radial-gradient(circle at 30% 25%, rgba(255,255,255,0.35), transparent 55%), ${bg}`,
          }}
          className={`${sizeClasses[size] || sizeClasses.md} rounded-full flex items-center justify-center font-bold text-white select-none shadow-[0_4px_10px_rgba(0,0,0,0.2),inset_0_1px_1px_rgba(255,255,255,0.45)]`}
        >
          {initials}
        </div>
      )}
      {(online || isAi) && !isGroup && (
        <span
          title="Online"
          className={`${dotClasses[size] || dotClasses.md} absolute bottom-0 right-0 rounded-full bg-[#25d366] border-white dark:border-[#111b21] shadow-[0_0_8px_rgba(37,211,102,0.8)]`}
        />
      )}
    </div>
  );
}
