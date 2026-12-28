import { useState } from 'react';
import { DatabaseBackup, Download, FileSpreadsheet, ShieldAlert } from 'lucide-react';
import { collection, getDocs } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { useAuth } from '../context/AuthContext';
import { useDemoMode } from '../context/DemoModeContext';
import { useRoleView } from '../context/RoleViewContext';
import { useEvents } from '../context/EventsContext';
import { useFinance } from '../context/FinanceContext';
import { useInventory } from '../context/InventoryContext';
import { useMembers } from '../context/MembersContext';
import { useNoticeMeeting } from '../context/NoticeMeetingContext';
import { useDemoRichData } from '../demo/demoRichDataContext';
import { logClubAudit } from '../lib/audit';
import { downloadCsv, downloadJson } from '../lib/export';
import { isPresidentOnly } from '../lib/rolePermissions';
import { LAST_BACKUP_STORAGE_KEY } from './SettingsPage';

interface BackupExportPageProps {
  onToast: (type: 'success' | 'error', text: string) => void;
}

export function BackupExportPage({ onToast }: BackupExportPageProps) {
  const { profile, firebaseUser, clubProfile } = useAuth();
  const { isDemo } = useDemoMode();
  const demoRichData = useDemoRichData();
  const { effectiveRole } = useRoleView();
  const { members } = useMembers();
  const { entries, funds } = useFinance();
  const { notices, meetings, decisions } = useNoticeMeeting();
  const { events } = useEvents();
  const { items: inventoryItems, issues: inventoryIssues } = useInventory();
  const [busy, setBusy] = useState(false);

  const isPresident = isPresidentOnly(effectiveRole);

  if (!isPresident) {
    return (
      <div className="rounded-[24px] border border-rose-200 bg-rose-50 p-6 text-center">
        <ShieldAlert className="mx-auto h-10 w-10 text-rose-600" />
        <h2 className="mt-3 text-lg font-bold text-rose-900">শুধু সভাপতির জন্য</h2>
        <p className="mt-1 text-sm text-rose-800/80">
          সম্পূর্ণ ক্লাব ডেটা ব্যাকআপ ডাউনলোড শুধু সভাপতি করতে পারবেন।
        </p>
      </div>
    );
  }

  const stamp = new Date().toISOString().slice(0, 10);

  const handleFullJsonBackup = async () => {
    if (!firebaseUser || !profile) return;
    setBusy(true);
    try {
      const [docsSnap, historySnap] =
        isDemo && demoRichData
          ? [null, null]
          : await Promise.all([
              getDocs(collection(db, 'clubDocuments')).catch(() => null),
              getDocs(collection(db, 'committeeHistory')).catch(() => null),
            ]);

      const demoDocs = isDemo && demoRichData ? demoRichData.vaultDocs : null;
      const demoHist = isDemo && demoRichData ? demoRichData.committeeHistory : null;

      const payload = {
        exportedAt: new Date().toISOString(),
        clubProfile: clubProfile || null,
        counts: {
          members: members.length,
          funds: funds.length,
          moneyEntries: entries.length,
          notices: notices.length,
          meetings: meetings.length,
          decisions: decisions.length,
          events: events.length,
          inventoryItems: inventoryItems.length,
          inventoryIssues: inventoryIssues.length,
          documents: demoDocs ? demoDocs.length : docsSnap?.size ?? 0,
          committeeHistory: demoHist ? demoHist.length : historySnap?.size ?? 0,
        },
        members,
        funds,
        moneyEntries: entries,
        notices,
        meetings,
        decisions,
        events,
        inventoryItems,
        inventoryIssues,
        documents: demoDocs
          ? demoDocs.map((d) => ({ ...d, fileDataUrl: undefined }))
          : docsSnap
            ? docsSnap.docs.map((d) => ({ id: d.id, ...d.data(), dataUrl: undefined }))
            : [],
        committeeHistory: demoHist
          ? demoHist
          : historySnap
            ? historySnap.docs.map((d) => ({ id: d.id, ...d.data() }))
            : [],
      };

      downloadJson(`club-full-backup-${stamp}.json`, payload);
      try {
        window.localStorage.setItem(LAST_BACKUP_STORAGE_KEY, new Date().toISOString());
      } catch {
        // ignore storage errors
      }
      if (!isDemo) {
        void logClubAudit({
          action: 'full_backup_exported',
          category: 'backup',
          summary: `সম্পূর্ণ ক্লাব ব্যাকআপ (JSON) ডাউনলোড — ${members.length} সদস্য, ${entries.length} লেনদেন`,
          actorUid: firebaseUser.uid,
          actorName: profile.name || 'সভাপতি',
          actorRole: profile.role || '',
        });
      }
      onToast('success', 'সম্পূর্ণ JSON ব্যাকআপ ডাউনলোড শুরু হয়েছে।');
    } catch {
      onToast('error', 'ব্যাকআপ তৈরি করা যায়নি।');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4 pb-8">
      <section className="glass-surface rounded-[24px] p-5 space-y-3">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-emerald-100 text-[#065F46]">
            <DatabaseBackup className="h-6 w-6" />
          </div>
          <div>
            <h1 className="text-xl font-bold text-[#10231C]">সম্পূর্ণ ব্যাকআপ ও এক্সপোর্ট</h1>
            <p className="text-xs text-[#47635A]">
              সভাপতির জন্য নিরাপদ JSON ব্যাকআপ এবং Excel-উপযোগী CSV এক্সপোর্ট।
            </p>
          </div>
        </div>
      </section>

      <section className="list-card rounded-[24px] p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-base font-bold text-[#10231C]">সম্পূর্ণ ক্লাব ব্যাকআপ (JSON)</h2>
          <p className="mt-1 text-xs text-[#47635A]">
            সদস্য ({members.length}), লেনদেন ({entries.length}), তহবিল ({funds.length}), নোটিশ ({notices.length}), সভা ({meetings.length}), অনুষ্ঠান ({events.length}), সম্পদ ({inventoryItems.length})।
          </p>
        </div>
        <button
          type="button"
          disabled={busy}
          onClick={() => void handleFullJsonBackup()}
          className="tap-scale inline-flex min-h-[50px] items-center gap-2 rounded-2xl bg-[#059669] px-5 text-sm font-bold text-white hover:bg-[#047857] disabled:opacity-60"
        >
          <Download className="h-4 w-4" />
          <span>{busy ? 'প্রস্তুত হচ্ছে…' : 'JSON ব্যাকআপ ডাউনলোড'}</span>
        </button>
      </section>

      <section className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {[
          {
            title: 'সদস্য তালিকা CSV',
            count: `${members.length} জন`,
            onClick: () =>
              downloadCsv(
                `members-${stamp}.csv`,
                ['memberNumber', 'name', 'role', 'mobile', 'email', 'bloodGroup', 'address', 'status'],
                members.map((m) => [m.memberNumber, m.name, m.role, m.mobile, m.email || '', m.bloodGroup, m.address || '', m.status]),
              ),
          },
          {
            title: 'সব লেনদেন CSV',
            count: `${entries.length} টি`,
            onClick: () =>
              downloadCsv(
                `money-entries-${stamp}.csv`,
                ['date', 'type', 'status', 'amount', 'fundId', 'category', 'personName', 'paymentMethod', 'note'],
                entries.map((e) => [e.date, e.type, e.status, e.amount, e.fundId, e.category, e.personName || '', e.paymentMethod, e.note || '']),
              ),
          },
          {
            title: 'তহবিল স্থিতি CSV',
            count: `${funds.length} টি`,
            onClick: () =>
              downloadCsv(
                `funds-${stamp}.csv`,
                ['id', 'name', 'color', 'isDefault', 'sortOrder'],
                funds.map((f) => [f.id, f.name, f.color, f.isDefault, f.sortOrder]),
              ),
          },
          {
            title: 'নোটিশ ও সভা CSV',
            count: `${notices.length + meetings.length} টি`,
            onClick: () =>
              downloadCsv(
                `notices-${stamp}.csv`,
                ['category', 'title', 'status', 'audience', 'body'],
                notices.map((n) => [n.category, n.title, n.status, n.audience, n.body]),
              ),
          },
          {
            title: 'সম্পদ ও জিনিসপত্র CSV',
            count: `${inventoryItems.length} টি`,
            onClick: () =>
              downloadCsv(
                `assets-${stamp}.csv`,
                ['name', 'category', 'totalQty', 'goodQty', 'repairQty', 'damagedQty', 'location'],
                inventoryItems.map((it) => [it.name, it.category, it.totalQty, it.goodQty, it.repairQty, it.damagedQty, it.location || '']),
              ),
          },
        ].map((card) => (
          <button
            key={card.title}
            type="button"
            onClick={() => {
              card.onClick();
              try {
                window.localStorage.setItem(LAST_BACKUP_STORAGE_KEY, new Date().toISOString());
              } catch {
                // ignore storage errors
              }
              onToast('success', `${card.title} ডাউনলোড হয়েছে।`);
            }}
            className="list-card card-hover flex items-center justify-between rounded-[22px] p-4 text-left"
          >
            <div>
              <p className="text-sm font-bold text-[#10231C]">{card.title}</p>
              <p className="text-xs tabular-nums text-[#47635A]">{card.count}</p>
            </div>
            <FileSpreadsheet className="h-5 w-5 text-[#059669]" />
          </button>
        ))}
      </section>
    </div>
  );
}
