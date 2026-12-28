import { useMemo } from 'react';
import { ShieldCheck } from 'lucide-react';
import { AccessControlPanel, type AccessControlMemberOption } from '../components/AccessControlPanel';
import { useAuth } from '../context/AuthContext';
import { useMembers } from '../context/MembersContext';
import { useRoleView } from '../context/RoleViewContext';
import { OWNER_CLUB_ID } from '../types/platform';
import { ClubRole } from '../types/club';

export function PermissionsMatrixPage() {
  const { firebaseUser, allUsers } = useAuth();
  const { effectiveRole } = useRoleView();
  const { members } = useMembers();
  const isPresident = effectiveRole === ClubRole.PRESIDENT;

  const memberOptions = useMemo<AccessControlMemberOption[]>(() => {
    const byEmail = new Map<string, { uid: string; role: string }>();
    for (const u of allUsers) {
      if (u.email && u.uid) {
        byEmail.set(u.email.toLowerCase(), { uid: u.uid, role: u.role || ClubRole.MEMBER });
      }
    }
    const list: AccessControlMemberOption[] = [];
    const seen = new Set<string>();
    for (const m of members) {
      const linked = m.email ? byEmail.get(m.email.toLowerCase()) : undefined;
      if (linked && !seen.has(linked.uid)) {
        seen.add(linked.uid);
        list.push({
          uid: linked.uid,
          name: m.name,
          role: m.role || linked.role,
          memberNumber: m.memberNumber,
          mobile: m.mobile,
        });
      }
    }
    for (const u of allUsers) {
      if (u.uid && !seen.has(u.uid) && u.status === 'approved') {
        seen.add(u.uid);
        list.push({
          uid: u.uid,
          name: u.name || u.email || 'সদস্য',
          role: u.role || ClubRole.MEMBER,
          mobile: u.phone,
        });
      }
    }
    return list;
  }, [allUsers, members]);

  return (
    <div className="space-y-4 pb-8">
      <section className="glass-surface rounded-[24px] p-5">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-emerald-100 text-[#065F46]">
            <ShieldCheck className="h-6 w-6" />
          </div>
          <div>
            <h1 className="text-xl font-bold text-[#10231C]">অ্যাক্সেস ও অনুমতি নিয়ন্ত্রণ</h1>
            <p className="text-xs text-[#47635A]">
              {isPresident
                ? 'প্রতিটি পদবি বা নির্দিষ্ট সদস্যের জন্য দেখা, তৈরি, সম্পাদনা ও মুছুন অনুমতি সরাসরি পরিবর্তন করুন।'
                : 'আপনার বর্তমান পদবি ও ব্যক্তিগত অনুমতি অনুযায়ী ক্লাবে আপনার প্রবেশাধিকার নিচে দেখুন।'}
            </p>
          </div>
        </div>
      </section>

      {firebaseUser && (
        <AccessControlPanel
          clubId={OWNER_CLUB_ID}
          currentUid={firebaseUser.uid}
          currentRole={effectiveRole}
          isPresident={isPresident}
          members={memberOptions}
        />
      )}
    </div>
  );
}
