import { useId, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { BarChart3 } from 'lucide-react';
import { formatCompactMoneyBn, formatPercentBn, toBanglaDigits } from '../lib/format';

/**
 * Shared chart colour palette — one disciplined system across the whole app.
 */
export const CHART_COLORS = {
  income: '#059669',
  incomeDark: '#065F46',
  incomeLight: '#10B981',
  expense: '#E11D48',
  expenseLight: '#FB7185',
  users: '#0D9488',
  usersLight: '#2DD4BF',
  warning: '#D97706',
  danger: '#DC2626',
  neutral: '#94A3B8',
  gridLight: 'rgba(16, 35, 28, 0.09)',
  gridDark: 'rgba(167, 243, 208, 0.14)',
} as const;

export interface ChartTemplateGhostProps {
  message?: string;
  ctaLabel?: string;
  ctaTo?: string;
  onCtaClick?: () => void;
  heightClass?: string;
  variant?: 'bars' | 'line' | 'donut';
}

/**
 * Dashed ghost empty chart — never displays fake zero bars or misleading dots.
 */
export function ChartEmptyGhost({
  message = 'এখনো তথ্য নেই',
  ctaLabel,
  ctaTo,
  onCtaClick,
  heightClass = 'h-44',
  variant = 'bars',
}: ChartTemplateGhostProps) {
  return (
    <div
      className={`relative flex ${heightClass} w-full flex-col items-center justify-center overflow-hidden rounded-2xl border border-dashed border-[#065F46]/20 bg-[#F4F7F6]/65 px-4 text-center dark:border-emerald-200/20 dark:bg-emerald-950/30`}
    >
      {variant === 'bars' && (
        <div
          className="pointer-events-none absolute inset-x-8 bottom-4 flex items-end justify-between gap-2.5 opacity-25"
          aria-hidden="true"
        >
          {[32, 54, 40, 72, 48, 60].map((h, idx) => (
            <div
              key={idx}
              className="flex-1 rounded-t-md border border-dashed border-[#065F46]/45 bg-[#059669]/10"
              style={{ height: `${h}px` }}
            />
          ))}
        </div>
      )}
      {variant === 'line' && (
        <svg
          className="pointer-events-none absolute inset-0 h-full w-full opacity-25"
          viewBox="0 0 320 120"
          preserveAspectRatio="none"
          aria-hidden="true"
        >
          <path
            d="M0 95 C 50 85, 85 45, 135 60 C 185 75, 225 25, 275 40 C 295 45, 310 38, 320 35"
            fill="none"
            stroke="#059669"
            strokeWidth="2"
            strokeDasharray="6 6"
          />
        </svg>
      )}
      {variant === 'donut' && (
        <div
          className="pointer-events-none absolute h-24 w-24 rounded-full border-[12px] border-dashed border-[#065F46]/18"
          aria-hidden="true"
        />
      )}
      <div className="relative z-10 flex flex-col items-center gap-2">
        <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-white/90 text-[#059669] shadow-sm dark:bg-[#0D221B]">
          <BarChart3 className="h-4 w-4" aria-hidden="true" />
        </span>
        <p className="text-xs font-semibold text-[#47635A]">{message}</p>
        {ctaLabel && ctaTo && (
          <Link
            to={ctaTo}
            className="tap-scale mt-0.5 inline-flex min-h-[34px] items-center rounded-lg bg-[#059669] px-3.5 text-xs font-semibold text-white hover:bg-[#065F46]"
          >
            {ctaLabel}
          </Link>
        )}
        {ctaLabel && !ctaTo && onCtaClick && (
          <button
            type="button"
            onClick={onCtaClick}
            className="tap-scale mt-0.5 inline-flex min-h-[34px] items-center rounded-lg bg-[#059669] px-3.5 text-xs font-semibold text-white hover:bg-[#065F46]"
          >
            {ctaLabel}
          </button>
        )}
      </div>
    </div>
  );
}

function niceMax(rawMax: number): number {
  if (rawMax <= 0) return 4;
  const magnitude = Math.pow(10, Math.floor(Math.log10(rawMax)));
  const normalized = rawMax / magnitude;
  if (normalized <= 1) return magnitude;
  if (normalized <= 2) return 2 * magnitude;
  if (normalized <= 4) return 4 * magnitude;
  if (normalized <= 5) return 5 * magnitude;
  if (normalized <= 8) return 8 * magnitude;
  return 10 * magnitude;
}

function formatTickValue(val: number, valueFormat: 'money' | 'count' | 'percent'): string {
  if (valueFormat === 'money') return formatCompactMoneyBn(val);
  if (valueFormat === 'percent') return formatPercentBn(val);
  return toBanglaDigits(Math.round(val));
}

export interface GroupedSeriesDef {
  key: string;
  label: string;
  color: string;
  gradientTo?: string;
}

export interface GroupedDatum {
  key: string;
  label: string;
  shortLabel?: string;
  values: Record<string, number>;
}

/**
 * Grouped bar chart with dashed gridlines, Y-axis Bangla labels,
 * interactive legend toggle pills, dark Bangla hover/tap tooltip,
 * mobile-friendly X-axis density, and dashed ghost empty state.
 */
export function GroupedBarChart({
  data,
  series,
  valueFormat = 'count',
  height = 190,
  emptyMessage = 'এখনো তথ্য নেই',
  emptyCtaLabel,
  emptyCtaTo,
  onEmptyCtaClick,
  showLegend = true,
  hideZeroLabels = true,
  thresholdValue,
  thresholdLabel,
}: {
  data: GroupedDatum[];
  series: GroupedSeriesDef[];
  valueFormat?: 'money' | 'count' | 'percent';
  height?: number;
  emptyMessage?: string;
  emptyCtaLabel?: string;
  emptyCtaTo?: string;
  onEmptyCtaClick?: () => void;
  showLegend?: boolean;
  hideZeroLabels?: boolean;
  thresholdValue?: number;
  thresholdLabel?: string;
}) {
  const uid = useId().replace(/:/g, '');
  const [hiddenKeys, setHiddenKeys] = useState<Record<string, boolean>>({});
  const [activeIdx, setActiveIdx] = useState<number | null>(null);

  const visibleSeries = useMemo(
    () => series.filter((s) => !hiddenKeys[s.key]),
    [series, hiddenKeys],
  );

  const hasAnyData = useMemo(
    () =>
      data.some((d) =>
        series.some((s) => Number(d.values[s.key] ?? 0) > 0),
      ),
    [data, series],
  );

  const maxVal = useMemo(() => {
    const raw = Math.max(
      thresholdValue ?? 0,
      ...data.flatMap((d) => visibleSeries.map((s) => Number(d.values[s.key] ?? 0))),
    );
    if (valueFormat === 'percent') return Math.max(100, raw);
    return niceMax(raw);
  }, [data, visibleSeries, valueFormat, thresholdValue]);

  if (!hasAnyData || data.length === 0) {
    return (
      <ChartEmptyGhost
        message={emptyMessage}
        ctaLabel={emptyCtaLabel}
        ctaTo={emptyCtaTo}
        onCtaClick={onEmptyCtaClick}
        variant="bars"
      />
    );
  }

  const ticks = [1, 0.75, 0.5, 0.25, 0];
  const toggleSeries = (key: string) => {
    setHiddenKeys((prev) => {
      const next = { ...prev, [key]: !prev[key] };
      const stillVisible = series.some((s) => !next[s.key]);
      return stillVisible ? next : prev;
    });
  };

  const activeDatum = activeIdx !== null ? data[activeIdx] : null;
  const activeLeftPct =
    activeIdx !== null && data.length > 0
      ? ((activeIdx + 0.5) / data.length) * 100
      : 50;
  const thresholdBottomPct =
    thresholdValue !== undefined && maxVal > 0
      ? Math.min(100, Math.max(0, (thresholdValue / maxVal) * 100))
      : null;

  return (
    <div className="space-y-3" onMouseLeave={() => setActiveIdx(null)}>
      {showLegend && series.length > 1 && (
        <div className="flex flex-wrap items-center gap-2">
          {series.map((s) => {
            const isHidden = Boolean(hiddenKeys[s.key]);
            return (
              <button
                key={s.key}
                type="button"
                onClick={() => toggleSeries(s.key)}
                className={`inline-flex min-h-[28px] items-center gap-1.5 rounded-full border px-2.5 text-[11px] font-semibold transition-all ${
                  isHidden
                    ? 'border-[#10231C]/12 bg-transparent text-[#47635A]/60 line-through'
                    : 'border-[#10231C]/10 bg-[#F4F7F6] text-[#10231C] dark:border-emerald-200/15 dark:bg-emerald-950/60'
                }`}
              >
                <span
                  className="h-2.5 w-2.5 rounded-sm"
                  style={{ backgroundColor: isHidden ? '#94A3B8' : s.color }}
                />
                {s.label}
              </button>
            );
          })}
        </div>
      )}

      <div className="relative flex gap-2">
        {/* Y-axis ticks */}
        <div
          className="flex w-11 shrink-0 flex-col justify-between pb-6 text-right text-[11px] font-medium tabular-nums text-[#47635A]"
          style={{ height: height + 24 }}
          aria-hidden="true"
        >
          {ticks.map((t) => (
            <span key={t} className="leading-none">
              {formatTickValue(maxVal * t, valueFormat)}
            </span>
          ))}
        </div>

        {/* Plot area */}
        <div className="relative flex-1 min-w-0">
          {/* Dashed gridlines */}
          <div
            className="pointer-events-none absolute inset-x-0 top-0 flex flex-col justify-between"
            style={{ height }}
            aria-hidden="true"
          >
            {ticks.map((t) => (
              <div
                key={t}
                className={`w-full border-t ${
                  t === 0
                    ? 'border-[#10231C]/15 dark:border-emerald-200/20'
                    : 'border-dashed border-[#10231C]/10 dark:border-emerald-200/12'
                }`}
              />
            ))}
          </div>

          {/* Optional threshold marker */}
          {thresholdBottomPct !== null && (
            <div
              className="pointer-events-none absolute inset-x-0 z-10 border-t-2 border-dashed border-amber-500/85"
              style={{ bottom: `calc(${thresholdBottomPct}% + 24px)` }}
            >
              {thresholdLabel && (
                <span className="absolute -top-5 right-1 rounded bg-amber-100 px-1.5 py-0.5 text-[11px] font-bold text-amber-900">
                  {thresholdLabel}
                </span>
              )}
            </div>
          )}

          {/* Dark floating Bangla tooltip */}
          {activeDatum && (
            <div
              className="pointer-events-none absolute -top-2 z-30 min-w-[132px] -translate-y-full rounded-xl bg-[#0B1F18] px-3 py-2 text-xs text-white shadow-xl ring-1 ring-emerald-400/20 transition-all duration-150"
              style={{
                left: `${Math.min(82, Math.max(18, activeLeftPct))}%`,
                transform: 'translate(-50%, -100%)',
              }}
              role="tooltip"
            >
              <p className="mb-1 font-bold text-emerald-200">{activeDatum.label}</p>
              <div className="space-y-0.5">
                {visibleSeries.map((s) => (
                  <div key={s.key} className="flex items-center justify-between gap-3 tabular-nums">
                    <span className="inline-flex items-center gap-1.5 text-[11px] text-white/85">
                      <span
                        className="h-2 w-2 rounded-full"
                        style={{ backgroundColor: s.gradientTo ?? s.color }}
                      />
                      {s.label}
                    </span>
                    <span className="font-bold text-white">
                      {formatTickValue(Number(activeDatum.values[s.key] ?? 0), valueFormat)}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Bars */}
          <div className="relative z-10 flex items-end gap-1.5 sm:gap-2.5" style={{ height }}>
            {data.map((item, idx) => {
              const isSelected = activeIdx === idx;
              return (
                <button
                  key={`${uid}-${item.key}`}
                  type="button"
                  onMouseEnter={() => setActiveIdx(idx)}
                  onFocus={() => setActiveIdx(idx)}
                  onClick={() => setActiveIdx((prev) => (prev === idx ? null : idx))}
                  className={`group flex h-full flex-1 flex-col items-center justify-end rounded-lg px-0.5 outline-none transition-colors ${
                    isSelected ? 'bg-[#059669]/6 dark:bg-emerald-400/10' : ''
                  }`}
                  aria-label={`${item.label}: ${visibleSeries
                    .map((s) => `${s.label} ${formatTickValue(Number(item.values[s.key] ?? 0), valueFormat)}`)
                    .join(', ')}`}
                >
                  <div className="flex h-full w-full max-w-[46px] items-end justify-center gap-1">
                    {visibleSeries.map((s, sIdx) => {
                      const val = Math.max(0, Number(item.values[s.key] ?? 0));
                      const pct = maxVal > 0 && val > 0 ? Math.max(4, Math.min(100, (val / maxVal) * 100)) : 0;
                      const showTopLabel =
                        !hideZeroLabels && val > 0 && visibleSeries.length === 1 && data.length <= 7;
                      return (
                        <div
                          key={s.key}
                          className="flex h-full flex-1 flex-col items-center justify-end"
                        >
                          {showTopLabel && (
                            <span className="mb-1 text-[11px] font-bold tabular-nums text-[#10231C]">
                              {formatTickValue(val, valueFormat)}
                            </span>
                          )}
                          {val > 0 ? (
                            <div
                              className="chart-bar-grow w-full rounded-t-[7px] transition-opacity duration-200 group-hover:opacity-95"
                              style={{
                                height: `${pct}%`,
                                background: s.gradientTo
                                  ? `linear-gradient(to top, ${s.color}, ${s.gradientTo})`
                                  : s.color,
                                animationDelay: `${Math.min(idx * 45 + sIdx * 35, 320)}ms`,
                              }}
                            />
                          ) : (
                            <div className="h-[2px] w-full rounded-full bg-transparent" />
                          )}
                        </div>
                      );
                    })}
                  </div>
                </button>
              );
            })}
          </div>

          {/* X-axis labels */}
          <div className="mt-1.5 flex h-5 items-center gap-1.5 sm:gap-2.5">
            {data.map((item, idx) => {
              const showOnMobile = data.length <= 6 || idx % 2 === 0 || idx === data.length - 1;
              return (
                <span
                  key={item.key}
                  className={`flex-1 truncate text-center text-[11px] font-semibold text-[#47635A] ${
                    showOnMobile ? 'block' : 'hidden sm:block'
                  }`}
                >
                  {item.shortLabel ?? item.label}
                </span>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}

export interface AreaPoint {
  key: string;
  label: string;
  shortLabel?: string;
  value: number;
}

/**
 * Smooth SVG area gradient line chart with dashed gridlines, Y-axis labels,
 * interactive dark tooltip, peak badge, and dashed ghost empty state.
 */
export function AreaSparklineChart({
  data,
  color = CHART_COLORS.income,
  gradientFrom = '#10B981',
  valueFormat = 'money',
  height = 176,
  emptyMessage = 'এখনো তথ্য নেই',
  emptyCtaLabel,
  emptyCtaTo,
  showPeakCallout = false,
  darkSurface = false,
  seriesLabel = 'মান',
}: {
  data: AreaPoint[];
  color?: string;
  gradientFrom?: string;
  valueFormat?: 'money' | 'count' | 'percent';
  height?: number;
  emptyMessage?: string;
  emptyCtaLabel?: string;
  emptyCtaTo?: string;
  showPeakCallout?: boolean;
  darkSurface?: boolean;
  seriesLabel?: string;
}) {
  const uid = useId().replace(/:/g, '');
  const [activeIdx, setActiveIdx] = useState<number | null>(null);

  const hasData = useMemo(() => data.some((d) => d.value !== 0), [data]);

  const { maxVal, minVal, peakIdx } = useMemo(() => {
    const vals = data.map((d) => d.value);
    const max = vals.length ? Math.max(...vals) : 0;
    const min = vals.length ? Math.min(0, ...vals) : 0;
    let pIdx = 0;
    for (let i = 1; i < vals.length; i++) {
      if (vals[i] > vals[pIdx]) pIdx = i;
    }
    const ceiling = valueFormat === 'percent' ? Math.max(100, max) : niceMax(Math.max(1, max - min));
    return {
      maxVal: min < 0 ? min + ceiling : ceiling,
      minVal: min,
      peakIdx: pIdx,
    };
  }, [data, valueFormat]);

  if (!hasData || data.length === 0) {
    return (
      <ChartEmptyGhost
        message={emptyMessage}
        ctaLabel={emptyCtaLabel}
        ctaTo={emptyCtaTo}
        variant="line"
        heightClass="h-40"
      />
    );
  }

  const vw = 400;
  const vh = 140;
  const padX = 12;
  const padTop = 18;
  const padBottom = 10;
  const usableW = vw - padX * 2;
  const usableH = vh - padTop - padBottom;
  const range = Math.max(1, maxVal - minVal);

  const coords = data.map((d, i) => {
    const x =
      data.length === 1
        ? vw / 2
        : padX + (i / (data.length - 1)) * usableW;
    const y = padTop + usableH - ((d.value - minVal) / range) * usableH;
    return { x, y, datum: d };
  });

  const buildSmoothPath = (pts: Array<{ x: number; y: number }>) => {
    if (pts.length === 0) return '';
    if (pts.length === 1) return `M ${pts[0].x} ${pts[0].y}`;
    let d = `M ${pts[0].x.toFixed(1)} ${pts[0].y.toFixed(1)}`;
    for (let i = 0; i < pts.length - 1; i++) {
      const p0 = pts[i];
      const p1 = pts[i + 1];
      const midX = (p0.x + p1.x) / 2;
      d += ` C ${midX.toFixed(1)} ${p0.y.toFixed(1)}, ${midX.toFixed(1)} ${p1.y.toFixed(1)}, ${p1.x.toFixed(1)} ${p1.y.toFixed(1)}`;
    }
    return d;
  };

  const linePath = buildSmoothPath(coords);
  const baseLineY = padTop + usableH;
  const areaPath = `${linePath} L ${coords[coords.length - 1].x.toFixed(1)} ${baseLineY} L ${coords[0].x.toFixed(1)} ${baseLineY} Z`;

  const ticks = [1, 0.5, 0];
  const activeCoord = activeIdx !== null ? coords[activeIdx] : null;
  const peakCoord = coords[peakIdx];

  return (
    <div className="space-y-1.5" onMouseLeave={() => setActiveIdx(null)}>
      <div className="relative flex gap-2">
        {/* Y-axis */}
        {!darkSurface && (
          <div
            className="flex w-11 shrink-0 flex-col justify-between py-2 text-right text-[11px] font-medium tabular-nums text-[#47635A]"
            style={{ height }}
            aria-hidden="true"
          >
            {ticks.map((t) => (
              <span key={t} className="leading-none">
                {formatTickValue(minVal + range * t, valueFormat)}
              </span>
            ))}
          </div>
        )}

        <div className="relative flex-1 min-w-0" style={{ height }}>
          <svg
            viewBox={`0 0 ${vw} ${vh}`}
            preserveAspectRatio="none"
            className="chart-fade-in h-full w-full overflow-visible"
            role="img"
            aria-label={seriesLabel}
          >
            <defs>
              <linearGradient id={`area-${uid}`} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={gradientFrom} stopOpacity={darkSurface ? 0.42 : 0.28} />
                <stop offset="100%" stopColor={gradientFrom} stopOpacity="0.01" />
              </linearGradient>
            </defs>

            {/* Gridlines */}
            {ticks.map((t) => {
              const y = padTop + usableH * (1 - t);
              return (
                <line
                  key={t}
                  x1={padX}
                  x2={vw - padX}
                  y1={y}
                  y2={y}
                  stroke={darkSurface ? 'rgba(255,255,255,0.16)' : CHART_COLORS.gridLight}
                  strokeDasharray={t === 0 ? undefined : '4 4'}
                  strokeWidth="1"
                />
              );
            })}

            {/* Area */}
            <path d={areaPath} fill={`url(#area-${uid})`} />

            {/* Stroke line */}
            <path
              d={linePath}
              fill="none"
              stroke={darkSurface ? '#6EE7B7' : color}
              strokeWidth="2.6"
              strokeLinecap="round"
              strokeLinejoin="round"
              vectorEffect="non-scaling-stroke"
            />

            {/* Peak callout dot */}
            {showPeakCallout && peakCoord && activeIdx === null && (
              <g>
                <circle
                  cx={peakCoord.x}
                  cy={peakCoord.y}
                  r="4.5"
                  fill={darkSurface ? '#6EE7B7' : color}
                  stroke="#FFFFFF"
                  strokeWidth="2"
                />
              </g>
            )}

            {/* Active dot */}
            {activeCoord && (
              <g>
                <line
                  x1={activeCoord.x}
                  x2={activeCoord.x}
                  y1={padTop}
                  y2={baseLineY}
                  stroke={darkSurface ? 'rgba(255,255,255,0.35)' : color}
                  strokeDasharray="3 3"
                  strokeWidth="1"
                />
                <circle
                  cx={activeCoord.x}
                  cy={activeCoord.y}
                  r="5.5"
                  fill={darkSurface ? '#6EE7B7' : color}
                  stroke="#FFFFFF"
                  strokeWidth="2.2"
                />
              </g>
            )}
          </svg>

          {/* Peak pill */}
          {showPeakCallout && peakCoord && activeIdx === null && (
            <div
              className={`pointer-events-none absolute -top-0.5 rounded-lg px-2 py-0.5 text-[11px] font-bold shadow-sm ${
                darkSurface
                  ? 'bg-emerald-950/90 text-emerald-100 ring-1 ring-white/20'
                  : 'bg-[#065F46] text-white'
              }`}
              style={{
                left: `${Math.min(82, Math.max(18, (peakCoord.x / vw) * 100))}%`,
                transform: 'translateX(-50%)',
              }}
            >
              সর্বোচ্চ: {formatTickValue(peakCoord.datum.value, valueFormat)}
            </div>
          )}

          {/* Dark tooltip */}
          {activeCoord && (
            <div
              className="pointer-events-none absolute -top-1 z-30 rounded-xl bg-[#0B1F18] px-3 py-1.5 text-xs text-white shadow-xl ring-1 ring-emerald-400/20"
              style={{
                left: `${Math.min(84, Math.max(16, (activeCoord.x / vw) * 100))}%`,
                transform: 'translate(-50%, -95%)',
              }}
              role="tooltip"
            >
              <p className="text-[11px] font-semibold text-emerald-200">{activeCoord.datum.label}</p>
              <p className="font-bold tabular-nums">
                {seriesLabel}: {formatTickValue(activeCoord.datum.value, valueFormat)}
              </p>
            </div>
          )}

          {/* Invisible hit targets for hover & tap */}
          <div className="absolute inset-0 flex">
            {data.map((item, idx) => (
              <button
                key={item.key}
                type="button"
                onMouseEnter={() => setActiveIdx(idx)}
                onFocus={() => setActiveIdx(idx)}
                onClick={() => setActiveIdx((prev) => (prev === idx ? null : idx))}
                className="flex-1 bg-transparent outline-none"
                aria-label={`${item.label}: ${formatTickValue(item.value, valueFormat)}`}
              />
            ))}
          </div>
        </div>
      </div>

      {/* X-axis labels */}
      <div className={`flex items-center ${darkSurface ? '' : 'pl-13'}`}>
        {data.map((item, idx) => {
          const showOnMobile = data.length <= 6 || idx % 2 === 0 || idx === data.length - 1;
          return (
            <span
              key={item.key}
              className={`flex-1 truncate text-center text-[11px] font-semibold ${
                darkSurface ? 'text-emerald-100/80' : 'text-[#47635A]'
              } ${showOnMobile ? 'block' : 'hidden sm:block'}`}
            >
              {item.shortLabel ?? item.label}
            </span>
          );
        })}
      </div>
    </div>
  );
}

/**
 * Tiny inline sparkline for KPI cards (supports distinct line, smooth, or bar geometries).
 */
export function MiniSparkline({
  values,
  color = CHART_COLORS.income,
  height = 36,
  className = '',
  variant = 'line',
  emptyLabel,
}: {
  values: number[];
  color?: string;
  height?: number;
  className?: string;
  variant?: 'line' | 'smooth' | 'bars';
  emptyLabel?: string;
}) {
  const uid = useId().replace(/:/g, '');
  const hasData = values.length >= 2 && values.some((v) => v !== 0);
  if (!hasData) {
    return (
      <div
        className={`flex items-center justify-between gap-2 ${className}`}
        style={{ height }}
        aria-hidden={!emptyLabel}
      >
        <div className="h-[1.5px] flex-1 border-t border-dashed border-[#065F46]/25" />
        {emptyLabel && (
          <span className="shrink-0 rounded-md bg-[#F4F7F6] px-1.5 py-0.5 text-[10px] font-semibold text-[#47635A]">
            {emptyLabel}
          </span>
        )}
      </div>
    );
  }

  const vw = 120;
  const vh = 36;
  const min = Math.min(...values);
  const max = Math.max(...values);
  const allEqual = max === min;
  const range = Math.max(1, max - min);

  if (variant === 'bars') {
    const absMax = Math.max(1, max);
    const barGap = 4;
    const barW = (vw - barGap * (values.length - 1)) / values.length;
    return (
      <svg
        viewBox={`0 0 ${vw} ${vh}`}
        className={`w-full overflow-visible ${className}`}
        style={{ height }}
        preserveAspectRatio="none"
        aria-hidden="true"
      >
        {values.map((v, i) => {
          const barH = v <= 0 ? 3 : Math.max(6, (v / absMax) * (vh - 6));
          const x = i * (barW + barGap);
          const y = vh - barH;
          const isLast = i === values.length - 1;
          return (
            <rect
              key={i}
              x={x.toFixed(1)}
              y={y.toFixed(1)}
              width={Math.max(4, barW).toFixed(1)}
              height={barH.toFixed(1)}
              rx="2.5"
              fill={color}
              fillOpacity={v <= 0 ? 0.16 : isLast ? 0.92 : 0.45 + (i / values.length) * 0.35}
            />
          );
        })}
      </svg>
    );
  }

  const pts = values.map((v, i) => ({
    x: (i / (values.length - 1)) * vw,
    y: allEqual ? vh / 2 : vh - 5 - ((v - min) / range) * (vh - 12),
    v,
  }));

  let line = '';
  if (variant === 'smooth') {
    line = pts.reduce((acc, p, i) => {
      if (i === 0) return `M ${p.x.toFixed(1)} ${p.y.toFixed(1)}`;
      const prev = pts[i - 1];
      const midX = ((prev.x + p.x) / 2).toFixed(1);
      return `${acc} C ${midX} ${prev.y.toFixed(1)}, ${midX} ${p.y.toFixed(1)}, ${p.x.toFixed(1)} ${p.y.toFixed(1)}`;
    }, '');
  } else {
    line = pts
      .map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
      .join(' ');
  }
  const area = `${line} L ${vw} ${vh} L 0 ${vh} Z`;

  return (
    <svg
      viewBox={`0 0 ${vw} ${vh}`}
      className={`w-full overflow-visible ${className}`}
      style={{ height }}
      preserveAspectRatio="none"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={`mini-${uid}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={color} stopOpacity="0.28" />
          <stop offset="100%" stopColor={color} stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d={area} fill={`url(#mini-${uid})`} />
      <path
        d={line}
        fill="none"
        stroke={color}
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        vectorEffect="non-scaling-stroke"
      />
      {pts.map((p, i) =>
        p.v > 0 || i === pts.length - 1 ? (
          <circle
            key={i}
            cx={p.x.toFixed(1)}
            cy={p.y.toFixed(1)}
            r={i === pts.length - 1 ? '2.6' : '1.8'}
            fill={color}
          />
        ) : null,
      )}
    </svg>
  );
}

export interface DonutSegment {
  key: string;
  label: string;
  value: number;
  color: string;
}

/**
 * Donut chart with crisp centre total/label, interactive hover/tap dark tooltip,
 * and semantic Bangla legend with % shares.
 */
export function DonutChart({
  segments,
  centerValue,
  centerLabel = 'মোট',
  valueFormat = 'money',
  size = 168,
  emptyMessage = 'এখনো তথ্য নেই',
}: {
  segments: DonutSegment[];
  centerValue?: string;
  centerLabel?: string;
  valueFormat?: 'money' | 'count';
  size?: number;
  emptyMessage?: string;
}) {
  const [activeKey, setActiveKey] = useState<string | null>(null);
  const nonZero = useMemo(() => segments.filter((s) => s.value > 0), [segments]);
  const total = useMemo(() => nonZero.reduce((sum, s) => sum + s.value, 0), [nonZero]);

  if (total <= 0) {
    return <ChartEmptyGhost message={emptyMessage} variant="donut" heightClass="h-44" />;
  }

  const stroke = 20;
  const radius = (size - stroke) / 2;
  const circumference = 2 * Math.PI * radius;

  let offsetAcc = 0;
  const arcs = nonZero.map((seg) => {
    const frac = seg.value / total;
    const dashLen = Math.max(2, frac * circumference);
    const arc = {
      ...seg,
      frac,
      pct: Math.round(frac * 100),
      dashArray: `${dashLen} ${circumference - dashLen}`,
      dashOffset: -offsetAcc,
    };
    offsetAcc += frac * circumference;
    return arc;
  });

  const activeSeg = arcs.find((a) => a.key === activeKey);
  const defaultCenterVal =
    centerValue ?? (valueFormat === 'money' ? formatCompactMoneyBn(total) : toBanglaDigits(total));

  return (
    <div className="flex flex-col items-center gap-5 sm:flex-row sm:items-center">
      <div className="relative shrink-0" style={{ width: size, height: size }}>
        <svg
          width={size}
          height={size}
          viewBox={`0 0 ${size} ${size}`}
          className="-rotate-90 chart-fade-in"
          role="img"
          aria-label={centerLabel}
        >
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            stroke="rgba(16,35,28,0.07)"
            strokeWidth={stroke}
          />
          {arcs.map((arc) => {
            const isDim = activeKey !== null && activeKey !== arc.key;
            return (
              <circle
                key={arc.key}
                cx={size / 2}
                cy={size / 2}
                r={radius}
                fill="none"
                stroke={arc.color}
                strokeWidth={activeKey === arc.key ? stroke + 4 : stroke}
                strokeDasharray={arc.dashArray}
                strokeDashoffset={arc.dashOffset}
                className="cursor-pointer transition-all duration-200"
                opacity={isDim ? 0.35 : 1}
                onMouseEnter={() => setActiveKey(arc.key)}
                onMouseLeave={() => setActiveKey(null)}
                onClick={() => setActiveKey((prev) => (prev === arc.key ? null : arc.key))}
              />
            );
          })}
        </svg>
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center px-4 text-center">
          <span className="text-[11px] font-semibold text-[#47635A] truncate max-w-full">
            {activeSeg ? activeSeg.label : centerLabel}
          </span>
          <span className="mt-0.5 text-base font-bold tabular-nums text-[#10231C]">
            {activeSeg
              ? valueFormat === 'money'
                ? formatCompactMoneyBn(activeSeg.value)
                : toBanglaDigits(activeSeg.value)
              : defaultCenterVal}
          </span>
          {activeSeg && (
            <span className="text-[11px] font-bold text-[#059669]">
              {formatPercentBn(activeSeg.pct)}
            </span>
          )}
        </div>
      </div>

      {/* Interactive Legend */}
      <div className="w-full flex-1 space-y-2 min-w-0">
        {arcs.map((arc) => {
          const isSelected = activeKey === arc.key;
          return (
            <button
              key={arc.key}
              type="button"
              onMouseEnter={() => setActiveKey(arc.key)}
              onMouseLeave={() => setActiveKey(null)}
              onClick={() => setActiveKey((prev) => (prev === arc.key ? null : arc.key))}
              className={`flex w-full items-center justify-between gap-3 rounded-xl px-2.5 py-1.5 text-left transition-colors ${
                isSelected ? 'bg-[#ECFDF5] dark:bg-emerald-950/60' : 'hover:bg-[#F4F7F6] dark:hover:bg-emerald-950/40'
              }`}
            >
              <span className="flex min-w-0 items-center gap-2 text-xs font-semibold text-[#10231C]">
                <span
                  className="h-2.5 w-2.5 shrink-0 rounded-full"
                  style={{ backgroundColor: arc.color }}
                />
                <span className="truncate">{arc.label}</span>
              </span>
              <span className="shrink-0 text-xs font-bold tabular-nums text-[#10231C]">
                {valueFormat === 'money' ? formatCompactMoneyBn(arc.value) : toBanglaDigits(arc.value)}{' '}
                <span className="font-semibold text-[#47635A]">({formatPercentBn(arc.pct)})</span>
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

/**
 * Compact circular progress ring for KPI cards (% dues, % attendance).
 */
export function ProgressRing({
  percent,
  size = 64,
  strokeWidth = 7,
  color = CHART_COLORS.income,
  trackColor = 'rgba(16,35,28,0.09)',
  label,
}: {
  percent: number | null;
  size?: number;
  strokeWidth?: number;
  color?: string;
  trackColor?: string;
  label?: string;
}) {
  const clamped = percent === null ? 0 : Math.min(100, Math.max(0, Math.round(percent)));
  const r = (size - strokeWidth) / 2;
  const c = 2 * Math.PI * r;
  const offset = c - (clamped / 100) * c;

  return (
    <div className="relative inline-flex shrink-0 items-center justify-center" style={{ width: size, height: size }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={trackColor} strokeWidth={strokeWidth} />
        {percent !== null && clamped > 0 && (
          <circle
            cx={size / 2}
            cy={size / 2}
            r={r}
            fill="none"
            stroke={color}
            strokeWidth={strokeWidth}
            strokeLinecap="round"
            strokeDasharray={c}
            strokeDashoffset={offset}
            className="transition-all duration-700 ease-out"
          />
        )}
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
        <span className="text-xs font-bold tabular-nums text-[#10231C]">
          {percent === null ? '—' : formatPercentBn(clamped)}
        </span>
        {label && <span className="text-[11px] leading-none text-[#47635A]">{label}</span>}
      </div>
    </div>
  );
}

export interface HorizontalBarDatum {
  key: string;
  label: string;
  sublabel?: string;
  value: number;
  color?: string;
}

/**
 * Clean horizontal bar list with optional threshold line (e.g., 75% attendance target).
 */
export function HorizontalBarChart({
  items,
  maxValue,
  valueFormat = 'count',
  defaultColor = CHART_COLORS.income,
  thresholdValue,
  thresholdLabel,
  emptyMessage = 'এখনো তথ্য নেই',
}: {
  items: HorizontalBarDatum[];
  maxValue?: number;
  valueFormat?: 'money' | 'count' | 'percent';
  defaultColor?: string;
  thresholdValue?: number;
  thresholdLabel?: string;
  emptyMessage?: string;
}) {
  if (items.length === 0) {
    return <ChartEmptyGhost message={emptyMessage} variant="bars" heightClass="h-36" />;
  }
  const computedMax =
    maxValue ?? Math.max(thresholdValue ?? 0, 1, ...items.map((i) => i.value));
  const thresholdPct =
    thresholdValue !== undefined && computedMax > 0
      ? Math.min(100, Math.max(0, (thresholdValue / computedMax) * 100))
      : null;

  return (
    <div className="relative space-y-3">
      {thresholdPct !== null && thresholdLabel && (
        <div className="flex justify-end text-[11px] font-semibold text-amber-800">
          <span>লক্ষ্যমাত্রা: {thresholdLabel}</span>
        </div>
      )}
      {items.map((item, idx) => {
        const pct = computedMax > 0 ? Math.min(100, Math.max(0, (item.value / computedMax) * 100)) : 0;
        return (
          <div key={item.key} className="space-y-1">
            <div className="flex items-baseline justify-between gap-2 text-xs">
              <div className="min-w-0 truncate">
                <span className="font-semibold text-[#10231C]">{item.label}</span>
                {item.sublabel && (
                  <span className="ml-1.5 text-[11px] text-[#47635A]">{item.sublabel}</span>
                )}
              </div>
              <span className="shrink-0 font-bold tabular-nums text-[#10231C]">
                {formatTickValue(item.value, valueFormat)}
              </span>
            </div>
            <div className="relative h-2.5 w-full overflow-hidden rounded-full bg-[#10231C]/7 dark:bg-emerald-200/12">
              {item.value > 0 && (
                <div
                  className="chart-bar-grow-x h-full rounded-full"
                  style={{
                    width: `${Math.max(3, pct)}%`,
                    backgroundColor: item.color ?? defaultColor,
                    animationDelay: `${Math.min(idx * 45, 300)}ms`,
                  }}
                />
              )}
              {thresholdPct !== null && (
                <div
                  className="pointer-events-none absolute inset-y-0 w-[2px] bg-amber-500"
                  style={{ left: `${thresholdPct}%` }}
                  aria-hidden="true"
                />
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}
