import { useState } from 'react';
import { getAvatarTone, getInitials, resolveMediaUrl } from '../utils/formatters';

interface AvatarProps {
  name: string;
  src?: string;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  isOnline?: boolean;
  showPresence?: boolean;
}

const SIZE_CLASSES: Record<NonNullable<AvatarProps['size']>, string> = {
  xs: 'w-7 h-7 text-xs',
  sm: 'w-9 h-9 text-xs',
  md: 'w-10 h-10 text-sm',
  lg: 'w-12 h-12 text-base',
  xl: 'w-20 h-20 text-xl',
};

const DOT_CLASSES: Record<NonNullable<AvatarProps['size']>, string> = {
  xs: 'w-2 h-2',
  sm: 'w-2.5 h-2.5',
  md: 'w-2.5 h-2.5',
  lg: 'w-3 h-3',
  xl: 'w-4 h-4',
};

export function Avatar({
  name,
  src,
  size = 'md',
  isOnline = false,
  showPresence = false,
}: AvatarProps) {
  const [failed, setFailed] = useState(false);
  const resolvedSrc = src ? resolveMediaUrl(src) : '';
  const validSrc = resolvedSrc && !failed ? resolvedSrc : '';
  const tone = getAvatarTone(name || 'Syntecx');

  return (
    <div className="relative inline-flex shrink-0">
      {validSrc ? (
        <img
          src={validSrc}
          alt={name}
          referrerPolicy="no-referrer"
          onError={() => setFailed(true)}
          className={`${SIZE_CLASSES[size]} rounded-full object-cover border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800`}
        />
      ) : (
        <div
          aria-label={name}
          className={`${SIZE_CLASSES[size]} ${tone} rounded-full flex items-center justify-center font-semibold tracking-tight select-none`}
        >
          {getInitials(name)}
        </div>
      )}
      {showPresence && (
        <span
          title={isOnline ? 'Online' : 'Offline'}
          className={`absolute bottom-0 right-0 ${DOT_CLASSES[size]} rounded-full ring-2 ring-white dark:ring-[#0F172A] ${
            isOnline ? 'bg-emerald-500' : 'bg-slate-400 dark:bg-slate-600'
          }`}
        />
      )}
    </div>
  );
}
