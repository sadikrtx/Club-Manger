import { useState } from 'react';
import {
  BarChart3,
  Download,
  FileText,
  Globe2,
  Image as ImageIcon,
  Lock,
  Maximize2,
  Printer,
} from 'lucide-react';
import { BottomSheet } from './BottomSheet';
import { deriveClubMonogram } from '../lib/clubBranding';
import { toBanglaDigits } from '../lib/format';
import {
  downloadReportPdf,
  downloadReportPng,
  type ReportBrandMeta,
} from '../lib/reportChartCanvas';
import { printUniversalReport } from './ReportPrintPortal';
import type { ClubPostVisibility, UniversalReportPayload } from '../types/feed';

interface ReportChartCardProps {
  payload: UniversalReportPayload;
  brand: ReportBrandMeta;
  visibility?: ClubPostVisibility;
  compact?: boolean;
  darkBubble?: boolean;
  hideActions?: boolean;
  onOpenDetail?: (payload: UniversalReportPayload) => void;
}

const TONE_BOX: Record<
  NonNullable<UniversalReportPayload['metrics'][number]['tone']>,
  string
> = {
  emerald:
    'border-emerald-200/80 bg-[#ECFDF5] text-[#065F46] dark:border-emerald-500/20 dark:bg-emerald-500/15 dark:text-emerald-200',
  rose:
    'border-rose-200/80 bg-rose-50 text-rose-700 dark:border-rose-500/20 dark:bg-rose-500/15 dark:text-rose-200',
  amber:
    'border-amber-200/80 bg-amber-50 text-amber-800 dark:border-amber-500/20 dark:bg-amber-500/15 dark:text-amber-200',
  blue:
    'border-sky-200/80 bg-sky-50 text-sky-800 dark:border-sky-500/20 dark:bg-sky-500/15 dark:text-sky-200',
  slate:
    'border-slate-200/90 bg-slate-50 text-slate-800 dark:border-white/15 dark:bg-white/8 dark:text-slate-100',
};

function ReportChartVisual({
  payload,
  compact = false,
  darkBubble = false,
}: {
  payload: UniversalReportPayload;
  compact?: boolean;
  darkBubble?: boolean;
}) {
  if (payload.isEmpty || payload.series.length === 0) {
    return (
      <div
        className={`rounded-xl border px-3 py-5 text-center ${
          darkBubble
            ? 'border-white/15 bg-white/10 text-emerald-50'
            : 'border-[#065F46]/10 bg-white text-[#47635A] dark:border-emerald-200/12 dark:bg-[#0D251C] dark:text-emerald-200/75'
        }`}
      >
        <p className="text-xs font-semibold">
          {payload.emptyMessage || 'এই সময়কালে কোনো তথ্য পাওয়া যায়নি।'}
        </p>
      </div>
    );
  }

  if (payload.chartKind === 'donut') {
    const total = payload.series.reduce((s, it) => s + Math.max(0, it.value), 0);
    const radius = compact ? 26 : 34;
    const strokeWidth = compact ? 8 : 10;
    const size = (radius + strokeWidth) * 2;
    const center = size / 2;
    const circ = 2 * Math.PI * radius;
    let accum = 0;
    const primaryPct =
      total > 0 ? Math.round((Math.max(0, payload.series[0]?.value || 0) / total) * 100) : 0;

    return (
      <div
        className={`rounded-xl ${compact ? 'p-2.5' : 'p-3.5'} ${
          darkBubble
            ? 'bg-white/10'
            : 'border border-[#065F46]/10 bg-white dark:border-emerald-200/12 dark:bg-[#0D251C]'
        }`}
      >
        <p className="mb-2.5 text-[11px] font-bold">{payload.chartTitle}</p>
        <div className="flex flex-wrap items-center gap-3.5">
          <div className="relative shrink-0" style={{ width: size, height: size }}>
            <svg width={size} height={size} className="-rotate-90">
              <circle
                cx={center}
                cy={center}
                r={radius}
                fill="none"
                stroke={darkBubble ? 'rgba(255,255,255,0.18)' : '#E2E8F0'}
                strokeWidth={strokeWidth}
              />
              {total > 0 &&
                payload.series.map((s, idx) => {
                  const val = Math.max(0, s.value);
                  if (val <= 0) return null;
                  const frac = val / total;
                  const segLen = frac * circ;
                  const offset = -accum * circ;
                  accum += frac;
                  return (
                    <circle
                      key={idx}
                      cx={center}
                      cy={center}
                      r={radius}
                      fill="none"
                      stroke={s.color}
                      strokeWidth={strokeWidth}
                      strokeDasharray={`${segLen} ${circ}`}
                      strokeDashoffset={offset}
                    />
                  );
                })}
            </svg>
            <span className="absolute inset-0 flex items-center justify-center text-xs font-extrabold tabular-nums">
              {toBanglaDigits(primaryPct)}%
            </span>
          </div>

          <div className="min-w-[140px] flex-1 space-y-1.5 text-[11px]">
            {payload.series.slice(0, 5).map((s, idx) => (
              <div key={idx} className="flex items-center justify-between gap-2">
                <span className="flex min-w-0 items-center gap-1.5">
                  <span
                    className="h-2.5 w-2.5 shrink-0 rounded-full"
                    style={{ backgroundColor: s.color }}
                  />
                  <span className="truncate font-semibold">{s.label}</span>
                </span>
                <span className="shrink-0 font-bold tabular-nums">{s.displayValue}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  if (payload.chartKind === 'line') {
    const pts = payload.series.slice(0, 10);
    const maxVal = Math.max(1, ...pts.map((p) => Math.max(p.value || 0, p.secondaryValue || 0)));
    const w = 320;
    const h = 110;
    const padX = 16;
    const padY = 14;
    const plotW = w - padX * 2;
    const plotH = h - padY * 2;
    const coords = pts.map((p, idx) => ({
      x: pts.length === 1 ? padX + plotW / 2 : padX + (plotW * idx) / (pts.length - 1),
      y: padY + plotH - (Math.max(0, p.value) / maxVal) * plotH,
      label: p.label,
    }));
    const lineD = coords.map((c, i) => `${i === 0 ? 'M' : 'L'} ${c.x} ${c.y}`).join(' ');
    const areaD =
      coords.length >= 2
        ? `${lineD} L ${coords[coords.length - 1].x} ${padY + plotH} L ${coords[0].x} ${padY + plotH} Z`
        : '';

    return (
      <div
        className={`rounded-xl ${compact ? 'p-2.5' : 'p-3.5'} ${
          darkBubble
            ? 'bg-white/10'
            : 'border border-[#065F46]/10 bg-white dark:border-emerald-200/12 dark:bg-[#0D251C]'
        }`}
      >
        <p className="mb-2 text-[11px] font-bold">{payload.chartTitle}</p>
        <svg viewBox={`0 0 ${w} ${h + 22}`} className="w-full overflow-visible">
          {areaD && <path d={areaD} fill="#059669" opacity={darkBubble ? 0.28 : 0.14} />}
          {lineD && (
            <path
              d={lineD}
              fill="none"
              stroke={darkBubble ? '#6EE7B7' : '#059669'}
              strokeWidth={3}
              strokeLinejoin="round"
            />
          )}
          {coords.map((c, i) => (
            <g key={i}>
              <circle
                cx={c.x}
                cy={c.y}
                r={3.8}
                fill="#FFFFFF"
                stroke={darkBubble ? '#6EE7B7' : '#059669'}
                strokeWidth={2.4}
              />
              <text
                x={c.x}
                y={h + 14}
                textAnchor="middle"
                fontSize="10"
                fill={darkBubble ? '#D1FAE5' : '#47635A'}
              >
                {c.label}
              </text>
            </g>
          ))}
        </svg>
      </div>
    );
  }

  // Bar Chart
  const items = payload.series.slice(0, 6);
  const maxVal = Math.max(1, ...items.map((it) => Math.max(0, it.value)));

  return (
    <div
      className={`space-y-2 rounded-xl ${compact ? 'p-2.5' : 'p-3.5'} ${
        darkBubble
          ? 'bg-white/10'
          : 'border border-[#065F46]/10 bg-white dark:border-emerald-200/12 dark:bg-[#0D251C]'
      }`}
    >
      <p className="text-[11px] font-bold">{payload.chartTitle}</p>
      <div className="space-y-2">
        {items.map((item, idx) => {
          const pct =
            item.value > 0 ? Math.max(6, Math.round((Math.max(0, item.value) / maxVal) * 100)) : 0;
          return (
            <div key={idx} className="space-y-1">
              <div className="flex items-center justify-between gap-2 text-[11px]">
                <span className="truncate font-semibold">{item.label}</span>
                <span className="shrink-0 font-bold tabular-nums">{item.displayValue}</span>
              </div>
              <div
                className={`h-2.5 w-full overflow-hidden rounded-full ${
                  darkBubble ? 'bg-white/15' : 'bg-[#EEF4F1] dark:bg-white/10'
                }`}
              >
                <div
                  className="h-full rounded-full transition-all duration-300"
                  style={{ width: `${pct}%`, backgroundColor: item.color || '#059669' }}
                />
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function ReportChartCard({
  payload,
  brand,
  visibility = 'club',
  compact = false,
  darkBubble = false,
  hideActions = false,
  onOpenDetail,
}: ReportChartCardProps) {
  const [dlBusy, setDlBusy] = useState<'pdf' | 'png' | null>(null);

  const handleDownloadPdf = async () => {
    if (dlBusy) return;
    setDlBusy('pdf');
    try {
      await downloadReportPdf(payload, brand);
    } finally {
      setDlBusy(null);
    }
  };

  const handleDownloadPng = async () => {
    if (dlBusy) return;
    setDlBusy('png');
    try {
      await downloadReportPng(payload, brand);
    } finally {
      setDlBusy(null);
    }
  };

  return (
    <div
      className={`overflow-hidden rounded-2xl border ${
        darkBubble
          ? 'border-white/20 bg-[#044B37] text-white'
          : 'border-[#065F46]/15 bg-gradient-to-br from-[#F7FCFA] via-white to-[#EEF7F3] text-[#10231C] dark:border-emerald-300/18 dark:from-[#0C261D] dark:via-[#0A1E17] dark:to-[#071611] dark:text-emerald-50'
      }`}
    >
      {/* Header with Club Logo + Name + Title + Period */}
      <div
        className={`flex flex-wrap items-center justify-between gap-2 ${
          compact ? 'px-3 py-2.5' : 'px-4 py-3'
        } ${
          darkBubble
            ? 'border-b border-white/15 bg-white/8'
            : 'border-b border-[#065F46]/10 bg-gradient-to-r from-[#065F46] to-[#059669] text-white'
        }`}
      >
        <div className="flex min-w-0 items-center gap-2.5">
          {brand.clubLogoUrl ? (
            <img
              src={brand.clubLogoUrl}
              alt={brand.clubNameBn}
              className="h-8 w-8 shrink-0 rounded-xl border border-white/30 bg-white object-cover"
            />
          ) : (
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-white/18 text-[11px] font-bold text-white">
              {deriveClubMonogram('', brand.clubNameBn, 'CL')}
            </span>
          )}
          <div className="min-w-0">
            <p className="truncate text-[10px] font-semibold text-emerald-100">
              {brand.clubNameBn} · {payload.periodLabel}
            </p>
            <p className="truncate text-xs font-extrabold leading-tight sm:text-sm">
              {payload.title}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          {visibility === 'public' ? (
            <span className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-white/18 px-2 py-0.5 text-[10px] font-bold text-white">
              <Globe2 className="h-2.5 w-2.5" />
              <span>গ্লোবাল</span>
            </span>
          ) : (
            <span className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-white/18 px-2 py-0.5 text-[10px] font-bold text-white">
              <Lock className="h-2.5 w-2.5" />
              <span>শুধু ক্লাব</span>
            </span>
          )}
        </div>
      </div>

      <div className={compact ? 'space-y-2.5 p-3' : 'space-y-3 p-4'}>
        {/* Metrics Grid */}
        {payload.metrics.length > 0 && (
          <div
            className={`grid gap-2 ${
              payload.metrics.length === 2
                ? 'grid-cols-2'
                : payload.metrics.length === 3
                  ? 'grid-cols-3'
                  : 'grid-cols-2 sm:grid-cols-4'
            }`}
          >
            {payload.metrics.slice(0, 4).map((m, i) => (
              <div
                key={i}
                className={`rounded-xl border px-2.5 py-2 ${
                  darkBubble
                    ? 'border-white/15 bg-white/10 text-white'
                    : TONE_BOX[m.tone || 'emerald']
                }`}
              >
                <p className="truncate text-[10px] font-semibold opacity-85">{m.label}</p>
                <p className="mt-0.5 truncate text-sm font-extrabold tabular-nums">{m.value}</p>
              </div>
            ))}
          </div>
        )}

        {/* Real Chart Visual */}
        <ReportChartVisual payload={payload} compact={compact} darkBubble={darkBubble} />

        {/* Download / Print / Detail Controls */}
        {!hideActions && (
          <div
            className={`flex flex-wrap items-center justify-between gap-2 pt-1 ${
              darkBubble ? 'text-emerald-100' : 'text-[#47635A] dark:text-emerald-200/80'
            }`}
          >
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                disabled={dlBusy !== null}
                onClick={() => void handleDownloadPdf()}
                className={`tap-scale inline-flex min-h-[34px] items-center gap-1 rounded-xl border px-2.5 text-[11px] font-bold transition ${
                  darkBubble
                    ? 'border-white/25 bg-white/12 text-white hover:bg-white/20'
                    : 'border-[#065F46]/18 bg-white text-[#065F46] hover:bg-emerald-50 dark:border-emerald-300/20 dark:bg-white/8 dark:text-emerald-200'
                }`}
              >
                <Download className="h-3.5 w-3.5" />
                <span>{dlBusy === 'pdf' ? 'PDF…' : 'PDF'}</span>
              </button>

              <button
                type="button"
                disabled={dlBusy !== null}
                onClick={() => void handleDownloadPng()}
                className={`tap-scale inline-flex min-h-[34px] items-center gap-1 rounded-xl border px-2.5 text-[11px] font-bold transition ${
                  darkBubble
                    ? 'border-white/25 bg-white/12 text-white hover:bg-white/20'
                    : 'border-[#065F46]/18 bg-white text-[#065F46] hover:bg-emerald-50 dark:border-emerald-300/20 dark:bg-white/8 dark:text-emerald-200'
                }`}
              >
                <ImageIcon className="h-3.5 w-3.5" />
                <span>{dlBusy === 'png' ? 'ছবি…' : 'PNG'}</span>
              </button>

              <button
                type="button"
                onClick={() => printUniversalReport(payload, brand)}
                className={`tap-scale inline-flex min-h-[34px] items-center gap-1 rounded-xl border px-2.5 text-[11px] font-bold transition ${
                  darkBubble
                    ? 'border-white/25 bg-white/12 text-white hover:bg-white/20'
                    : 'border-[#065F46]/18 bg-white text-[#065F46] hover:bg-emerald-50 dark:border-emerald-300/20 dark:bg-white/8 dark:text-emerald-200'
                }`}
              >
                <Printer className="h-3.5 w-3.5" />
                <span>প্রিন্ট</span>
              </button>
            </div>

            {onOpenDetail && (
              <button
                type="button"
                onClick={() => onOpenDetail(payload)}
                className={`tap-scale inline-flex min-h-[34px] items-center gap-1 rounded-xl px-2.5 text-[11px] font-bold ${
                  darkBubble
                    ? 'bg-white text-[#065F46]'
                    : 'bg-[#065F46]/10 text-[#065F46] hover:bg-[#065F46]/15 dark:bg-emerald-400/15 dark:text-emerald-200'
                }`}
              >
                <Maximize2 className="h-3 w-3" />
                <span>বিস্তারিত</span>
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

export function ReportFullViewerModal({
  open,
  onClose,
  payload,
  brand,
}: {
  open: boolean;
  onClose: () => void;
  payload: UniversalReportPayload | null;
  brand: ReportBrandMeta;
}) {
  const [dlBusy, setDlBusy] = useState<'pdf' | 'png' | null>(null);

  if (!payload) return null;

  return (
    <BottomSheet open={open} onClose={onClose} title={payload.title}>
      <div className="space-y-4">
        <ReportChartCard payload={payload} brand={brand} hideActions />

        {payload.tableHeaders && payload.tableRows && payload.tableRows.length > 0 && (
          <div className="overflow-hidden rounded-2xl border border-[#10231C]/10 bg-white">
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-xs">
                <thead>
                  <tr className="bg-[#065F46] text-white">
                    {payload.tableHeaders.map((h, i) => (
                      <th
                        key={i}
                        className={`px-3 py-2.5 font-bold ${i === 0 ? 'text-left' : 'text-right'}`}
                      >
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {payload.tableRows.map((row, ri) => (
                    <tr key={ri} className={ri % 2 === 0 ? 'bg-white' : 'bg-[#F8FBFA]'}>
                      {row.map((cell, ci) => (
                        <td
                          key={ci}
                          className={`border-t border-slate-100 px-3 py-2 tabular-nums ${
                            ci === 0 ? 'text-left font-medium text-[#10231C]' : 'text-right font-bold text-[#065F46]'
                          }`}
                        >
                          {cell}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        <div className="grid grid-cols-3 gap-2">
          <button
            type="button"
            disabled={dlBusy !== null}
            onClick={() => {
              setDlBusy('pdf');
              void downloadReportPdf(payload, brand).finally(() => setDlBusy(null));
            }}
            className="tap-scale inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl bg-[#065F46] px-3 text-xs font-bold text-white disabled:opacity-60"
          >
            <FileText className="h-4 w-4" />
            <span>{dlBusy === 'pdf' ? 'তৈরি…' : 'PDF ডাউনলোড'}</span>
          </button>

          <button
            type="button"
            disabled={dlBusy !== null}
            onClick={() => {
              setDlBusy('png');
              void downloadReportPng(payload, brand).finally(() => setDlBusy(null));
            }}
            className="tap-scale inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-[#065F46]/25 bg-emerald-50 px-3 text-xs font-bold text-[#065F46] disabled:opacity-60"
          >
            <BarChart3 className="h-4 w-4" />
            <span>{dlBusy === 'png' ? 'তৈরি…' : 'ছবি PNG'}</span>
          </button>

          <button
            type="button"
            onClick={() => printUniversalReport(payload, brand)}
            className="tap-scale inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-[#10231C]/15 bg-white px-3 text-xs font-bold text-[#10231C]"
          >
            <Printer className="h-4 w-4" />
            <span>প্রিন্ট</span>
          </button>
        </div>
      </div>
    </BottomSheet>
  );
}
