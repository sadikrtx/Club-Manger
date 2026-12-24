import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, Printer } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useMembers } from '../context/MembersContext';
import { formatDateBnEn } from '../lib/finance';
import { getBloodGroupLabel } from '../lib/members';
import { ROLE_META } from '../lib/roles';
import {
  ClubRole,
  MemberStatus,
  OFFICIAL_CLUB_NAME_BN,
  OFFICIAL_CLUB_NAME_EN,
} from '../types/club';

export function MemberDirectoryPrintPage() {
  const { clubProfile } = useAuth();
  const { members } = useMembers();

  const activeMembers = useMemo(
    () =>
      members
        .filter((m) => m.status === MemberStatus.ACTIVE)
        .sort((a, b) =>
          (a.memberNumber || '').localeCompare(b.memberNumber || '', 'en', {
            numeric: true,
          }),
        ),
    [members],
  );

  return (
    <div className="space-y-4 pb-8">
      <div className="no-print flex flex-wrap items-center justify-between gap-2">
        <Link
          to="/members"
          className="tap-scale inline-flex min-h-[48px] items-center gap-2 rounded-2xl border border-[#10231C]/12 bg-white px-4 text-sm font-semibold text-[#10231C]"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>সদস্য তালিকা</span>
        </Link>
        <button
          type="button"
          onClick={() => window.print()}
          className="tap-scale inline-flex min-h-[48px] items-center gap-2 rounded-2xl bg-[#059669] px-5 text-sm font-bold text-white hover:bg-[#047857]"
        >
          <Printer className="h-4 w-4" />
          <span>প্রিন্ট / PDF সংরক্ষণ</span>
        </button>
      </div>

      <section className="glass-surface overflow-hidden rounded-[24px] p-6 print:rounded-none print:border-0">
        <div className="print-hero rounded-2xl bg-[#065F46] p-5 text-center text-white">
          <h1 className="text-2xl font-bold">
            {clubProfile?.nameBn || OFFICIAL_CLUB_NAME_BN}
          </h1>
          <p className="text-sm opacity-90">
            {clubProfile?.nameEn || OFFICIAL_CLUB_NAME_EN}
          </p>
          <p className="mt-2 text-xs font-semibold opacity-90">
            সক্রিয় সদস্য ডিরেক্টরি · মোট সদস্য: {activeMembers.length} জন · তারিখ:{' '}
            {formatDateBnEn(new Date().toISOString().slice(0, 10))}
          </p>
        </div>

        <div className="mt-5 overflow-x-auto">
          <table className="w-full min-w-[640px] border-collapse text-left text-sm">
            <thead>
              <tr className="border-b-2 border-[#065F46]/25 bg-emerald-50/70 text-[#065F46]">
                <th className="px-3 py-2.5 font-bold">নম্বর</th>
                <th className="px-3 py-2.5 font-bold">নাম</th>
                <th className="px-3 py-2.5 font-bold">পদবি</th>
                <th className="px-3 py-2.5 font-bold">মোবাইল</th>
                <th className="px-3 py-2.5 font-bold">রক্তের গ্রুপ</th>
                <th className="px-3 py-2.5 font-bold">ঠিকানা</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#10231C]/10">
              {activeMembers.map((m) => (
                <tr key={m.id}>
                  <td className="whitespace-nowrap px-3 py-2.5 font-semibold tabular-nums text-[#065F46]">
                    {m.memberNumber}
                  </td>
                  <td className="px-3 py-2.5 font-bold text-[#10231C]">{m.name}</td>
                  <td className="whitespace-nowrap px-3 py-2.5 text-[#47635A]">
                    {(ROLE_META[m.role] || ROLE_META[ClubRole.MEMBER]).label}
                  </td>
                  <td className="whitespace-nowrap px-3 py-2.5 tabular-nums text-[#10231C]">
                    {m.mobile}
                  </td>
                  <td className="whitespace-nowrap px-3 py-2.5 font-semibold text-rose-700">
                    {getBloodGroupLabel(m.bloodGroup)}
                  </td>
                  <td className="px-3 py-2.5 text-[#47635A]">{m.address || '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
