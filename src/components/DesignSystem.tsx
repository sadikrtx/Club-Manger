import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import type { LucideIcon } from 'lucide-react';

interface EmptyStateTemplate {
  id: string;
  label: string;
  onClick: () => void;
}

interface EmptyStateProps {
  icon: LucideIcon;
  title: string;
  description?: string;
  ctaLabel?: string;
  onCtaClick?: () => void;
  ctaTo?: string;
  templates?: EmptyStateTemplate[];
  templatesLabel?: string;
  className?: string;
}

/**
 * Single designed empty state used across every list & module.
 * Soft neutral illustration emblem, concise Bangla copy, ONE primary emerald CTA,
 * and optional starter template chips.
 */
export function EmptyState({
  icon: Icon,
  title,
  ctaLabel,
  onCtaClick,
  ctaTo,
  className = '',
}: EmptyStateProps) {
  return (
    <div
      className={`list-card flex flex-wrap items-center justify-between gap-3 rounded-[16px] px-4 py-4 ${className}`}
    >
      <div className="flex min-w-0 items-center gap-3">
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#F3F6F5] text-[#47635A]">
          <Icon className="h-4.5 w-4.5" aria-hidden="true" />
        </span>
        <p className="truncate text-sm font-semibold text-[#10231C]">{title}</p>
      </div>
      {ctaLabel && ctaTo && (
        <Link
          to={ctaTo}
          className="tap-scale inline-flex min-h-[38px] shrink-0 items-center justify-center rounded-xl bg-[#065F46] px-4 text-xs font-semibold text-white whitespace-nowrap hover:bg-[#054d39]"
        >
          {ctaLabel}
        </Link>
      )}
      {ctaLabel && !ctaTo && onCtaClick && (
        <button
          type="button"
          onClick={onCtaClick}
          className="tap-scale inline-flex min-h-[38px] shrink-0 items-center justify-center rounded-xl bg-[#065F46] px-4 text-xs font-semibold text-white whitespace-nowrap hover:bg-[#054d39]"
        >
          {ctaLabel}
        </button>
      )}
    </div>
  );
}

/**
 * Quiet section heading bar inside a page — avoids duplicate page titles.
 */
export function SectionBar({
  title,
  meta,
  action,
}: {
  title: string;
  meta?: string;
  action?: ReactNode;
}) {
  return (
    <div className="flex items-end justify-between gap-3">
      <div className="min-w-0">
        <h2 className="text-base font-bold text-[#10231C]">{title}</h2>
        {meta && <p className="mt-0.5 text-xs text-[#47635A]">{meta}</p>}
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  );
}
