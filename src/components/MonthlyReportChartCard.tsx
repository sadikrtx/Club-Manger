import { useMemo, useState } from 'react';
import { normalizeMonthlyReportToUniversal } from '../lib/allReports';
import type { MonthlyReportData } from '../types/feed';
import { ReportChartCard, ReportFullViewerModal } from './ReportChartCard';

interface MonthlyReportChartCardProps {
  data: MonthlyReportData;
  clubName?: string;
  clubLogoUrl?: string;
  compact?: boolean;
  darkBubble?: boolean;
  hideActions?: boolean;
}

export function MonthlyReportChartCard({
  data,
  clubName = '',
  clubLogoUrl = '',
  compact = false,
  darkBubble = false,
  hideActions = false,
}: MonthlyReportChartCardProps) {
  const payload = useMemo(() => normalizeMonthlyReportToUniversal(data), [data]);
  const [viewerOpen, setViewerOpen] = useState(false);

  return (
    <>
      <ReportChartCard
        payload={payload}
        brand={{ clubNameBn: clubName, clubLogoUrl }}
        compact={compact}
        darkBubble={darkBubble}
        hideActions={hideActions}
        onOpenDetail={hideActions ? undefined : () => setViewerOpen(true)}
      />
      {!hideActions && (
        <ReportFullViewerModal
          open={viewerOpen}
          onClose={() => setViewerOpen(false)}
          payload={payload}
          brand={{ clubNameBn: clubName, clubLogoUrl }}
        />
      )}
    </>
  );
}
