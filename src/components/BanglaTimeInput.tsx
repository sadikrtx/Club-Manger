import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Clock } from 'lucide-react';
import { formatTimeBnEn } from '../lib/datetime';
import { toBanglaDigits } from '../lib/format';

interface BanglaTimeInputProps {
  value: string; // canonical HH:mm (24h)
  onChange: (hhmm: string) => void;
  disabled?: boolean;
  className?: string;
  ariaLabel?: string;
}

const QUICK_TIMES = [
  { value: '09:00', label: 'সকাল ৯:০০' },
  { value: '10:00', label: 'সকাল ১০:০০' },
  { value: '15:00', label: 'বিকাল ৩:০০' },
  { value: '16:00', label: 'বিকাল ৪:০০' },
  { value: '17:00', label: 'বিকাল ৫:০০' },
  { value: '19:00', label: 'সন্ধ্যা ৭:০০' },
  { value: '20:00', label: 'রাত ৮:০০' },
] as const;

const MINUTE_OPTIONS = Array.from({ length: 12 }, (_, idx) => idx * 5);

export function BanglaTimeInput({
  value,
  onChange,
  disabled = false,
  className = '',
  ariaLabel = 'সময় নির্বাচন',
}: BanglaTimeInputProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const popoverRef = useRef<HTMLDivElement | null>(null);
  const [open, setOpen] = useState(false);
  const [popPos, setPopPos] = useState<{
    left: number;
    top?: number;
    bottom?: number;
    width: number;
    maxHeight: number;
  }>({ left: 8, top: 8, width: 288, maxHeight: 340 });

  const parsed = useMemo(() => {
    const m = /^(\d{2}):(\d{2})$/.exec((value || '').trim());
    const hh24 = m ? Math.min(23, Math.max(0, Number(m[1]))) : 16;
    const mm = m ? Math.min(59, Math.max(0, Number(m[2]))) : 0;
    const isPm = hh24 >= 12;
    const hour12 = hh24 % 12 === 0 ? 12 : hh24 % 12;
    return { hh24, mm, isPm, hour12 };
  }, [value]);

  const updatePopoverPosition = useCallback(() => {
    const anchor = containerRef.current;
    if (!anchor) return;
    const rect = anchor.getBoundingClientRect();
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const margin = 8;
    const popW = Math.min(288, vw - margin * 2);
    const left = Math.max(margin, Math.min(rect.right - popW, vw - popW - margin));
    const spaceBelow = vh - rect.bottom - margin;
    const spaceAbove = rect.top - margin;
    if (spaceBelow >= 300 || spaceBelow >= spaceAbove) {
      setPopPos({
        left,
        top: Math.max(margin, Math.min(rect.bottom + 6, vh - margin - 180)),
        width: popW,
        maxHeight: Math.max(200, spaceBelow - 6),
      });
    } else {
      setPopPos({
        left,
        bottom: Math.max(margin, vh - rect.top + 6),
        width: popW,
        maxHeight: Math.max(200, spaceAbove - 6),
      });
    }
  }, []);

  useEffect(() => {
    if (!open) return;
    updatePopoverPosition();
    const handleOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      if (
        containerRef.current &&
        !containerRef.current.contains(target) &&
        (!popoverRef.current || !popoverRef.current.contains(target))
      ) {
        setOpen(false);
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('resize', updatePopoverPosition);
    window.addEventListener('scroll', updatePopoverPosition, true);
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleEsc);
    return () => {
      window.removeEventListener('resize', updatePopoverPosition);
      window.removeEventListener('scroll', updatePopoverPosition, true);
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleEsc);
    };
  }, [open, updatePopoverPosition]);

  const emitTime = (hour12: number, mm: number, isPm: boolean) => {
    let hh24 = hour12 % 12;
    if (isPm) hh24 += 12;
    onChange(`${String(hh24).padStart(2, '0')}:${String(mm).padStart(2, '0')}`);
  };

  const displayLabel = formatTimeBnEn(parsed.hh24, parsed.mm);

  const btnCls = className
    ? `${className} flex items-center justify-between gap-2 text-left tabular-nums`
    : 'flex min-h-[50px] w-full items-center justify-between gap-2 rounded-2xl border border-[#10231C]/15 bg-white px-4 text-base text-[#10231C] focus:border-[#059669] focus:outline-none focus:ring-2 focus:ring-emerald-200';

  return (
    <div ref={containerRef} className="relative w-full">
      <button
        type="button"
        disabled={disabled}
        onClick={() => setOpen((prev) => !prev)}
        aria-label={ariaLabel}
        aria-expanded={open}
        className={btnCls}
      >
        <span className="font-medium tabular-nums">{displayLabel}</span>
        <Clock className="h-4 w-4 shrink-0 text-[#065F46]" />
      </button>

      {open &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            ref={popoverRef}
            role="dialog"
            aria-label="বাংলা সময় নির্বাচন"
            style={{
              position: 'fixed',
              left: popPos.left,
              top: popPos.top,
              bottom: popPos.bottom,
              width: popPos.width,
              maxHeight: popPos.maxHeight,
              zIndex: 80,
            }}
            className="overflow-y-auto rounded-2xl border border-[#065F46]/15 bg-white p-3.5 shadow-2xl dark:bg-[#0B1F19]"
          >
          <p className="mb-2 text-xs font-bold text-[#065F46]">প্রচলিত সময়</p>
          <div className="mb-3 flex flex-wrap gap-1.5">
            {QUICK_TIMES.map((qt) => (
              <button
                key={qt.value}
                type="button"
                onClick={() => {
                  onChange(qt.value);
                  setOpen(false);
                }}
                className={`rounded-lg px-2.5 py-1.5 text-xs font-bold transition-colors ${
                  value === qt.value
                    ? 'bg-[#059669] text-white'
                    : 'bg-emerald-50 text-[#065F46] hover:bg-emerald-100'
                }`}
              >
                {qt.label}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-2 gap-2 border-t border-[#10231C]/10 pt-3">
            <div>
              <label className="mb-1 block text-[11px] font-bold text-[#47635A]">ঘণ্টা</label>
              <select
                value={parsed.hour12}
                onChange={(e) => emitTime(Number(e.target.value), parsed.mm, parsed.isPm)}
                className="w-full min-h-[40px] rounded-xl border border-[#065F46]/15 bg-white px-2.5 text-sm font-bold text-[#10231C]"
              >
                {[12, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11].map((h) => (
                  <option key={h} value={h}>
                    {toBanglaDigits(h)}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-bold text-[#47635A]">মিনিট</label>
              <select
                value={parsed.mm}
                onChange={(e) => emitTime(parsed.hour12, Number(e.target.value), parsed.isPm)}
                className="w-full min-h-[40px] rounded-xl border border-[#065F46]/15 bg-white px-2.5 text-sm font-bold text-[#10231C]"
              >
                {MINUTE_OPTIONS.includes(parsed.mm) ? null : (
                  <option value={parsed.mm}>{toBanglaDigits(String(parsed.mm).padStart(2, '0'))}</option>
                )}
                {MINUTE_OPTIONS.map((m) => (
                  <option key={m} value={m}>
                    {toBanglaDigits(String(m).padStart(2, '0'))}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="mt-2.5 grid grid-cols-2 gap-1.5">
            <button
              type="button"
              onClick={() => emitTime(parsed.hour12, parsed.mm, false)}
              className={`min-h-[38px] rounded-xl text-xs font-bold transition-colors ${
                !parsed.isPm
                  ? 'bg-[#059669] text-white'
                  : 'border border-[#10231C]/12 bg-white text-[#47635A]'
              }`}
            >
              সকাল / ভোর
            </button>
            <button
              type="button"
              onClick={() => emitTime(parsed.hour12, parsed.mm, true)}
              className={`min-h-[38px] rounded-xl text-xs font-bold transition-colors ${
                parsed.isPm
                  ? 'bg-[#059669] text-white'
                  : 'border border-[#10231C]/12 bg-white text-[#47635A]'
              }`}
            >
              দুপুর / বিকাল / রাত
            </button>
          </div>

          <div className="mt-2.5 flex items-center justify-between border-t border-[#10231C]/10 pt-2">
            <span className="text-xs font-bold text-[#065F46]">{displayLabel}</span>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="rounded-lg bg-emerald-50 px-3 py-1 text-xs font-bold text-[#065F46] hover:bg-emerald-100"
            >
              ঠিক আছে
            </button>
          </div>
        </div>,
          document.body,
        )}
    </div>
  );
}
