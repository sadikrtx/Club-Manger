import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  Bell,
  CheckCircle2,
  ChevronRight,
  Clock,
  type LucideIcon,
} from 'lucide-react';
import { ProgressRing, CHART_COLORS } from './Charts';
import { useAuth } from '../context/AuthContext';
import { useRoleView } from '../context/RoleViewContext';
import { getRoleScopeSubtitle } from '../lib/rolePermissions';
import { ROLE_META } from '../lib/roles';
import { formatPercentBn, toBanglaDigits } from '../lib/format';
import type { ClubProfile, MemberRecord, UserProfile } from '../types/club';
import type { DashboardNotificationItem } from '../hooks/useRoleDashboardData';

export interface PerformanceMetricBar {
  key: string;
  label: string;
  valueLabel: string;
  percent: number | null;
  color?: string;
}

export interface TodayActionItem {
  id: string;
  title: string;
  subtitle: string;
  to: string;
  icon: LucideIcon;
  tone?: 'emerald' | 'amber' | 'rose';
  count?: number;
}

export interface QuickActionLink {
  label: string;
  to: string;
  icon: LucideIcon;
  primary?: boolean;
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length >= 2) return `${parts[0].charAt(0)}${parts[1].charAt(0)}`;
  return (parts[0] || 'স').slice(0, 2);
}

/**
 * Shared role dashboard header:
 * photo/initials, name, clean unboxed role · member number · club metadata,
 * separate Role Switcher (when multi-role or committee + member view),
 * and role-relevant performance ring + mini bars.
 */
export function DashboardProfileHeader({
  profile,
  clubProfile,
  myMemberRecord,
  ringPercent,
  ringLabel,
  ringCaption,
  ringColor = CHART_COLORS.income,
  bars = [],
}: {
  profile: UserProfile;
  clubProfile: ClubProfile | null;
  myMemberRecord?: MemberRecord | null;
  ringPercent: number | null;
  ringLabel: string;
  ringCaption: string;
  ringColor?: string;
  bars?: PerformanceMetricBar[];
}) {
  const { avatarUrl } = useAuth();
  const { effectiveRole, availableRoles, setRoleView } = useRoleView();
  const roleMeta = ROLE_META[effectiveRole];
  const scopeNote = getRoleScopeSubtitle(effectiveRole);
  const clubName = clubProfile?.nameBn || clubProfile?.nameEn || 'ক্লাব';
  const showRoleSwitcher = availableRoles.length > 1;

  return (
    <section className="rounded-[24px] border border-[#10231C]/10 bg-white p-5 shadow-sm dark:border-emerald-200/15 dark:bg-[#0D221B] sm:p-6">
      <div className="flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
        {/* Identity block */}
        <div className="flex min-w-0 items-start gap-4">
          {avatarUrl ? (
            <img
              src={avatarUrl}
              alt={profile.name || 'সদস্য'}
              className="h-14 w-14 shrink-0 rounded-full object-cover ring-2 ring-[#059669]/20"
            />
          ) : (
            <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-[#ECFDF5] text-base font-bold text-[#065F46] ring-2 ring-[#059669]/20">
              {getInitials(profile.name || 'স')}
            </div>
          )}

          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
              <h2 className="truncate text-lg font-bold tracking-tight text-[#10231C] dark:text-white sm:text-xl">
                {profile.name || 'সদস্য'}
              </h2>
              <span className="inline-flex items-center rounded-md bg-[#ECFDF5] px-2 py-0.5 text-[11px] font-bold text-[#065F46] dark:bg-emerald-900/50 dark:text-emerald-200">
                {roleMeta.label}
              </span>
            </div>

            <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs font-medium text-[#47635A] dark:text-emerald-100/75">
              <span>{clubName}</span>
              {myMemberRecord?.memberNumber && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="tabular-nums">সদস্য নং {toBanglaDigits(myMemberRecord.memberNumber)}</span>
                </>
              )}
              {scopeNote && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>{scopeNote}</span>
                </>
              )}
            </p>

            {/* Role switcher (separate from multi-club switcher) */}
            {showRoleSwitcher &&
              (availableRoles.length > 3 ? (
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  <label
                    htmlFor="header-role-preview"
                    className="text-[11px] font-bold text-[#47635A] dark:text-emerald-200/80"
                  >
                    ভূমিকা প্রিভিউ:
                  </label>
                  <select
                    id="header-role-preview"
                    value={effectiveRole}
                    onChange={(e) => setRoleView(e.target.value as typeof effectiveRole)}
                    className="min-h-[34px] rounded-xl border border-[#059669]/25 bg-[#F4F7F6] px-3 text-xs font-bold text-[#065F46] focus:border-[#059669] focus:outline-none dark:border-emerald-300/25 dark:bg-emerald-950/70 dark:text-emerald-100"
                  >
                    {availableRoles.map((r) => (
                      <option key={r} value={r}>
                        {ROLE_META[r].label}
                      </option>
                    ))}
                  </select>
                </div>
              ) : (
                <div
                  className="mt-3 inline-flex flex-wrap items-center gap-1 rounded-xl bg-[#F4F7F6] p-1 dark:bg-emerald-950/60"
                  role="tablist"
                  aria-label="ড্যাশবোর্ড ভূমিকা পরিবর্তন"
                >
                  {availableRoles.map((r) => {
                    const active = r === effectiveRole;
                    const meta = ROLE_META[r];
                    return (
                      <button
                        key={r}
                        type="button"
                        role="tab"
                        aria-selected={active}
                        onClick={() => setRoleView(r)}
                        className={`tap-scale min-h-[30px] rounded-lg px-2.5 text-xs font-semibold transition-colors ${
                          active
                            ? 'bg-white text-[#065F46] shadow-sm dark:bg-[#059669] dark:text-white'
                            : 'text-[#47635A] hover:text-[#10231C] dark:text-emerald-100/70'
                        }`}
                      >
                        {meta.label}
                      </button>
                    );
                  })}
                </div>
              ))}
          </div>
        </div>

        {/* Performance ring + mini bars */}
        <div className="flex flex-col gap-4 border-t border-[#10231C]/8 pt-4 sm:flex-row sm:items-center lg:border-l lg:border-t-0 lg:pl-6 lg:pt-0 dark:border-emerald-200/12">
          <div className="flex items-center gap-3 shrink-0">
            <ProgressRing
              percent={ringPercent}
              size={68}
              strokeWidth={7}
              color={ringColor}
            />
            <div className="min-w-0">
              <p className="text-xs font-bold text-[#10231C] dark:text-white">{ringLabel}</p>
              <p className="mt-0.5 text-[11px] text-[#47635A] dark:text-emerald-100/70">{ringCaption}</p>
            </div>
          </div>

          {bars.length > 0 && (
            <div className="w-full space-y-2 sm:w-52">
              {bars.map((bar) => (
                <div key={bar.key} className="space-y-1">
                  <div className="flex items-center justify-between gap-2 text-[11px]">
                    <span className="truncate font-medium text-[#47635A] dark:text-emerald-100/75">
                      {bar.label}
                    </span>
                    <span className="shrink-0 font-bold tabular-nums text-[#10231C] dark:text-white">
                      {bar.valueLabel}
                    </span>
                  </div>
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#10231C]/8 dark:bg-emerald-200/15">
                    <div
                      className="h-full rounded-full transition-all duration-500"
                      style={{
                        width: `${bar.percent === null ? 0 : Math.min(100, Math.max(bar.percent > 0 ? 4 : 0, bar.percent))}%`,
                        backgroundColor: bar.color ?? CHART_COLORS.income,
                      }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}

/**
 * Flat, single-surface KPI metric tile with tabular Bangla numerals.
 */
export function DashboardKpiTile({
  label,
  value,
  sublabel,
  to,
  tone = 'default',
  icon: Icon,
}: {
  label: string;
  value: string;
  sublabel?: string;
  to?: string;
  tone?: 'default' | 'emerald' | 'amber' | 'rose';
  icon?: LucideIcon;
}) {
  const valueTone =
    tone === 'emerald'
      ? 'text-[#065F46] dark:text-emerald-300'
      : tone === 'amber'
        ? 'text-amber-700 dark:text-amber-300'
        : tone === 'rose'
          ? 'text-rose-700 dark:text-rose-300'
          : 'text-[#10231C] dark:text-white';

  const iconTone =
    tone === 'amber'
      ? 'bg-amber-50 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300'
      : tone === 'rose'
        ? 'bg-rose-50 text-rose-700 dark:bg-rose-950/40 dark:text-rose-300'
        : 'bg-[#ECFDF5] text-[#059669] dark:bg-emerald-950/50 dark:text-emerald-300';

  const content = (
    <div className="flex h-full items-start justify-between gap-3 rounded-2xl border border-[#10231C]/8 bg-white p-4 transition-colors hover:border-[#059669]/30 dark:border-emerald-200/12 dark:bg-[#0D221B]">
      <div className="min-w-0">
        <p className="text-xs font-medium text-[#47635A] dark:text-emerald-100/70">{label}</p>
        <p className={`mt-1.5 text-2xl font-bold tracking-tight tabular-nums leading-none ${valueTone}`}>
          {value}
        </p>
        {sublabel && (
          <p className="mt-1.5 truncate text-[11px] font-medium text-[#47635A] dark:text-emerald-100/65">
            {sublabel}
          </p>
        )}
      </div>
      {Icon && (
        <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${iconTone}`}>
          <Icon className="h-[18px] w-[18px]" aria-hidden="true" />
        </span>
      )}
    </div>
  );

  if (to) {
    return (
      <Link to={to} className="tap-scale block h-full">
        {content}
      </Link>
    );
  }
  return content;
}

/**
 * Role-tailored action bar: max ONE solid emerald primary CTA, others clean outline.
 */
export function QuickActionStrip({ actions }: { actions: QuickActionLink[] }) {
  if (actions.length === 0) return null;
  return (
    <div className="flex flex-wrap items-center gap-2">
      {actions.map((action) => {
        const Icon = action.icon;
        return (
          <Link
            key={`${action.to}-${action.label}`}
            to={action.to}
            className={
              action.primary
                ? 'tap-scale inline-flex min-h-[40px] items-center gap-2 rounded-xl bg-[#059669] px-4 text-xs font-semibold text-white shadow-sm hover:bg-[#065F46]'
                : 'tap-scale inline-flex min-h-[40px] items-center gap-2 rounded-xl border border-[#10231C]/12 bg-white px-3.5 text-xs font-semibold text-[#10231C] hover:border-[#059669]/35 hover:bg-[#ECFDF5]/60 dark:border-emerald-200/15 dark:bg-[#0D221B] dark:text-white'
            }
          >
            <Icon className={`h-4 w-4 shrink-0 ${action.primary ? 'text-white' : 'text-[#059669]'}`} aria-hidden="true" />
            <span>{action.label}</span>
          </Link>
        );
      })}
    </div>
  );
}

/**
 * 'আজ আমার কাজ' card powered by real Firestore queues.
 */
export function TodayWorkCard({
  title = 'আজ আমার কাজ',
  items,
  emptyText = 'আজ কোনো বাকি কাজ নেই — সব হালনাগাদ আছে।',
  viewAllTo = '/tasks',
}: {
  title?: string;
  items: TodayActionItem[];
  emptyText?: string;
  viewAllTo?: string;
}) {
  return (
    <section className="rounded-[22px] border border-[#10231C]/10 bg-white p-5 dark:border-emerald-200/15 dark:bg-[#0D221B]">
      <div className="mb-3 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Clock className="h-4 w-4 text-[#059669]" aria-hidden="true" />
          <h3 className="text-sm font-bold text-[#10231C] dark:text-white">{title}</h3>
          {items.length > 0 && (
            <span className="text-xs font-bold tabular-nums text-[#059669]">
              ({toBanglaDigits(items.length)})
            </span>
          )}
        </div>
        <Link
          to={viewAllTo}
          className="inline-flex items-center gap-1 text-xs font-semibold text-[#065F46] hover:underline dark:text-emerald-300"
        >
          সব দেখুন
          <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
        </Link>
      </div>

      {items.length === 0 ? (
        <div className="flex items-center gap-2.5 rounded-xl bg-[#F4F7F6] px-4 py-4 text-xs font-medium text-[#47635A] dark:bg-emerald-950/40 dark:text-emerald-100/75">
          <CheckCircle2 className="h-4 w-4 shrink-0 text-[#059669]" aria-hidden="true" />
          <span>{emptyText}</span>
        </div>
      ) : (
        <div className="divide-y divide-[#10231C]/6 dark:divide-emerald-200/10">
          {items.slice(0, 6).map((item) => {
            const Icon = item.icon;
            const iconStyle =
              item.tone === 'rose'
                ? 'bg-rose-50 text-rose-700 dark:bg-rose-950/40 dark:text-rose-300'
                : item.tone === 'amber'
                  ? 'bg-amber-50 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300'
                  : 'bg-[#ECFDF5] text-[#059669] dark:bg-emerald-950/50 dark:text-emerald-300';
            return (
              <Link
                key={item.id}
                to={item.to}
                className="flex min-h-[54px] items-center justify-between gap-3 py-2.5 transition-colors hover:opacity-85"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${iconStyle}`}>
                    <Icon className="h-4 w-4" aria-hidden="true" />
                  </span>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-[#10231C] dark:text-white">
                      {item.title}
                    </p>
                    <p className="truncate text-xs text-[#47635A] dark:text-emerald-100/70">
                      {item.subtitle}
                    </p>
                  </div>
                </div>
                <div className="flex shrink-0 items-center gap-1.5">
                  {typeof item.count === 'number' && item.count > 0 && (
                    <span
                      className={`text-xs font-bold tabular-nums ${
                        item.tone === 'rose'
                          ? 'text-rose-700'
                          : item.tone === 'amber'
                            ? 'text-amber-700'
                            : 'text-[#065F46]'
                      }`}
                    >
                      {toBanglaDigits(item.count)}
                    </span>
                  )}
                  <ArrowRight className="h-4 w-4 text-[#47635A]/60" aria-hidden="true" />
                </div>
              </Link>
            );
          })}
        </div>
      )}
    </section>
  );
}

/**
 * Role-relevant notification feed (from real clubNotifications + unread notices).
 */
export function RoleNotificationsCard({
  notifications,
  uid,
  extraNoticeTitle,
  extraNoticeTo,
  extraNoticeCount = 0,
}: {
  notifications: DashboardNotificationItem[];
  uid?: string | null;
  extraNoticeTitle?: string;
  extraNoticeTo?: string;
  extraNoticeCount?: number;
}) {
  const unread = notifications.slice(0, 4);

  return (
    <section className="rounded-[22px] border border-[#10231C]/10 bg-white p-5 dark:border-emerald-200/15 dark:bg-[#0D221B]">
      <div className="mb-3 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Bell className="h-4 w-4 text-[#059669]" aria-hidden="true" />
          <h3 className="text-sm font-bold text-[#10231C] dark:text-white">প্রাসঙ্গিক বিজ্ঞপ্তি</h3>
        </div>
        <Link
          to="/notifications"
          className="inline-flex items-center gap-1 text-xs font-semibold text-[#065F46] hover:underline dark:text-emerald-300"
        >
          সবগুলো
          <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
        </Link>
      </div>

      {extraNoticeCount > 0 && extraNoticeTitle && extraNoticeTo && (
        <Link
          to={extraNoticeTo}
          className="mb-2 flex items-center justify-between gap-2 rounded-xl bg-[#ECFDF5] px-3.5 py-2.5 text-xs font-semibold text-[#065F46] hover:bg-emerald-100/80 dark:bg-emerald-950/50 dark:text-emerald-200"
        >
          <span className="truncate">{extraNoticeTitle}</span>
          <span className="shrink-0 font-bold tabular-nums">{toBanglaDigits(extraNoticeCount)}</span>
        </Link>
      )}

      {unread.length === 0 ? (
        extraNoticeCount === 0 && (
          <p className="rounded-xl bg-[#F4F7F6] px-4 py-4 text-xs text-[#47635A] dark:bg-emerald-950/40 dark:text-emerald-100/70">
            এই মুহূর্তে নতুন কোনো বিজ্ঞপ্তি নেই।
          </p>
        )
      ) : (
        <div className="divide-y divide-[#10231C]/6 dark:divide-emerald-200/10">
          {unread.map((n) => {
            const isRead = Boolean(uid) && (n.readByUids || []).includes(uid as string);
            return (
              <Link
                key={n.id}
                to={n.linkTo || '/notifications'}
                className="block py-2.5 transition-opacity hover:opacity-80"
              >
                <p className={`truncate text-xs ${isRead ? 'font-medium text-[#47635A]' : 'font-bold text-[#10231C] dark:text-white'}`}>
                  {n.title}
                </p>
                {n.body && (
                  <p className="mt-0.5 line-clamp-1 text-[11px] text-[#47635A] dark:text-emerald-100/65">
                    {n.body}
                  </p>
                )}
              </Link>
            );
          })}
        </div>
      )}
    </section>
  );
}

/**
 * Simple horizontal metric row used in secondary summary panels.
 */
export function DashboardStatRow({
  label,
  value,
  sublabel,
  to,
}: {
  label: string;
  value: string;
  sublabel?: string;
  to?: string;
}) {
  const row = (
    <div className="flex items-center justify-between gap-3 py-2.5">
      <div className="min-w-0">
        <p className="truncate text-sm font-medium text-[#10231C] dark:text-white">{label}</p>
        {sublabel && <p className="truncate text-[11px] text-[#47635A] dark:text-emerald-100/65">{sublabel}</p>}
      </div>
      <span className="shrink-0 text-sm font-bold tabular-nums text-[#065F46] dark:text-emerald-300">
        {value}
      </span>
    </div>
  );
  if (to) return <Link to={to} className="block hover:opacity-85">{row}</Link>;
  return row;
}

/**
 * Consistent helper section container.
 */
export function DashboardCard({
  title,
  actionLabel,
  actionTo,
  children,
  className = '',
}: {
  title: string;
  actionLabel?: string;
  actionTo?: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={`rounded-[22px] border border-[#10231C]/10 bg-white p-5 dark:border-emerald-200/15 dark:bg-[#0D221B] ${className}`}>
      <div className="mb-3 flex items-center justify-between gap-2">
        <h3 className="text-sm font-bold text-[#10231C] dark:text-white">{title}</h3>
        {actionLabel && actionTo && (
          <Link
            to={actionTo}
            className="inline-flex items-center gap-1 text-xs font-semibold text-[#065F46] hover:underline dark:text-emerald-300"
          >
            {actionLabel}
            <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>
        )}
      </div>
      {children}
    </section>
  );
}

export function formatPctOrDash(value: number | null): string {
  return value === null ? '—' : formatPercentBn(value);
}
