interface PresenceDotProps {
  online: boolean;
  size?: 'xs' | 'sm' | 'md';
  ring?: boolean;
  className?: string;
}

const SIZE_MAP = {
  xs: 'h-2 w-2',
  sm: 'h-2.5 w-2.5',
  md: 'h-3 w-3',
};

export function PresenceDot({
  online,
  size = 'sm',
  ring = false,
  className = '',
}: PresenceDotProps) {
  return (
    <span
      aria-label={online ? 'অনলাইন' : 'অফলাইন'}
      title={online ? 'অনলাইন' : 'অফলাইন'}
      className={`inline-block shrink-0 rounded-full ${SIZE_MAP[size]} ${
        online ? 'bg-emerald-500' : 'bg-slate-300 dark:bg-slate-600'
      } ${ring ? 'ring-2 ring-white dark:ring-[#0C2019]' : ''} ${className}`}
    />
  );
}
