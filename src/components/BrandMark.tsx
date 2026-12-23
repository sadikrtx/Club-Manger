import { useEffect, useState } from 'react';

interface BrandMarkProps {
  logoUrl?: string | null;
  size?: 'sm' | 'md' | 'lg' | 'xl';
  className?: string;
}

const SIZE_MAP = {
  sm: { box: 'h-11 w-11', text: 'text-xs' },
  md: { box: 'h-14 w-14', text: 'text-sm' },
  lg: { box: 'h-20 w-20', text: 'text-lg' },
  xl: { box: 'h-24 w-24', text: 'text-xl' },
};

export function BrandMark({ logoUrl, size = 'md', className = '' }: BrandMarkProps) {
  const [broken, setBroken] = useState(false);
  useEffect(() => {
    setBroken(false);
  }, [logoUrl]);
  const { box, text } = SIZE_MAP[size];

  if (logoUrl && !broken) {
    return (
      <div
        className={`${box} ${className} shrink-0 overflow-hidden rounded-full border-2 border-white bg-white shadow-md`}
      >
        <img
          src={logoUrl}
          alt="Banbaria Genius Student Club লোগো"
          referrerPolicy="no-referrer"
          onError={() => setBroken(true)}
          className="h-full w-full object-cover"
        />
      </div>
    );
  }

  return (
    <div
      className={`${box} ${className} flex shrink-0 items-center justify-center rounded-full border-2 border-white bg-gradient-to-br from-[#065F46] to-[#059669] font-bold tracking-wider text-white shadow-md`}
      aria-label="BGSC"
    >
      <span className={text}>BGSC</span>
    </div>
  );
}
