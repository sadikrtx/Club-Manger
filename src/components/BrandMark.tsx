import { useEffect, useState } from 'react';
import { Layers } from 'lucide-react';

interface BrandMarkProps {
  logoUrl?: string | null;
  size?: 'sm' | 'md' | 'lg' | 'xl';
  className?: string;
  /** Optional explicit monogram (e.g. 'BGSC' inside owner club, or club initials). When omitted, shows Club Manager icon mark. */
  monogram?: string;
  alt?: string;
}

const SIZE_MAP = {
  sm: { box: 'h-11 w-11', text: 'text-[10px]', icon: 'h-5 w-5' },
  md: { box: 'h-14 w-14', text: 'text-xs', icon: 'h-6 w-6' },
  lg: { box: 'h-20 w-20', text: 'text-base', icon: 'h-8 w-8' },
  xl: { box: 'h-24 w-24', text: 'text-lg', icon: 'h-10 w-10' },
};

export function BrandMark({
  logoUrl,
  size = 'md',
  className = '',
  monogram,
  alt = 'Club Manager লোগো',
}: BrandMarkProps) {
  const [broken, setBroken] = useState(false);
  useEffect(() => {
    setBroken(false);
  }, [logoUrl]);
  const { box, text, icon } = SIZE_MAP[size];

  if (logoUrl && !broken) {
    return (
      <div
        className={`${box} ${className} shrink-0 overflow-hidden rounded-full border-2 border-white bg-white shadow-md`}
      >
        <img
          src={logoUrl}
          alt={alt}
          referrerPolicy="no-referrer"
          onError={() => setBroken(true)}
          className="h-full w-full object-cover"
        />
      </div>
    );
  }

  return (
    <div
      className={`${box} ${className} flex shrink-0 items-center justify-center rounded-full border-2 border-white bg-gradient-to-br from-[#065F46] to-[#059669] font-extrabold leading-none tracking-tight text-white shadow-md select-none`}
      aria-label={monogram || 'Club Manager'}
    >
      {monogram ? (
        <span className={`${text} whitespace-nowrap px-0.5`}>{monogram}</span>
      ) : (
        <Layers className={icon} aria-hidden="true" />
      )}
    </div>
  );
}
