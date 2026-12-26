import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowLeft,
  ChevronDown,
  ChevronUp,
  Package,
  Phone,
  RotateCcw,
  Shirt,
  UserRound,
} from 'lucide-react';
import { ReturnIssueSheet } from '../components/InventoryFormSheets';
import { SkeletonCards } from '../components/SkeletonCards';
import { useAuth } from '../context/AuthContext';
import { useRoleView } from '../context/RoleViewContext';
import { useInventory } from '../context/InventoryContext';
import { formatDateBnEn } from '../lib/finance';
import { ClubRole } from '../types/club';
import {
  getOverdueDays,
  type InventoryIssueRecord,
} from '../types/inventory';

interface InventoryIssuesPageProps {
  onToast: (type: 'success' | 'error', text: string) => void;
}

interface PersonGroup {
  memberId: string;
  memberName: string;
  memberMobile: string;
  issues: InventoryIssueRecord[];
  totalOpenQty: number;
  maxOverdueDays: number;
}

export function InventoryIssuesPage({ onToast }: InventoryIssuesPageProps) {
  const { profile } = useAuth();
  const { effectiveRole } = useRoleView();
  const { openIssues, loading, canEditInventory } = useInventory();
  const [expandedMemberId, setExpandedMemberId] = useState<string | null>(null);
  const [returningIssue, setReturningIssue] = useState<InventoryIssueRecord | null>(null);

  const isCommittee = [
    ClubRole.PRESIDENT,
    ClubRole.GENERAL_SECRETARY,
    ClubRole.CASHIER,
    ClubRole.SPORTS_SECRETARY,
    ClubRole.SOCIAL_WELFARE_SECRETARY,
  ].includes(effectiveRole);

  const groups = useMemo<PersonGroup[]>(() => {
    const map = new Map<string, PersonGroup>();
    for (const iss of openIssues) {
      const overdueDays = getOverdueDays(iss.dueDate);
      const existing = map.get(iss.memberId);
      if (existing) {
        existing.issues.push(iss);
        existing.totalOpenQty += iss.qtyOpen;
        if (overdueDays > existing.maxOverdueDays) {
          existing.maxOverdueDays = overdueDays;
        }
        if (!existing.memberMobile && iss.memberMobile) {
          existing.memberMobile = iss.memberMobile;
        }
      } else {
        map.set(iss.memberId, {
          memberId: iss.memberId,
          memberName: iss.memberName,
          memberMobile: iss.memberMobile,
          issues: [iss],
          totalOpenQty: iss.qtyOpen,
          maxOverdueDays: overdueDays,
        });
      }
    }

    const list = Array.from(map.values());
    list.forEach((g) => {
      g.issues.sort((a, b) => {
        const oa = getOverdueDays(a.dueDate);
        const ob = getOverdueDays(b.dueDate);
        if (oa !== ob) return ob - oa;
        return (a.dueDate || '9999-12-31').localeCompare(b.dueDate || '9999-12-31');
      });
    });

    list.sort((a, b) => {
      if (a.maxOverdueDays !== b.maxOverdueDays) return b.maxOverdueDays - a.maxOverdueDays;
      return b.totalOpenQty - a.totalOpenQty;
    });

    return list;
  }, [openIssues]);

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <Link
          to="/sports/inventory"
          className="tap-scale inline-flex min-h-[48px] items-center gap-2 rounded-2xl border border-white bg-white/85 px-4 text-sm font-semibold text-[#10231C] shadow-xs hover:bg-white"
        >
          <ArrowLeft className="h-4 w-4 shrink-0" />
          <span>জিনিসপত্র</span>
        </Link>
      </div>

      <div className="glass-surface rounded-[24px] p-5">
        <h1 className="text-xl font-bold text-[#10231C]">বাইরে আছে (কার কাছে কী)</h1>
        <p className="mt-1 text-xs text-[#47635A]">
          মেয়াদ পেরিয়ে যাওয়া ফেরতগুলো সবার উপরে লাল চিহ্নে দেখানো হয়েছে।
        </p>
      </div>

      {loading ? (
        <SkeletonCards count={3} />
      ) : groups.length === 0 ? (
        <div className="list-card rounded-[22px] p-8 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-emerald-100 text-emerald-700">
            <Package className="h-6 w-6" />
          </div>
          <p className="mt-3 text-base font-bold text-[#10231C]">সব জিনিস ক্লাবে জমা আছে</p>
          <p className="mt-1 text-xs text-[#47635A]">
            এই মুহূর্তে কারো কাছে কোনো জিনিস বাইরে নেই।
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {groups.map((group) => {
            const hasOverdue = group.maxOverdueDays > 0;
            const isExpanded = expandedMemberId === group.memberId || hasOverdue || groups.length <= 3;

            return (
              <section
                key={group.memberId}
                className={`list-card overflow-hidden rounded-[22px] ${
                  hasOverdue ? 'border border-rose-200 ring-1 ring-rose-100' : ''
                }`}
              >
                <button
                  type="button"
                  onClick={() =>
                    setExpandedMemberId((prev) =>
                      prev === group.memberId ? null : group.memberId,
                    )
                  }
                  className="tap-scale flex w-full items-center justify-between gap-3 p-4 text-left hover:bg-emerald-50/40"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <div
                      className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full ${
                        hasOverdue
                          ? 'bg-rose-100 text-rose-700'
                          : 'bg-emerald-100 text-emerald-700'
                      }`}
                    >
                      <UserRound className="h-5 w-5" />
                    </div>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <p className="truncate text-base font-bold text-[#10231C]">
                          {group.memberName}
                        </p>
                        {hasOverdue && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-rose-100 px-2 py-0.5 text-[10px] font-bold text-rose-800">
                            <AlertTriangle className="h-3 w-3" />
                            <span>মেয়াদ পেরিয়েছে ({group.maxOverdueDays} দিন)</span>
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-[#47635A] tabular-nums">
                        {group.issues.length} ধরনের জিনিস · মোট {group.totalOpenQty}টি বাইরে আছে
                      </p>
                    </div>
                  </div>
                  {isExpanded ? (
                    <ChevronUp className="h-5 w-5 shrink-0 text-[#47635A]" />
                  ) : (
                    <ChevronDown className="h-5 w-5 shrink-0 text-[#47635A]" />
                  )}
                </button>

                {isExpanded && (
                  <div className="border-t border-[#10231C]/8 bg-white/75 p-3.5 space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2 px-1">
                      <Link
                        to={`/members/${group.memberId}`}
                        className="text-xs font-bold text-emerald-700 hover:underline"
                      >
                        সদস্য প্রোফাইল দেখুন →
                      </Link>
                      {isCommittee && group.memberMobile && (
                        <a
                          href={`tel:${group.memberMobile.replace(/[^\d+]/g, '')}`}
                          className="tap-scale inline-flex min-h-[38px] items-center gap-1.5 rounded-full bg-emerald-100 px-3 text-xs font-bold text-emerald-800"
                        >
                          <Phone className="h-3.5 w-3.5" />
                          <span className="tabular-nums">{group.memberMobile}</span>
                        </a>
                      )}
                    </div>

                    {group.issues.map((iss) => {
                      const overdueDays = getOverdueDays(iss.dueDate);
                      return (
                        <div
                          key={iss.id}
                          className={`rounded-2xl border p-3 ${
                            overdueDays > 0
                              ? 'border-rose-200 bg-rose-50/70'
                              : 'border-[#10231C]/8 bg-white'
                          }`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <Link
                                to={`/sports/inventory/${iss.itemId}`}
                                className="text-sm font-bold text-[#10231C] hover:text-emerald-700"
                              >
                                {iss.itemName} × {iss.qtyOpen}টি
                              </Link>
                              <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px] text-[#47635A]">
                                <span className="tabular-nums">
                                  নিয়েছেন: {formatDateBnEn(iss.issuedDate)}
                                </span>
                                {iss.dueDate && (
                                  <span
                                    className={`tabular-nums ${
                                      overdueDays > 0 ? 'font-bold text-rose-700' : ''
                                    }`}
                                  >
                                    · ফেরত: {formatDateBnEn(iss.dueDate)}
                                  </span>
                                )}
                              </div>
                              {overdueDays > 0 && (
                                <span className="mt-1 inline-flex rounded-full bg-rose-600 px-2 py-0.5 text-[10px] font-bold text-white">
                                  মেয়াদ পেরিয়েছে · {overdueDays} দিন
                                </span>
                              )}
                              {iss.playerId && iss.playerLabel && (
                                <Link
                                  to={`/sports/players/${iss.playerId}`}
                                  className="mt-1.5 inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-800 border border-emerald-200"
                                >
                                  <Shirt className="h-3 w-3" />
                                  <span>{iss.playerLabel}</span>
                                </Link>
                              )}
                              {iss.purpose && (
                                <p className="mt-1 text-xs text-[#47635A]">
                                  উদ্দেশ্য: {iss.purpose}
                                </p>
                              )}
                              {iss.matchId && iss.matchName && (
                                <Link
                                  to={`/sports/matches/${iss.matchId}`}
                                  className="mt-1 inline-flex text-[11px] font-bold text-emerald-700 hover:underline"
                                >
                                  ম্যাচ: {iss.matchName}
                                </Link>
                              )}
                            </div>

                            {canEditInventory && (
                              <button
                                type="button"
                                onClick={() => setReturningIssue(iss)}
                                className="tap-scale inline-flex min-h-[42px] shrink-0 items-center gap-1 rounded-xl bg-emerald-600 px-3 text-xs font-bold text-white hover:bg-emerald-700"
                              >
                                <RotateCcw className="h-3.5 w-3.5" />
                                <span>ফেরত নিন</span>
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>
            );
          })}
        </div>
      )}

      <ReturnIssueSheet
        open={Boolean(returningIssue)}
        issue={returningIssue}
        onClose={() => setReturningIssue(null)}
        onSaved={(msg) => onToast('success', msg)}
      />
    </div>
  );
}
