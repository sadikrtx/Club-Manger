import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowLeft,
  ChevronDown,
  ChevronUp,
  Package,
  Phone,
  Plus,
  RotateCcw,
  Search,
  Shirt,
  UserRound,
  X,
} from 'lucide-react';
import { IssueFormSheet, ReturnIssueSheet } from '../components/InventoryFormSheets';
import { SkeletonCards } from '../components/SkeletonCards';
import { useRoleView } from '../context/RoleViewContext';
import { useInventory } from '../context/InventoryContext';
import { formatDateBnEn } from '../lib/finance';
import { toBanglaDigits } from '../lib/format';
import { matchesAllWords } from '../lib/search';
import { ClubRole } from '../types/club';
import {
  getOverdueDays,
  type InventoryIssueRecord,
  type InventoryItemRecord,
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
  const { effectiveRole } = useRoleView();
  const { activeItems, openIssues, getOnHandQty, loading, canEditInventory } = useInventory();
  const [expandedMemberId, setExpandedMemberId] = useState<string | null>(null);
  const [returningIssue, setReturningIssue] = useState<InventoryIssueRecord | null>(null);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [pickerSearch, setPickerSearch] = useState('');
  const [selectedIssueItem, setSelectedIssueItem] = useState<InventoryItemRecord | null>(null);

  const issuableItems = useMemo(() => {
    const list = activeItems.filter((it) => getOnHandQty(it) > 0);
    if (!pickerSearch.trim()) return list;
    return list.filter((it) => matchesAllWords([it.name, it.category, it.location], pickerSearch));
  }, [activeItems, getOnHandQty, pickerSearch]);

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
      <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-[16px] border border-[#10231C]/10 bg-white px-3.5 py-3 sm:px-4">
        <div className="flex min-w-0 items-center gap-2.5">
          <Link
            to="/sports/inventory"
            className="tap-scale inline-flex h-9 shrink-0 items-center gap-1.5 rounded-xl border border-[#10231C]/12 bg-white px-3 text-xs font-semibold text-[#10231C] hover:bg-[#F3F6F5]"
          >
            <ArrowLeft className="h-3.5 w-3.5 shrink-0" />
            <span>জিনিসপত্র</span>
          </Link>
          <h1 className="truncate text-lg font-bold text-[#10231C]">বাইরে আছে</h1>
        </div>

        {canEditInventory && (
          <button
            type="button"
            onClick={() => {
              setPickerSearch('');
              setPickerOpen(true);
            }}
            className="tap-scale inline-flex min-h-[38px] shrink-0 items-center gap-1.5 rounded-xl bg-[#065F46] px-3.5 text-xs font-semibold text-white hover:bg-[#054d39]"
          >
            <Plus className="h-4 w-4" />
            <span>জিনিস দিন</span>
          </button>
        )}
      </div>

      {loading ? (
        <SkeletonCards count={3} />
      ) : groups.length === 0 ? (
        <div className="flex items-center justify-between gap-3 rounded-[16px] border border-[#10231C]/10 bg-white px-4 py-3.5">
          <div className="flex min-w-0 items-center gap-2.5">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#F3F6F5] text-[#065F46]">
              <Package className="h-4.5 w-4.5" />
            </span>
            <p className="truncate text-sm font-semibold text-[#10231C]">
              সব জিনিস ক্লাবে জমা আছে
            </p>
          </div>
          {canEditInventory && (
            <button
              type="button"
              onClick={() => {
                setPickerSearch('');
                setPickerOpen(true);
              }}
              className="tap-scale inline-flex min-h-[36px] shrink-0 items-center gap-1 rounded-xl border border-[#10231C]/12 bg-white px-3 text-xs font-semibold text-[#10231C] hover:bg-[#F3F6F5]"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>জিনিস দিন</span>
            </button>
          )}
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
                                {iss.issuedByName && (
                                  <span>· দিয়েছেন: {iss.issuedByName}</span>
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

      {pickerOpen && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-[#10231C]/45 p-0 sm:items-center sm:p-4">
          <div className="w-full max-w-md overflow-hidden rounded-t-[20px] bg-white shadow-xl sm:rounded-[20px]">
            <div className="flex items-center justify-between border-b border-[#10231C]/10 px-4 py-3">
              <h2 className="text-base font-bold text-[#10231C]">জিনিস নির্বাচন করুন</h2>
              <button
                type="button"
                onClick={() => setPickerOpen(false)}
                aria-label="বন্ধ করুন"
                className="flex h-8 w-8 items-center justify-center rounded-full bg-[#F3F6F5] text-[#47635A] hover:text-[#10231C]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {activeItems.length > 6 && (
              <div className="border-b border-[#10231C]/8 px-4 py-2.5">
                <div className="flex items-center gap-2 rounded-xl border border-[#10231C]/12 bg-[#F4F7F6] px-3 py-2">
                  <Search className="h-4 w-4 shrink-0 text-[#47635A]" />
                  <input
                    type="search"
                    value={pickerSearch}
                    onChange={(e) => setPickerSearch(e.target.value)}
                    placeholder="জিনিস খুঁজুন…"
                    className="w-full bg-transparent text-sm text-[#10231C] placeholder:text-[#47635A]/70 focus:outline-none"
                  />
                </div>
              </div>
            )}

            <div className="max-h-[60vh] divide-y divide-[#10231C]/8 overflow-y-auto">
              {issuableItems.length === 0 ? (
                <p className="px-4 py-6 text-center text-sm font-medium text-[#47635A]">
                  দেওয়ার মতো কোনো জিনিস হাতে নেই
                </p>
              ) : (
                issuableItems.map((it) => {
                  const onHand = getOnHandQty(it);
                  return (
                    <button
                      key={it.id}
                      type="button"
                      onClick={() => {
                        setPickerOpen(false);
                        setSelectedIssueItem(it);
                      }}
                      className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left transition-colors hover:bg-[#F3F6F5]"
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#F3F6F5] text-[#065F46]">
                          <Package className="h-4.5 w-4.5" />
                        </span>
                        <div className="min-w-0">
                          <p className="truncate text-sm font-bold text-[#10231C]">
                            {it.name}
                          </p>
                          <p className="truncate text-[11px] text-[#47635A]">
                            {it.category}
                          </p>
                        </div>
                      </div>
                      <span className="shrink-0 rounded-md bg-emerald-50 px-2 py-0.5 text-xs font-bold tabular-nums text-[#065F46]">
                        হাতে: {toBanglaDigits(onHand)}
                      </span>
                    </button>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}

      <IssueFormSheet
        open={Boolean(selectedIssueItem)}
        item={selectedIssueItem}
        onClose={() => setSelectedIssueItem(null)}
        onSaved={(msg) => {
          setSelectedIssueItem(null);
          onToast('success', msg);
        }}
      />

      <ReturnIssueSheet
        open={Boolean(returningIssue)}
        issue={returningIssue}
        onClose={() => setReturningIssue(null)}
        onSaved={(msg) => onToast('success', msg)}
      />
    </div>
  );
}
