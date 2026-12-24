import { useEffect, useState } from 'react';

interface MemberAvatarProps {
  photoUrl?: string | null;
  name: string;
  size?: 'sm' | 'md' | 'lg' | 'xl';
  tintClass?: string;
}

const SIZE_CLASSES = {
  sm: { box: 'h-10 w-10', text: 'text-sm' },
  md: { box: 'h-12 w-12', text: 'text-base' },
  lg: { box: 'h-16 w-16', text: 'text-xl' },
  xl: { box: 'h-24 w-24', text: 'text-3xl' },
};

export function MemberAvatar({
  photoUrl,
  name,
  size = 'md',
  tintClass = 'bg-emerald-100 text-emerald-700',
}: MemberAvatarProps) {
  const [broken, setBroken] = useState(false);
  useEffect(() => {
    setBroken(false);
  }, [photoUrl]);

  const { box, text } = SIZE_CLASSES[size];
  const initial = (name || '?').trim().charAt(0).toUpperCase();

  if (photoUrl && !broken) {
    return (
      <div
        className={`${box} shrink-0 overflow-hidden rounded-full border-2 border-white bg-white shadow-sm`}
      >
        <img
          src={photoUrl}
          alt={name}
          referrerPolicy="no-referrer"
          onError={() => setBroken(true)}
          className="h-full w-full object-cover"
        />
      </div>
    );
  }

  return (
    <div
      className={`${box} ${tintClass} flex shrink-0 items-center justify-center rounded-full border-2 border-white font-bold shadow-sm`}
      aria-label={name}
    >
      <span className={text}>{initial}</span>
    </div>
  );
}
