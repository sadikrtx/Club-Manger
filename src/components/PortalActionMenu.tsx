import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';

interface PortalActionMenuProps {
  open: boolean;
  anchorEl: HTMLElement | null;
  onClose: () => void;
  align?: 'left' | 'right';
  widthClass?: string;
  mobileTitle?: string;
  ariaLabel?: string;
  children: ReactNode;
}

export function PortalActionMenu({
  open,
  anchorEl,
  onClose,
  align = 'right',
  widthClass = 'w-48',
  mobileTitle,
  ariaLabel = 'অ্যাকশন মেনু',
  children,
}: PortalActionMenuProps) {
  const menuRef = useRef<HTMLDivElement | null>(null);
  const [isMobile, setIsMobile] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth < 640 : false,
  );

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const syncViewport = () => setIsMobile(window.innerWidth < 640);
    syncViewport();
    window.addEventListener('resize', syncViewport);
    return () => window.removeEventListener('resize', syncViewport);
  }, []);

  useLayoutEffect(() => {
    if (!open || isMobile || !anchorEl || !menuRef.current) return;
    const menuEl = menuRef.current;

    const placeMenu = () => {
      if (!anchorEl.isConnected) {
        onClose();
        return;
      }
      const anchorRect = anchorEl.getBoundingClientRect();
      const menuRect = menuEl.getBoundingClientRect();
      const menuW = menuRect.width || 192;
      const menuH = menuRect.height || 180;
      const pad = 8;
      const gap = 6;

      const spaceBelow = window.innerHeight - anchorRect.bottom - pad;
      const spaceAbove = anchorRect.top - pad;

      let top: number;
      if (spaceBelow >= menuH + gap || spaceBelow >= spaceAbove) {
        top = Math.min(anchorRect.bottom + gap, Math.max(pad, window.innerHeight - menuH - pad));
      } else {
        top = Math.max(pad, anchorRect.top - gap - menuH);
      }

      const rawLeft = align === 'right' ? anchorRect.right - menuW : anchorRect.left;
      const left = Math.max(pad, Math.min(rawLeft, window.innerWidth - menuW - pad));

      menuEl.style.top = `${Math.round(top)}px`;
      menuEl.style.left = `${Math.round(left)}px`;
      menuEl.style.visibility = 'visible';
    };

    placeMenu();
  }, [open, isMobile, anchorEl, align, onClose, children]);

  useEffect(() => {
    if (!open) return;

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
      }
    };

    const onPointerDown = (e: MouseEvent | TouchEvent) => {
      const target = e.target as Node | null;
      if (!target) return;
      if (menuRef.current?.contains(target)) return;
      if (anchorEl?.contains(target)) return;
      onClose();
    };

    const onScroll = (e: Event) => {
      if (isMobile) return;
      const target = e.target as Node | null;
      if (target && menuRef.current?.contains(target)) return;
      onClose();
    };

    const onResize = () => {
      if (!isMobile) onClose();
    };

    document.addEventListener('keydown', onKeyDown);
    document.addEventListener('mousedown', onPointerDown, true);
    document.addEventListener('touchstart', onPointerDown, true);
    window.addEventListener('scroll', onScroll, true);
    window.addEventListener('resize', onResize);

    return () => {
      document.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('mousedown', onPointerDown, true);
      document.removeEventListener('touchstart', onPointerDown, true);
      window.removeEventListener('scroll', onScroll, true);
      window.removeEventListener('resize', onResize);
    };
  }, [open, isMobile, anchorEl, onClose]);

  if (!open || typeof document === 'undefined') return null;

  if (isMobile) {
    return createPortal(
      <div
        className="fixed inset-0 z-[120] flex items-end justify-center bg-black/45 backdrop-blur-[1px]"
        onClick={onClose}
      >
        <div
          ref={menuRef}
          role="menu"
          aria-label={ariaLabel}
          onClick={(e) => e.stopPropagation()}
          className="w-full max-w-md rounded-t-2xl border-t border-[#10231C]/10 bg-white p-3 pb-[max(1rem,env(safe-area-inset-bottom))] shadow-2xl dark:border-white/12 dark:bg-[#0B1722]"
        >
          <div className="mb-2 flex items-center justify-between border-b border-[#10231C]/8 px-1.5 pb-2 dark:border-white/10">
            <span className="text-xs font-bold text-[#072B22] dark:text-white">
              {mobileTitle || ariaLabel}
            </span>
            <button
              type="button"
              onClick={onClose}
              aria-label="বন্ধ করুন"
              className="flex h-8 w-8 items-center justify-center rounded-lg text-[#47635A] hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-white/10"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          <div className="max-h-[65vh] space-y-0.5 overflow-y-auto">{children}</div>
        </div>
      </div>,
      document.body,
    );
  }

  return createPortal(
    <div
      ref={menuRef}
      role="menu"
      aria-label={ariaLabel}
      className={`fixed left-0 top-0 z-[120] ${widthClass} max-h-[calc(100vh-16px)] overflow-y-auto rounded-xl border border-[#10231C]/12 bg-white p-1.5 text-left shadow-2xl dark:border-white/12 dark:bg-[#0B1722]`}
    >
      {children}
    </div>,
    document.body,
  );
}
