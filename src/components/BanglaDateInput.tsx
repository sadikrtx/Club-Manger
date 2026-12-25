import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Calendar, ChevronLeft, ChevronRight, X } from 'lucide-react';
import { BANGLA_MONTHS, toBanglaDigits, toEnglishDigits } from '../lib/format';

const WEEKDAYS_SHORT_BN = ['রবি', 'সোম', 'মঙ্গল', 'বুধ', 'বৃহঃ', 'শুক্র', 'শনি'] as const;

/**
 * Converts canonical ISO "YYYY-MM-DD" to display/masked "DD-MM-YYYY".
 */
function isoToDisplay(iso: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec((iso || '').trim());
  if (!m) return '';
  return toBanglaDigits(`${m[3]}-${m[2]}-${m[1]}`);
}

/**
 * Formats user typing into a clean Bangla "দিন-মাস-বছর" mask while accepting Bangla & English digits.
 */
function maskDayMonthYear(raw: string): string {
  const digits = toEnglishDigits(raw).replace(/\D/g, '').slice(0, 8);
  if (digits.length <= 2) return toBanglaDigits(digits);
  if (digits.length <= 4) return toBanglaDigits(`${digits.slice(0, 2)}-${digits.slice(2)}`);
  return toBanglaDigits(`${digits.slice(0, 2)}-${digits.slice(2, 4)}-${digits.slice(4, 8)}`);
}

/**
 * Validates and converts Bangla/English "DD-MM-YYYY" to ISO "YYYY-MM-DD". Returns null if invalid/incomplete.
 */
function displayToIso(display: string): string | null {
  const normalized = toEnglishDigits(display).trim();
  const m = /^(\d{2})-(\d{2})-(\d{4})$/.exec(normalized);
  if (!m) return null;
  const day = Number(m[1]);
  const month = Number(m[2]);
  const year = Number(m[3]);
  if (year < 1900 || year > 2100 || month < 1 || month > 12 || day < 1 || day > 31) {
    return null;
  }
  const dt = new Date(year, month - 1, day);
  if (dt.getFullYear() !== year || dt.getMonth() !== month - 1 || dt.getDate() !== day) {
    return null;
  }
  return `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

function getTodayIsoLocal(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export interface BanglaDateInputProps {
  id?: string;
  name?: string;
  value: string;
  onChange: (isoDate: string) => void;
  min?: string;
  max?: string;
  disabled?: boolean;
  required?: boolean;
  placeholder?: string;
  className?: string;
  ariaLabel?: string;
  'aria-label'?: string;
}

/**
 * Locale-independent DD-MM-YYYY masked date input with a Bangla calendar popover.
 * Always stores/emits ISO YYYY-MM-DD so Firestore schemas and queries stay untouched.
 */
export function BanglaDateInput({
  id,
  name,
  value,
  onChange,
  min,
  max,
  disabled = false,
  required = false,
  placeholder = 'দিন-মাস-বছর',
  className = '',
  ariaLabel,
  'aria-label': ariaLabelAttr,
}: BanglaDateInputProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const popoverRef = useRef<HTMLDivElement | null>(null);
  const [text, setText] = useState<string>(() => isoToDisplay(value));
  const [open, setOpen] = useState(false);
  const [popPos, setPopPos] = useState<{
    left: number;
    top?: number;
    bottom?: number;
    width: number;
    maxHeight: number;
  }>({ left: 8, top: 8, width: 280, maxHeight: 360 });

  const initialCal = useMemo(() => {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value || '');
    if (m) return { year: Number(m[1]), month: Number(m[2]) - 1 };
    const now = new Date();
    return { year: now.getFullYear(), month: now.getMonth() };
  }, [value]);

  const [viewYear, setViewYear] = useState(initialCal.year);
  const [viewMonth, setViewMonth] = useState(initialCal.month);

  // Sync external value changes into displayed DD-MM-YYYY text
  useEffect(() => {
    setText(isoToDisplay(value));
  }, [value]);

  // Keep popover month synced when opened
  useEffect(() => {
    if (open) {
      setViewYear(initialCal.year);
      setViewMonth(initialCal.month);
    }
  }, [open, initialCal.year, initialCal.month]);

  const updatePopoverPosition = useCallback(() => {
    const anchor = containerRef.current;
    if (!anchor) return;
    const rect = anchor.getBoundingClientRect();
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const margin = 8;
    const popW = Math.min(280, vw - margin * 2);
    const left = Math.max(margin, Math.min(rect.left, vw - popW - margin));
    const spaceBelow = vh - rect.bottom - margin;
    const spaceAbove = rect.top - margin;
    if (spaceBelow >= 320 || spaceBelow >= spaceAbove) {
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

  // Close popover on outside click / Escape and keep coordinates synced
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

  const handleTextChange = (raw: string) => {
    const masked = maskDayMonthYear(raw);
    setText(masked);
    if (masked === '') {
      onChange('');
      return;
    }
    const iso = displayToIso(masked);
    if (iso) {
      onChange(iso);
    }
  };

  const handleBlur = () => {
    if (!text.trim()) {
      onChange('');
      return;
    }
    const iso = displayToIso(text);
    if (iso) {
      onChange(iso);
      setText(isoToDisplay(iso));
    } else {
      // Restore last valid ISO value so invalid text is never silently submitted
      setText(isoToDisplay(value));
    }
  };

  const calendarCells = useMemo(() => {
    const firstDay = new Date(viewYear, viewMonth, 1).getDay();
    const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
    const cells: Array<{ day: number; iso: string } | null> = [];
    for (let i = 0; i < firstDay; i += 1) cells.push(null);
    for (let d = 1; d <= daysInMonth; d += 1) {
      const iso = `${String(viewYear).padStart(4, '0')}-${String(viewMonth + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      cells.push({ day: d, iso });
    }
    return cells;
  }, [viewYear, viewMonth]);

  const prevMonth = () => {
    if (viewMonth === 0) {
      setViewYear((y) => y - 1);
      setViewMonth(11);
    } else {
      setViewMonth((m) => m - 1);
    }
  };

  const nextMonth = () => {
    if (viewMonth === 11) {
      setViewYear((y) => y + 1);
      setViewMonth(0);
    } else {
      setViewMonth((m) => m + 1);
    }
  };

  const selectIso = (iso: string) => {
    if ((min && iso < min) || (max && iso > max)) return;
    onChange(iso);
    setText(isoToDisplay(iso));
    setOpen(false);
  };

  const todayIso = getTodayIsoLocal();
  const resolvedAriaLabel = ariaLabelAttr || ariaLabel || 'তারিখ (দিন-মাস-বছর)';

  // Strip width utility from caller className if needed by wrapping cleanly
  const inputCls = className
    ? `${className} pr-11 tabular-nums`
    : 'min-h-[48px] w-full rounded-2xl border border-[#065F46]/15 bg-white pl-4 pr-11 text-sm tabular-nums text-[#10231C] placeholder:text-[#47635A]/60 focus:border-[#059669] focus:outline-none focus:ring-2 focus:ring-[#059669]/20';

  return (
    <div ref={containerRef} className="relative w-full">
      <input
        id={id}
        name={name}
        type="text"
        inputMode="numeric"
        autoComplete="off"
        lang="bn"
        disabled={disabled}
        required={required}
        value={text}
        onChange={(e) => handleTextChange(e.target.value)}
        onBlur={handleBlur}
        placeholder={placeholder}
        aria-label={resolvedAriaLabel}
        maxLength={10}
        className={inputCls}
      />
      <button
        type="button"
        disabled={disabled}
        onClick={() => setOpen((prev) => !prev)}
        aria-label="বাংলা ক্যালেন্ডার খুলুন"
        className="tap-scale absolute right-1 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-xl text-[#065F46] hover:bg-emerald-50 disabled:opacity-40"
      >
        <Calendar className="h-4 w-4" />
      </button>

      {open &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            ref={popoverRef}
            role="dialog"
            aria-label="তারিখ নির্বাচন"
            style={{
              position: 'fixed',
              left: popPos.left,
              top: popPos.top,
              bottom: popPos.bottom,
              width: popPos.width,
              maxHeight: popPos.maxHeight,
              zIndex: 80,
            }}
            className="overflow-y-auto rounded-2xl border border-[#065F46]/15 bg-white p-3 shadow-2xl dark:bg-[#0B1F19]"
          >
            {/* Header: Month + Year nav */}
            <div className="mb-2.5 flex items-center justify-between gap-1">
              <button
                type="button"
                onClick={prevMonth}
                aria-label="আগের মাস"
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl text-[#065F46] hover:bg-emerald-50"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <div className="flex min-w-0 items-center gap-1">
                <select
                  value={viewMonth}
                  onChange={(e) => setViewMonth(Number(e.target.value))}
                  aria-label="মাস"
                  className="rounded-lg border border-[#065F46]/15 bg-emerald-50/70 px-1.5 py-1 text-xs font-bold text-[#065F46] focus:outline-none"
                >
                  {BANGLA_MONTHS.map((mName, idx) => (
                    <option key={mName} value={idx}>
                      {mName}
                    </option>
                  ))}
                </select>
                <select
                  value={viewYear}
                  onChange={(e) => setViewYear(Number(e.target.value))}
                  aria-label="বছর"
                  className="rounded-lg border border-[#065F46]/15 bg-white px-1.5 py-1 text-center text-xs font-bold tabular-nums text-[#10231C] focus:outline-none"
                >
                  {Array.from({ length: 101 }, (_, i) => new Date().getFullYear() - 80 + i).map((yr) => (
                    <option key={yr} value={yr}>
                      {toBanglaDigits(yr)}
                    </option>
                  ))}
                </select>
              </div>
              <button
                type="button"
                onClick={nextMonth}
                aria-label="পরের মাস"
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl text-[#065F46] hover:bg-emerald-50"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>

            {/* Weekday row */}
            <div className="mb-1 grid grid-cols-7 text-center text-[10px] font-bold text-[#47635A]">
              {WEEKDAYS_SHORT_BN.map((wd) => (
                <span key={wd} className="py-1">
                  {wd}
                </span>
              ))}
            </div>

            {/* Day grid */}
            <div className="grid grid-cols-7 gap-0.5 text-center">
              {calendarCells.map((cell, idx) => {
                if (!cell) return <span key={`empty-${idx}`} className="h-8" />;
                const isSelected = value === cell.iso;
                const isToday = todayIso === cell.iso;
                const isDisabled = Boolean((min && cell.iso < min) || (max && cell.iso > max));
                return (
                  <button
                    key={cell.iso}
                    type="button"
                    disabled={isDisabled}
                    onClick={() => selectIso(cell.iso)}
                    className={`flex h-8 w-full items-center justify-center rounded-lg text-xs font-semibold transition-colors ${
                      isSelected
                        ? 'bg-[#059669] text-white'
                        : isToday
                          ? 'border border-[#059669] bg-emerald-50 text-[#065F46]'
                          : 'text-[#10231C] hover:bg-emerald-50'
                    } disabled:cursor-not-allowed disabled:opacity-30`}
                  >
                    {toBanglaDigits(cell.day)}
                  </button>
                );
              })}
            </div>

            {/* Footer quick actions */}
            <div className="mt-2.5 flex items-center justify-between border-t border-[#10231C]/10 pt-2">
              <button
                type="button"
                onClick={() => selectIso(todayIso)}
                className="rounded-lg bg-emerald-50 px-2.5 py-1 text-xs font-bold text-[#065F46] hover:bg-emerald-100"
              >
                আজ
              </button>
              <div className="flex items-center gap-1">
                {value && !required && (
                  <button
                    type="button"
                    onClick={() => {
                      onChange('');
                      setText('');
                      setOpen(false);
                    }}
                    className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-semibold text-rose-700 hover:bg-rose-50"
                  >
                    <X className="h-3 w-3" />
                    <span>মুছুন</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  className="rounded-lg px-2 py-1 text-xs font-semibold text-[#47635A] hover:bg-slate-100"
                >
                  বন্ধ
                </button>
              </div>
            </div>
          </div>,
          document.body,
        )}
    </div>
  );
}
