import { useMemo, useState, type ChangeEvent } from 'react';
import { AlertTriangle, CheckCircle2, Download, Upload } from 'lucide-react';
import { BottomSheet } from './BottomSheet';
import { useAuth } from '../context/AuthContext';
import { useMembers } from '../context/MembersContext';
import { logClubAudit } from '../lib/audit';
import { downloadCsv, parseCsvText } from '../lib/export';
import { getTodayIso, normalizeMobile } from '../lib/members';
import { ClubRole, MEMBER_BLOOD_GROUPS, type MemberBloodGroup } from '../types/club';

interface ImportRow {
  rowNum: number;
  name: string;
  mobile: string;
  mobileNormalized: string;
  email: string;
  bloodGroup: MemberBloodGroup;
  address: string;
  error?: string;
}

interface MemberImportSheetProps {
  open: boolean;
  onClose: () => void;
  onToast: (type: 'success' | 'error', text: string) => void;
}

const VALID_BLOOD_SET = new Set<string>(MEMBER_BLOOD_GROUPS.map((b) => b.value));

function parseBloodGroup(raw: string): MemberBloodGroup {
  const clean = raw.trim().toUpperCase();
  if (VALID_BLOOD_SET.has(clean)) return clean as MemberBloodGroup;
  return 'unknown';
}

export function MemberImportSheet({ open, onClose, onToast }: MemberImportSheetProps) {
  const { firebaseUser, profile } = useAuth();
  const { members, createMember } = useMembers();
  const [rows, setRows] = useState<ImportRow[]>([]);
  const [fileName, setFileName] = useState('');
  const [importing, setImporting] = useState(false);

  const existingMobiles = useMemo(
    () => new Set(members.map((m) => normalizeMobile(m.mobile)).filter(Boolean)),
    [members],
  );

  const handleDownloadSample = () => {
    downloadCsv(
      'club-members-sample.csv',
      ['name', 'mobile', 'email', 'bloodGroup', 'address'],
      [
        ['রাশেদ আহমেদ', '01712345678', 'rashed@example.com', 'B+', 'বানবাড়িয়া'],
        ['সুমাইয়া আক্তার', '01812345678', '', 'O+', 'বানবাড়িয়া বাজার'],
      ],
    );
  };

  const handleFileChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setFileName(file.name);
    const text = await file.text();
    const rawRows = parseCsvText(text);
    if (rawRows.length < 2) {
      setRows([]);
      onToast('error', 'ফাইলে কোনো সদস্য তথ্য পাওয়া যায়নি।');
      return;
    }

    const header = rawRows[0].map((h) => h.trim().toLowerCase());
    const idxOf = (aliases: string[], fallback: number) => {
      const idx = header.findIndex((h) => aliases.includes(h));
      return idx >= 0 ? idx : fallback;
    };

    const nameIdx = idxOf(['name', 'নাম', 'full name', 'fullname'], 0);
    const mobileIdx = idxOf(['mobile', 'phone', 'মোবাইল', 'নম্বর'], 1);
    const emailIdx = idxOf(['email', 'ইমেইল'], 2);
    const bgIdx = idxOf(['bloodgroup', 'blood_group', 'blood', 'রক্তের গ্রুপ'], 3);
    const addrIdx = idxOf(['address', 'ঠিকানা'], 4);

    const seenInFile = new Set<string>();
    const parsed: ImportRow[] = rawRows.slice(1).map((cols, i) => {
      const name = (cols[nameIdx] || '').trim();
      const mobile = (cols[mobileIdx] || '').trim();
      const mobileNormalized = normalizeMobile(mobile);
      const email = (cols[emailIdx] || '').trim().toLowerCase();
      const bloodGroup = parseBloodGroup(cols[bgIdx] || '');
      const address = (cols[addrIdx] || '').trim();

      let error: string | undefined;
      if (!name) {
        error = 'নাম খালি';
      } else if (!mobileNormalized || mobileNormalized.length < 10) {
        error = 'অবৈধ মোবাইল নম্বর';
      } else if (existingMobiles.has(mobileNormalized)) {
        error = 'ইতোমধ্যে নিবন্ধিত মোবাইল';
      } else if (seenInFile.has(mobileNormalized)) {
        error = 'ফাইলে ডুপ্লিকেট মোবাইল';
      } else {
        seenInFile.add(mobileNormalized);
      }

      return {
        rowNum: i + 2,
        name,
        mobile,
        mobileNormalized,
        email,
        bloodGroup,
        address,
        error,
      };
    });

    setRows(parsed);
    e.target.value = '';
  };

  const validRows = rows.filter((r) => !r.error);
  const invalidRows = rows.filter((r) => Boolean(r.error));

  const handleImport = async () => {
    if (validRows.length === 0 || importing) return;
    setImporting(true);
    let createdCount = 0;
    let failedCount = 0;

    for (const r of validRows) {
      try {
        await createMember({
          name: r.name,
          mobile: r.mobile,
          email: r.email,
          bloodGroup: r.bloodGroup,
          address: r.address,
          dateOfBirth: '',
          joinedDate: getTodayIso(),
          role: ClubRole.MEMBER,
          note: 'CSV ইম্পোর্ট',
          photoDataUrl: null,
          photoChanged: false,
          photoRemoved: false,
        });
        createdCount += 1;
      } catch {
        failedCount += 1;
      }
    }

    if (firebaseUser && profile && createdCount > 0) {
      void logClubAudit({
        action: 'members_bulk_import',
        category: 'member',
        summary: `CSV থেকে ${createdCount} জন সদস্য যুক্ত হয়েছে (${failedCount} ব্যর্থ)`,
        actorUid: firebaseUser.uid,
        actorName: profile.name || 'কমিটি',
        actorRole: profile.role || '',
      });
    }

    setImporting(false);
    setRows([]);
    setFileName('');
    onToast(
      createdCount > 0 ? 'success' : 'error',
      createdCount > 0
        ? `${createdCount} জন সদস্য সফলভাবে যুক্ত হয়েছে${failedCount > 0 ? `, ${failedCount} জন ব্যর্থ` : ''}।`
        : 'কোনো সদস্য যুক্ত করা যায়নি।',
    );
    onClose();
  };

  return (
    <BottomSheet
      open={open}
      size="lg"
      onClose={() => !importing && onClose()}
      title="CSV / Excel সদস্য ইম্পোর্ট"
      subtitle="ডুপ্লিকেট মোবাইল নম্বর স্বয়ংক্রিয়ভাবে যাচাই ও বাদ দেওয়া হবে"
      footer={
        <div className="flex gap-3">
          <button
            type="button"
            disabled={importing}
            onClick={onClose}
            className="min-h-[48px] flex-1 rounded-2xl border border-[#10231C]/15 bg-white text-sm font-semibold text-[#47635A]"
          >
            বন্ধ
          </button>
          <button
            type="button"
            disabled={importing || validRows.length === 0}
            onClick={() => void handleImport()}
            className="min-h-[48px] flex-1 rounded-2xl bg-[#059669] text-sm font-bold text-white disabled:opacity-50"
          >
            {importing
              ? 'ইম্পোর্ট হচ্ছে…'
              : `${validRows.length} জন যুক্ত করুন`}
          </button>
        </div>
      }
    >
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-emerald-200 bg-emerald-50/70 p-4">
          <div className="text-xs text-[#065F46]">
            <p className="font-bold">কলাম ফরম্যাট:</p>
            <p className="mt-0.5">name, mobile, email, bloodGroup, address</p>
          </div>
          <button
            type="button"
            onClick={handleDownloadSample}
            className="tap-scale inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-[#065F46]/20 bg-white px-3.5 text-xs font-bold text-[#065F46]"
          >
            <Download className="h-4 w-4" />
            <span>নমুনা CSV</span>
          </button>
        </div>

        <label className="flex min-h-[84px] cursor-pointer flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-[#059669]/35 bg-white/80 p-4 text-center hover:bg-emerald-50/40">
          <Upload className="h-6 w-6 text-[#059669]" />
          <span className="text-sm font-bold text-[#10231C]">
            {fileName ? `নির্বাচিত ফাইল: ${fileName}` : 'CSV ফাইল নির্বাচন করুন (Excel থেকে CSV সেভ করা)'}
          </span>
          <input
            type="file"
            accept=".csv,.tsv,text/csv,text/tab-separated-values"
            onChange={(e) => void handleFileChange(e)}
            className="sr-only"
          />
        </label>

        {rows.length > 0 && (
          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-2.5 text-center text-xs font-bold">
              <div className="rounded-xl bg-emerald-50 p-2.5 text-emerald-800">
                সঠিক সারি: {validRows.length}
              </div>
              <div className="rounded-xl bg-amber-50 p-2.5 text-amber-800">
                ত্রুটিপূর্ণ / ডুপ্লিকেট: {invalidRows.length}
              </div>
            </div>

            <div className="max-h-72 overflow-auto rounded-2xl border border-[#10231C]/10 bg-white">
              <table className="w-full min-w-[480px] text-left text-xs">
                <thead className="sticky top-0 bg-emerald-50 text-[#065F46]">
                  <tr>
                    <th className="px-3 py-2">#</th>
                    <th className="px-3 py-2">নাম</th>
                    <th className="px-3 py-2">মোবাইল</th>
                    <th className="px-3 py-2">রক্ত</th>
                    <th className="px-3 py-2">অবস্থা</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#10231C]/8">
                  {rows.map((r) => (
                    <tr key={r.rowNum} className={r.error ? 'bg-amber-50/50' : ''}>
                      <td className="px-3 py-2 tabular-nums text-[#47635A]">{r.rowNum}</td>
                      <td className="px-3 py-2 font-semibold text-[#10231C]">{r.name || '—'}</td>
                      <td className="px-3 py-2 tabular-nums">{r.mobile || '—'}</td>
                      <td className="px-3 py-2">{r.bloodGroup}</td>
                      <td className="px-3 py-2">
                        {r.error ? (
                          <span className="inline-flex items-center gap-1 font-bold text-amber-800">
                            <AlertTriangle className="h-3.5 w-3.5" />
                            {r.error}
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 font-bold text-emerald-700">
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            প্রস্তুত
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    </BottomSheet>
  );
}
