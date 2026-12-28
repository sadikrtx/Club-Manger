import { useMemo } from 'react';
import { ShieldCheck } from 'lucide-react';
import { AccessControlPanel, type AccessControlMemberOption } from '../components/AccessControlPanel';
import { useAuth } from '../context/AuthContext';
import { useMembers } from '../context/MembersContext';
import { useRoleView } from '../context/RoleViewContext';
import { OWNER_CLUB_ID } from '../types/platform';
import { ClubRole } from '../types/club';

export function PermissionsMatrixPage() {
  const { firebaseUser, profile, allUsers } = useAuth();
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
    const seenUid = new Set<string>();
    for (const m of members) {
      const linked = m.email ? byEmail.get(m.email.toLowerCase()) : undefined;
      if (linked?.uid) seenUid.add(linked.uid);
      list.push({
        id: m.id,
        uid: linked?.uid,
        name: m.name,
        role: m.role || linked?.role || ClubRole.MEMBER,
        memberNumber: m.memberNumber,
        mobile: m.mobile,
      });
    }
    for (const u of allUsers) {
      if (u.uid && !seenUid.has(u.uid) && u.status === 'approved') {
        seenUid.add(u.uid);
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
      {!isPresident && (
        <section className="glass-surface rounded-[24px] p-4 sm:p-5">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-emerald-100 text-[#065F46]">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <h1 className="text-lg font-bold text-[#10231C]">আমার অনুমতি</h1>
          </div>
        </section>
      )}

      {firebaseUser && (
        <AccessControlPanel
          clubId={OWNER_CLUB_ID}
          currentUid={firebaseUser.uid}
          currentUserName={profile?.name || firebaseUser.displayName || 'সভাপতি'}
          currentRole={effectiveRole}
          isPresident={isPresident}
          members={memberOptions}
        />
      )}
    </div>
  );
}
