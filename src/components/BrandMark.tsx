interface BrandMarkProps {
  size?: 'sm' | 'md' | 'lg';
  showText?: boolean;
  inverted?: boolean;
}

export function BrandMark({
  size = 'md',
  showText = true,
  inverted = false,
}: BrandMarkProps) {
  const iconSize = size === 'sm' ? 'w-7 h-7' : size === 'lg' ? 'w-10 h-10' : 'w-8 h-8';
  const textClass =
    size === 'sm'
      ? 'text-base font-bold tracking-tight'
      : size === 'lg'
        ? 'text-xl font-bold tracking-tight'
        : 'text-lg font-bold tracking-tight';

  return (
    <div className="inline-flex items-center gap-2.5 select-none whitespace-nowrap shrink-0">
      <svg
        viewBox="0 0 36 36"
        fill="none"
        className={iconSize}
        aria-hidden="true"
      >
        <rect width="36" height="36" rx="9" fill="#2563EB" />
        <path
          d="M10 13.5C10 11.567 11.567 10 13.5 10H23.5C25.433 10 27 11.567 27 13.5V19.5C27 21.433 25.433 23 23.5 23H16.5L11.5 26.5V22.5C10.58 21.85 10 20.74 10 19.5V13.5Z"
          fill="white"
          fillOpacity="0.95"
        />
        <path
          d="M14.5 16.5H22.5M14.5 19.5H19.5"
          stroke="#2563EB"
          strokeWidth="2"
          strokeLinecap="round"
        />
      </svg>
      {showText && (
        <span
          className={`font-display ${textClass} ${
            inverted ? 'text-white' : 'text-slate-900 dark:text-slate-100'
          }`}
        >
          Syntecx Chat
        </span>
      )}
    </div>
  );
}
