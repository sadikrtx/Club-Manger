import { type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { Check, ChevronRight, type LucideIcon } from 'lucide-react';

interface EmptyStateProps {
  icon: LucideIcon;
  title: string;
  description?: string;
  ctaLabel?: string;
  onCtaClick?: () => void;
  ctaTo?: string;
  className?: string;
}

/**
 * Single designed empty state used across every list & module.
 * Soft neutral icon, concise Bangla copy, at most ONE primary emerald action.
 */
export function EmptyState({
  icon: Icon,
  title,
  description,
  ctaLabel,
  onCtaClick,
  ctaTo,
  className = '',
}: EmptyStateProps) {
  return (
    <div
      className={`list-card flex flex-col items-center justify-center rounded-[20px] px-6 py-10 text-center sm:py-12 ${className}`}
    >
      <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-[#ECFDF5] text-[#059669]">
        <Icon className="h-6 w-6" aria-hidden="true" />
      </div>
      <h3 className="mt-4 text-base font-bold text-[#10231C]">{title}</h3>
      {description && (
        <p className="mt-1.5 max-w-sm text-sm leading-relaxed text-[#47635A]">
          {description}
        </p>
      )}
      {ctaLabel && ctaTo && (
        <Link
          to={ctaTo}
          className="tap-scale mt-5 inline-flex min-h-[44px] items-center justify-center rounded-xl bg-[#059669] px-5 text-sm font-semibold text-white hover:bg-[#065F46]"
        >
          {ctaLabel}
        </Link>
      )}
      {ctaLabel && !ctaTo && onCtaClick && (
        <button
          type="button"
          onClick={onCtaClick}
          className="tap-scale mt-5 inline-flex min-h-[44px] items-center justify-center rounded-xl bg-[#059669] px-5 text-sm font-semibold text-white hover:bg-[#065F46]"
        >
          {ctaLabel}
        </button>
      )}
    </div>
  );
}

export interface SetupStepItem {
  id: string;
  title: string;
  hint: string;
  done: boolean;
  to: string;
}

/**
 * Calm, honest onboarding checklist for new/quiet clubs so users see
 * actionable next steps instead of a wall of ৳0 / 0 stat boxes.
 */
export function SetupChecklistCard({
  steps,
  heading = 'ক্লাব সেটআপ',
}: {
  steps: SetupStepItem[];
  heading?: string;
}) {
  const completed = steps.filter((s) => s.done).length;
  const total = steps.length;
  const pct = total > 0 ? Math.round((completed / total) * 100) : 0;

  return (
    <section className="list-card overflow-hidden rounded-[20px]">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#10231C]/8 px-5 py-4">
        <div>
          <h2 className="text-base font-bold text-[#10231C]">
            {heading} {completed}/{total}
          </h2>
          <p className="mt-0.5 text-xs text-[#47635A]">
            কয়েকটি ধাপ সম্পন্ন করলেই আপনার ক্লাব পুরোপুরি প্রস্তুত হবে
          </p>
        </div>
        <span className="text-sm font-bold tabular-nums text-[#065F46]">
          {pct}%
        </span>
      </div>
      <div className="h-1.5 w-full bg-[#10231C]/6">
        <div
          className="h-full bg-[#059669] transition-all duration-300"
          style={{ width: `${pct}%` }}
        />
      </div>
      <div className="divide-y divide-[#10231C]/8">
        {steps.map((step) => (
          <Link
            key={step.id}
            to={step.to}
            className="flex min-h-[56px] items-center justify-between gap-3 px-5 py-3 transition-colors hover:bg-[#ECFDF5]/60"
          >
            <div className="flex min-w-0 items-center gap-3">
              <span
                className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full border text-xs ${
                  step.done
                    ? 'border-[#059669] bg-[#059669] text-white'
                    : 'border-[#10231C]/20 bg-white text-transparent'
                }`}
                aria-hidden="true"
              >
                <Check className="h-3.5 w-3.5" />
              </span>
              <div className="min-w-0">
                <p
                  className={`truncate text-sm font-semibold ${
                    step.done ? 'text-[#47635A] line-through' : 'text-[#10231C]'
                  }`}
                >
                  {step.title}
                </p>
                <p className="truncate text-xs text-[#47635A]">{step.hint}</p>
              </div>
            </div>
            {!step.done && (
              <ChevronRight className="h-4 w-4 shrink-0 text-[#47635A]" aria-hidden="true" />
            )}
          </Link>
        ))}
      </div>
    </section>
  );
}

/**
 * Clean tappable action row with neutral/emerald icon chip and single arrow color.
 */
export function ActionRow({
  to,
  onClick,
  icon: Icon,
  title,
  meta,
  trailing,
  tone = 'default',
}: {
  to?: string;
  onClick?: () => void;
  icon: LucideIcon;
  title: string;
  meta?: string;
  trailing?: ReactNode;
  tone?: 'default' | 'warning' | 'danger';
}) {
  const iconStyle =
    tone === 'danger'
      ? 'bg-rose-50 text-rose-700'
      : tone === 'warning'
        ? 'bg-amber-50 text-amber-800'
        : 'bg-[#F3F6F5] text-[#065F46]';

  const content = (
    <>
      <div className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${iconStyle}`}>
        <Icon className="h-[18px] w-[18px]" aria-hidden="true" />
      </div>
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-semibold text-[#10231C]">{title}</p>
        {meta && <p className="mt-0.5 truncate text-xs text-[#47635A]">{meta}</p>}
      </div>
      {trailing && <div className="shrink-0">{trailing}</div>}
      <ChevronRight className="h-4 w-4 shrink-0 text-[#47635A]" aria-hidden="true" />
    </>
  );

  const cls =
    'flex min-h-[60px] w-full items-center gap-3 px-4 py-3 text-left transition-colors hover:bg-[#ECFDF5]/60';

  if (to) {
    return (
      <Link to={to} className={cls}>
        {content}
      </Link>
    );
  }
  return (
    <button type="button" onClick={onClick} className={cls}>
      {content}
    </button>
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
