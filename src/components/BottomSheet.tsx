import { useEffect, type ReactNode } from 'react';
import { X } from 'lucide-react';

interface BottomSheetProps {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  children: ReactNode;
  footer?: ReactNode;
}

export function BottomSheet({
  open,
  onClose,
  title,
  subtitle,
  children,
  footer,
}: BottomSheetProps) {
  useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);

    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', handleKey);
    };
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center md:items-center md:p-6"
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <div
        className="backdrop-enter fixed inset-0 bg-[#10231C]/40 backdrop-blur-[3px]"
        onClick={onClose}
        aria-hidden="true"
      />
      <div className="sheet-enter relative z-10 flex max-h-[90dvh] w-full max-w-lg flex-col rounded-t-[26px] border border-white bg-[#F4FBF8]/98 shadow-2xl md:rounded-[24px]">
        {/* Mobile grab handle */}
        <div className="flex justify-center pt-2.5 md:hidden" aria-hidden="true">
          <span className="h-1.5 w-11 rounded-full bg-[#10231C]/15" />
        </div>

        <div className="flex items-start justify-between gap-3 border-b border-[#10231C]/8 px-5 pb-3.5 pt-3 md:pt-5">
          <div className="min-w-0">
            <h2 className="text-xl font-bold leading-snug text-[#10231C]">{title}</h2>
            {subtitle && (
              <p className="mt-0.5 text-sm text-[#47635A]">{subtitle}</p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="বন্ধ করুন"
            className="tap-scale flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-white/80 text-[#47635A] shadow-sm hover:bg-white hover:text-[#10231C]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-5 py-4">{children}</div>

        {footer && (
          <div className="border-t border-[#10231C]/8 bg-white/85 px-5 pb-[max(1rem,env(safe-area-inset-bottom))] pt-3 md:rounded-b-[24px] md:pb-4">
            {footer}
          </div>
        )}
      </div>
    </div>
  );
}
