import { useEffect, useState } from 'react';

interface MemberAvatarProps {
  photoUrl?: string | null;
  name: string;
  size?: 'sm' | 'md' | 'lg' | 'xl';
  tintClass?: string;
  presenceStatus?: 'online' | 'offline';
}

const SIZE_CLASSES = {
  sm: { box: 'h-10 w-10', text: 'text-sm', dot: 'h-2.5 w-2.5' },
  md: { box: 'h-12 w-12', text: 'text-base', dot: 'h-3 w-3' },
  lg: { box: 'h-16 w-16', text: 'text-xl', dot: 'h-3.5 w-3.5' },
  xl: { box: 'h-24 w-24', text: 'text-3xl', dot: 'h-4 w-4' },
};

export function MemberAvatar({
  photoUrl,
  name,
  size = 'md',
  tintClass = 'bg-emerald-100 text-emerald-700',
  presenceStatus,
}: MemberAvatarProps) {
  const [broken, setBroken] = useState(false);
  useEffect(() => {
    setBroken(false);
  }, [photoUrl]);

  const { box, text, dot } = SIZE_CLASSES[size];
  const initial = (name || '?').trim().charAt(0).toUpperCase();

  const inner =
    photoUrl && !broken ? (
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
    ) : (
      <div
        className={`${box} ${tintClass} flex shrink-0 items-center justify-center rounded-full border-2 border-white font-bold shadow-sm`}
        aria-label={name}
      >
        <span className={text}>{initial}</span>
      </div>
    );

  if (!presenceStatus) return inner;

  return (
    <div className="relative inline-flex shrink-0">
      {inner}
      <span
        aria-label={presenceStatus === 'online' ? 'অনলাইন' : 'অফলাইন'}
        title={presenceStatus === 'online' ? 'অনলাইন' : 'অফলাইন'}
        className={`absolute bottom-0 right-0 ${dot} rounded-full ring-2 ring-white ${
          presenceStatus === 'online' ? 'bg-emerald-500' : 'bg-slate-300'
        }`}
      />
    </div>
  );
}
