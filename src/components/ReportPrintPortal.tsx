import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { deriveClubMonogram } from '../lib/clubBranding';
import type { ReportBrandMeta } from '../lib/reportChartCanvas';
import { toBanglaDigits } from '../lib/format';
import type { UniversalReportPayload } from '../types/feed';

interface PrintJob {
  payload: UniversalReportPayload;
  brand: ReportBrandMeta;
}

const PRINT_EVENT = 'clubmanager:print-universal-report';

export function printUniversalReport(payload: UniversalReportPayload, brand: ReportBrandMeta): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent<PrintJob>(PRINT_EVENT, { detail: { payload, brand } }));
}

export function GlobalReportPrintPortal() {
  const [job, setJob] = useState<PrintJob | null>(null);

  useEffect(() => {
    const onPrintEvent = (e: Event) => {
      const detail = (e as CustomEvent<PrintJob>).detail;
      if (!detail) return;
      setJob(detail);
      document.body.classList.add('report-print-mode');
      window.setTimeout(() => {
        window.print();
      }, 120);
    };

    const cleanup = () => {
      document.body.classList.remove('report-print-mode');
      setJob(null);
    };

    window.addEventListener(PRINT_EVENT, onPrintEvent);
    window.addEventListener('afterprint', cleanup);
    return () => {
      window.removeEventListener(PRINT_EVENT, onPrintEvent);
      window.removeEventListener('afterprint', cleanup);
      document.body.classList.remove('report-print-mode');
    };
  }, []);

  if (!job || typeof document === 'undefined') return null;

  const { payload, brand } = job;
  const maxBar = Math.max(1, ...payload.series.map((s) => Math.max(0, s.value)));
  const donutTotal = payload.series.reduce((s, x) => s + Math.max(0, x.value), 0);

  return createPortal(
    <div id="report-print-portal" className="hidden print:block bg-white text-[#10231C] p-6">
      <div className="border-t-4 border-[#065F46] pt-4">
        <div className="flex items-center justify-between gap-4 border-b-2 border-[#065F46] pb-4">
          <div className="flex items-center gap-3">
            {brand.clubLogoUrl ? (
              <img
                src={brand.clubLogoUrl}
                alt={brand.clubNameBn}
                className="h-14 w-14 rounded-xl border border-slate-200 object-cover"
              />
            ) : (
              <div className="flex h-14 w-14 items-center justify-center rounded-xl bg-[#065F46] text-base font-bold text-white">
                {deriveClubMonogram('', brand.clubNameBn, 'CL')}
              </div>
            )}
            <div>
              <h1 className="text-xl font-extrabold text-[#065F46]">{brand.clubNameBn}</h1>
              {brand.clubNameEn && <p className="text-xs text-[#47635A]">{brand.clubNameEn}</p>}
            </div>
          </div>
          <div className="text-right">
            <p className="text-lg font-extrabold text-[#10231C]">{payload.title}</p>
            <p className="text-xs font-bold text-[#059669]">{payload.periodLabel}</p>
            <p className="text-[11px] text-[#47635A]">প্রস্তুত তারিখ: {payload.generatedDate}</p>
          </div>
        </div>

        {payload.metrics.length > 0 && (
          <div className="mt-4 grid grid-cols-4 gap-3">
            {payload.metrics.slice(0, 4).map((m, i) => (
              <div key={i} className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                <p className="text-[11px] font-semibold text-[#47635A]">{m.label}</p>
                <p className="mt-0.5 text-base font-extrabold text-[#10231C] tabular-nums">{m.value}</p>
              </div>
            ))}
          </div>
        )}

        <div className="mt-4 rounded-xl border border-slate-200 p-4">
          <p className="mb-3 text-sm font-bold text-[#10231C]">{payload.chartTitle}</p>
          {payload.isEmpty || payload.series.length === 0 ? (
            <p className="py-6 text-center text-xs text-[#47635A]">
              {payload.emptyMessage || 'এই সময়কালে কোনো তথ্য পাওয়া যায়নি।'}
            </p>
          ) : payload.chartKind === 'donut' ? (
            <div className="space-y-2">
              {payload.series.map((s, i) => {
                const pct = donutTotal > 0 ? Math.round((Math.max(0, s.value) / donutTotal) * 100) : 0;
                return (
                  <div key={i} className="flex items-center justify-between text-xs">
                    <div className="flex items-center gap-2">
                      <span
                        className="inline-block h-3 w-3 rounded-sm"
                        style={{ backgroundColor: s.color }}
                      />
                      <span className="font-semibold">{s.label}</span>
                    </div>
                    <span className="font-bold tabular-nums">
                      {s.displayValue} ({toBanglaDigits(pct)}%)
                    </span>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="space-y-2">
              {payload.series.slice(0, 8).map((s, i) => {
                const w = Math.max(s.value > 0 ? 4 : 0, Math.round((Math.max(0, s.value) / maxBar) * 100));
                return (
                  <div key={i} className="space-y-1">
                    <div className="flex justify-between text-xs">
                      <span className="font-semibold">{s.label}</span>
                      <span className="font-bold tabular-nums">{s.displayValue}</span>
                    </div>
                    <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
                      <div
                        className="h-full rounded-full"
                        style={{ width: `${w}%`, backgroundColor: s.color }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {payload.tableHeaders && payload.tableRows && payload.tableRows.length > 0 && (
          <div className="mt-4 overflow-hidden rounded-xl border border-slate-200">
            <table className="w-full border-collapse text-xs">
              <thead>
                <tr className="bg-[#065F46] text-white">
                  {payload.tableHeaders.map((h, i) => (
                    <th
                      key={i}
                      className={`px-3 py-2 font-bold ${i === 0 ? 'text-left' : 'text-right'}`}
                    >
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {payload.tableRows.map((row, ri) => (
                  <tr key={ri} className={ri % 2 === 0 ? 'bg-white' : 'bg-slate-50'}>
                    {row.map((cell, ci) => (
                      <td
                        key={ci}
                        className={`border-t border-slate-200 px-3 py-2 tabular-nums ${
                          ci === 0 ? 'text-left font-medium' : 'text-right font-semibold'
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
        )}

        <div className="mt-10 grid grid-cols-2 gap-12 pt-4 text-center text-xs text-[#47635A]">
          <div className="border-t border-slate-400 pt-1.5 font-semibold">দায়িত্বপ্রাপ্ত কর্মকর্তা</div>
          <div className="border-t border-slate-400 pt-1.5 font-semibold">সভাপতি / সাধারণ সম্পাদক</div>
        </div>
      </div>
    </div>,
    document.body,
  );
}
