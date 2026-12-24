import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { AlertCircle, ArrowLeft, Ban, CreditCard, MessageCircle, MessageSquareText, Printer, Wallet } from 'lucide-react';
import { doc, getDoc, serverTimestamp, setDoc } from 'firebase/firestore';
import { BottomSheet } from '../components/BottomSheet';
import { EntryFormSheet } from '../components/EntryFormSheet';
import { MemberAvatar } from '../components/MemberAvatar';
import { PrintableReceiptSheet, type ReceiptData } from '../components/PrintableReceiptSheet';
import { useAuth } from '../context/AuthContext';
import { useFinance } from '../context/FinanceContext';
import { useMembers } from '../context/MembersContext';
import { useSms } from '../context/SmsContext';
import { db } from '../lib/firebase';
import { getSaveErrorMessage } from '../lib/errors';
import { formatMoney, formatMonthLabel } from '../lib/finance';
import { buildDuesReminderText, buildWhatsAppShareUrl } from '../lib/share';
import { MemberStatus, OFFICIAL_CLUB_NAME_BN } from '../types/club';
import { FINANCE_LIMITS, MoneyEntryStatus, MoneyEntryType } from '../types/finance';
import {
  DEFAULT_SMS_TEMPLATES,
  SmsRecipientGroup,
  SmsTemplateKey,
} from '../types/sms';

interface DuesPageProps {
  onToast: (type: 'success' | 'error', text: string) => void;
}

export function DuesPage({ onToast }: DuesPageProps) {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { firebaseUser, profile, clubProfile } = useAuth();
  const { members, photoMap } = useMembers();
  const {
    chandaLedgers,
    totalDueAmount,
    chandaSettings,
    canManageFinance,
    isPresident,
    waiveChandaDue,
  } = useFinance();
  const { canSendDirect, templates, applyQuickSend } = useSms();

  const [onlineBusy, setOnlineBusy] = useState(false);
  const [receiptData, setReceiptData] = useState<ReceiptData | null>(null);

  const chandaTemplateBody =
    templates.find((t) => t.key === SmsTemplateKey.CHANDA_REMINDER)?.body ||
    DEFAULT_SMS_TEMPLATES.find((t) => t.key === SmsTemplateKey.CHANDA_REMINDER)?.body ||
    '';

  const openDueSmsAll = () => {
    applyQuickSend({
      group: SmsRecipientGroup.DUE_MEMBERS,
      templateKey: SmsTemplateKey.CHANDA_REMINDER,
      message: chandaTemplateBody,
      contextLabel: `বকেয়া চাঁদা রিমাইন্ডার (${dueRows.length} জন)`,
    });
    navigate('/sms');
  };

  const openDueSmsMember = (memberId: string, memberName: string) => {
    applyQuickSend({
      group: SmsRecipientGroup.SELECTED_MEMBERS,
      templateKey: SmsTemplateKey.CHANDA_REMINDER,
      selectedMemberIds: [memberId],
      message: chandaTemplateBody,
      contextLabel: `বকেয়া রিমাইন্ডার: ${memberName}`,
    });
    navigate('/sms');
  };

  // Handle PayVerify return or cancel query params
  useEffect(() => {
    const mode = searchParams.get('dues');
    const sessionId = searchParams.get('session');
    if (!mode || !sessionId || !firebaseUser) return;

    const cleanParams = () => {
      const next = new URLSearchParams(searchParams);
      next.delete('dues');
      next.delete('session');
      setSearchParams(next, { replace: true });
    };

    if (mode === 'cancel') {
      void (async () => {
        try {
          const token = await firebaseUser.getIdToken();
          await fetch('/api/dues/cancel', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${token}`,
            },
            body: JSON.stringify({ sessionId }),
          });
        } catch {
          // ignore
        }
        onToast('error', 'অনলাইন পেমেন্ট বাতিল করা হয়েছে। চাইলে আবার নতুন সেশনে চেষ্টা করতে পারবেন।');
        cleanParams();
      })();
      return;
    }

    if (mode === 'return') {
      void (async () => {
        try {
          const token = await firebaseUser.getIdToken();
          const res = await fetch(`/api/dues/session/${encodeURIComponent(sessionId)}`, {
            headers: { Authorization: `Bearer ${token}` },
          });
          if (!res.ok) throw new Error('session lookup failed');
          const data = (await res.json()) as {
            session?: {
              sessionId: string;
              memberId: string;
              memberName: string;
              month: string;
              amount: number;
              fundId: string;
              status: 'pending' | 'confirmed' | 'cancelled';
            };
          };
          const sess = data.session;
          if (!sess || sess.status !== 'confirmed') {
            onToast('error', 'পেমেন্ট এখনো webhook-এ নিশ্চিত হয়নি। কিছুক্ষণ পর রিফ্রেশ করুন।');
            cleanParams();
            return;
          }

          // Deterministic doc ID prevents double-credit permanently
          const deterministicId = `dues_pv_${sess.sessionId}`;
          const todayIso = new Date().toISOString().slice(0, 10);
          if (canManageFinance) {
            const entryRef = doc(db, 'moneyEntries', deterministicId);
            const existing = await getDoc(entryRef);
            if (!existing.exists()) {
              await setDoc(entryRef, {
                type: MoneyEntryType.CHANDA,
                status: MoneyEntryStatus.ACTIVE,
                amount: sess.amount,
                date: todayIso,
                fundId: sess.fundId || 'main',
                toFundId: '',
                category: 'মাসিক চাঁদা',
                memberId: sess.memberId,
                personName: sess.memberName,
                chandaMonth: sess.month,
                paymentMethod: 'bKash',
                note: `PayVerify অনলাইন পেমেন্ট (${sess.sessionId})`,
                hasReceipt: false,
                donorAnonymous: false,
                createdBy: firebaseUser.uid,
                createdByName: profile?.name || sess.memberName,
                createdAt: serverTimestamp(),
                updatedAt: serverTimestamp(),
              });
            }
          } else {
            const payRef = doc(db, 'onlineDuesPayments', sess.sessionId);
            const existingPay = await getDoc(payRef);
            if (!existingPay.exists()) {
              await setDoc(payRef, {
                sessionId: sess.sessionId,
                payerUid: firebaseUser.uid,
                memberId: sess.memberId,
                memberName: sess.memberName,
                month: sess.month,
                amount: sess.amount,
                fundId: sess.fundId || 'main',
                date: todayIso,
                status: 'webhook_confirmed',
                postedEntryId: '',
                createdAt: serverTimestamp(),
              });
            }
          }

          setReceiptData({
            receiptNumber: deterministicId.slice(0, 18).toUpperCase(),
            title: `মাসিক চাঁদা (${formatMonthLabel(sess.month)})`,
            memberName: sess.memberName,
            amount: sess.amount,
            date: todayIso,
            paymentMethod: 'bKash',
            category: 'অনলাইন চাঁদা (PayVerify)',
            clubNameBn: clubProfile?.nameBn || OFFICIAL_CLUB_NAME_BN,
            clubNameEn: clubProfile?.nameEn,
          });
          onToast('success', 'অনলাইন চাঁদা নিশ্চিত হয়েছে এবং রসিদ তৈরি হয়েছে!');
        } catch {
          onToast('error', 'পেমেন্ট নিশ্চিতকরণ যাচাই করা যায়নি।');
        } finally {
          cleanParams();
        }
      })();
    }
  }, [searchParams, setSearchParams, firebaseUser, profile, clubProfile, canManageFinance, onToast]);

  const startOnlineDuesPayment = async (memberId: string, memberName: string, month: string, amount: number) => {
    if (!firebaseUser || onlineBusy) return;
    setOnlineBusy(true);
    try {
      const token = await firebaseUser.getIdToken();
      const res = await fetch('/api/dues/checkout', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          memberId,
          memberName,
          month,
          amount,
          fundId: chandaSettings?.fundId || 'main',
        }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        configured?: boolean;
        checkoutUrl?: string;
        message?: string;
        error?: string;
      };
      if (!res.ok || !data.ok) {
        onToast('error', data.error || 'অনলাইন পেমেন্ট শুরু করা যায়নি।');
        return;
      }
      if (!data.configured || !data.checkoutUrl) {
        onToast(
          'error',
          data.message || 'PayVerify গেটওয়ে এখনো কনফিগার করা হয়নি।',
        );
        return;
      }
      window.location.assign(data.checkoutUrl);
    } catch {
      onToast('error', 'সার্ভারের সাথে সংযোগ করা যায়নি।');
    } finally {
      setOnlineBusy(false);
    }
  };

  const [collectTarget, setCollectTarget] = useState<{
    memberId: string;
    month: string;
    amount: number;
  } | null>(null);

  const [waiveTarget, setWaiveTarget] = useState<{
    memberId: string;
    memberName: string;
    month: string;
    amount: number;
  } | null>(null);
  const [waiveReason, setWaiveReason] = useState('');
  const [waiveBusy, setWaiveBusy] = useState(false);
  const [dueFilter, setDueFilter] = useState<'all' | 'multi' | 'partial'>('all');

  const dueRows = useMemo(() => {
    return members
      .map((m) => chandaLedgers[m.id])
      .filter((l): l is NonNullable<typeof l> => Boolean(l && l.totalDue > 0))
      .sort((a, b) => b.totalDue - a.totalDue);
  }, [members, chandaLedgers]);

  const filteredDueRows = useMemo(() => {
    if (dueFilter === 'multi') return dueRows.filter((r) => r.dueMonths.length > 1);
    if (dueFilter === 'partial') {
      return dueRows.filter((r) =>
        r.dueMonths.some((d) => (r.months[d.month]?.applied ?? 0) > 0),
      );
    }
    return dueRows;
  }, [dueRows, dueFilter]);

  const handleConfirmWaive = async () => {
    if (!waiveTarget || !waiveReason.trim()) return;
    setWaiveBusy(true);
    try {
      await waiveChandaDue(
        waiveTarget.memberId,
        waiveTarget.month,
        waiveTarget.amount,
        waiveReason,
      );
      setWaiveTarget(null);
      setWaiveReason('');
      onToast('success', 'বকেয়া চাঁদা বাতিল করা হয়েছে।');
    } catch (err) {
      onToast('error', getSaveErrorMessage(err));
    } finally {
      setWaiveBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      <Link
        to="/finance/chanda"
        className="tap-scale inline-flex min-h-[42px] items-center gap-2 rounded-xl border border-[#10231C]/10 bg-white px-3.5 text-sm font-semibold text-[#10231C] hover:bg-[#F3F6F5]"
      >
        <ArrowLeft className="h-4 w-4" />
        <span>চাঁদা</span>
      </Link>

      {/* Total Due Card */}
      <section className="glass-surface flex flex-col gap-3 rounded-[22px] p-5 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3.5">
          <div className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${totalDueAmount > 0 ? 'bg-amber-50 text-amber-700' : 'bg-[#ECFDF5] text-[#065F46]'}`}>
            <AlertCircle className="h-5 w-5" />
          </div>
          <div>
            <p className="text-xs font-semibold text-[#47635A]">মোট বকেয়া চাঁদা</p>
            <h1 className={`text-2xl font-bold tabular-nums sm:text-3xl ${totalDueAmount > 0 ? 'text-amber-800' : 'text-[#065F46]'}`}>
              {formatMoney(totalDueAmount)}
            </h1>
          </div>
        </div>
        {canSendDirect && dueRows.length > 0 && (
          <button
            type="button"
            onClick={openDueSmsAll}
            className="tap-scale flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-[#059669] px-4 text-sm font-bold text-white hover:bg-[#065F46]"
          >
            <MessageSquareText className="h-4 w-4" />
            <span>সবাইকে SMS রিমাইন্ডার</span>
          </button>
        )}
      </section>

      {/* Defaulter filter chips */}
      {dueRows.length > 0 && (
        <div className="flex gap-2 overflow-x-auto no-scrollbar pb-0.5">
          {(
            [
              { key: 'all', label: `সব বকেয়া (${dueRows.length})` },
              { key: 'multi', label: 'একাধিক মাস বাকি' },
              { key: 'partial', label: 'আংশিক পরিশোধিত' },
            ] as const
          ).map((opt) => (
            <button
              key={opt.key}
              type="button"
              onClick={() => setDueFilter(opt.key)}
              className={`tap-scale min-h-[48px] shrink-0 whitespace-nowrap rounded-full px-4 text-sm font-bold transition-colors ${
                dueFilter === opt.key
                  ? 'bg-[#059669] text-white shadow-sm'
                  : 'border border-white bg-white/85 text-[#47635A] hover:text-[#10231C]'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      )}

      {/* Sorted Dues List */}
      <section className="space-y-3">
        {filteredDueRows.length === 0 ? (
          <div className="list-card rounded-[22px] p-8 text-center">
            <p className="text-base font-bold text-[#10231C]">কোনো বকেয়া চাঁদা নেই</p>
            <p className="mt-1 text-sm text-[#47635A]">
              {dueFilter !== 'all'
                ? 'এই ফিল্টারে কোনো সদস্য পাওয়া যায়নি।'
                : 'সব সদস্যের বকেয়া পরিশোধিত আছে অথবা মাসিক চাঁদা এখনো নির্ধারণ করা হয়নি।'}
            </p>
          </div>
        ) : (
          filteredDueRows.map((row) => {
            const { member } = row;
            const oldest = row.oldestDueMonth;
            const firstDueItem = row.dueMonths[0];

            return (
              <article key={member.id} className="list-card rounded-[22px] p-4 space-y-3">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex min-w-0 items-center gap-3">
                    <MemberAvatar
                      photoUrl={member.hasPhoto ? photoMap[member.id] : null}
                      name={member.name}
                      size="md"
                      tintClass="bg-[#F3F6F5] text-[#47635A]"
                    />
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <p className="truncate text-base font-bold text-[#10231C]">
                          {member.name}
                        </p>
                        {member.status === MemberStatus.INACTIVE && (
                          <span className="shrink-0 rounded-full bg-slate-200 px-2 py-0.5 text-[10px] font-bold text-slate-700">
                            নিষ্ক্রিয়
                          </span>
                        )}
                      </div>
                      <p className="text-xs font-medium text-[#47635A]">
                        {member.memberNumber}
                        {oldest ? ` · সবচেয়ে পুরোনো বাকি: ${formatMonthLabel(oldest)}` : ''}
                      </p>
                    </div>
                  </div>
                  <p className="shrink-0 text-lg font-bold tabular-nums text-rose-700">
                    {formatMoney(row.totalDue)}
                  </p>
                </div>

                {firstDueItem && (
                  <div className="flex flex-wrap gap-2">
                    {canManageFinance && (
                      <button
                        type="button"
                        onClick={() =>
                          setCollectTarget({
                            memberId: member.id,
                            month: firstDueItem.month,
                            amount: firstDueItem.due,
                          })
                        }
                        className="tap-scale flex min-h-[48px] flex-1 items-center justify-center gap-1.5 rounded-2xl bg-[#059669] px-3 text-sm font-bold text-white"
                      >
                        <Wallet className="h-4 w-4" />
                        <span>আদায় করুন</span>
                      </button>
                    )}
                    {(member.email && profile?.email && member.email.toLowerCase() === profile.email.toLowerCase()) && (
                      <button
                        type="button"
                        disabled={onlineBusy}
                        onClick={() =>
                          void startOnlineDuesPayment(
                            member.id,
                            member.name,
                            firstDueItem.month,
                            firstDueItem.due,
                          )
                        }
                        className="tap-scale flex min-h-[48px] flex-1 items-center justify-center gap-1.5 rounded-2xl bg-[#065F46] px-3 text-sm font-bold text-white disabled:opacity-60"
                      >
                        <CreditCard className="h-4 w-4" />
                        <span>অনলাইনে পরিশোধ</span>
                      </button>
                    )}
                    {canSendDirect && (
                      <button
                        type="button"
                        onClick={() => openDueSmsMember(member.id, member.name)}
                        className="tap-scale flex min-h-[48px] flex-1 items-center justify-center gap-1.5 rounded-2xl border border-[#065F46]/25 bg-emerald-50 px-3 text-sm font-bold text-[#065F46] hover:bg-emerald-100"
                      >
                        <MessageSquareText className="h-4 w-4" />
                        <span>SMS</span>
                      </button>
                    )}
                    {canManageFinance && member.mobile && (
                      <a
                        href={buildWhatsAppShareUrl(
                          buildDuesReminderText({
                            clubName: clubProfile?.nameBn || OFFICIAL_CLUB_NAME_BN,
                            memberName: member.name,
                            dueAmount: row.totalDue,
                            unpaidMonthsCount: row.dueMonths.length,
                          }),
                          member.mobile,
                        )}
                        target="_blank"
                        rel="noreferrer"
                        className="tap-scale flex min-h-[48px] items-center justify-center gap-1.5 rounded-2xl border border-emerald-200 bg-white px-3 text-sm font-bold text-[#065F46] hover:bg-emerald-50"
                      >
                        <MessageCircle className="h-4 w-4" />
                        <span>WhatsApp</span>
                      </a>
                    )}
                    <button
                      type="button"
                      onClick={() =>
                        setReceiptData({
                          receiptNumber: `DUE-${member.memberNumber}`,
                          title: `বকেয়া চাঁদার হিসাব (${row.dueMonths.length} মাস)`,
                          memberName: member.name,
                          memberNumber: member.memberNumber,
                          amount: row.totalDue,
                          date: new Date().toISOString().slice(0, 10),
                          category: 'বকেয়া বিবরণী',
                          clubNameBn: clubProfile?.nameBn || OFFICIAL_CLUB_NAME_BN,
                          clubNameEn: clubProfile?.nameEn,
                        })
                      }
                      className="tap-scale flex min-h-[48px] items-center justify-center gap-1.5 rounded-2xl border border-[#10231C]/12 bg-white px-3 text-sm font-bold text-[#10231C] hover:bg-emerald-50"
                    >
                      <Printer className="h-4 w-4" />
                      <span>রসিদ</span>
                    </button>
                    {isPresident && (
                      <button
                        type="button"
                        onClick={() => {
                          setWaiveTarget({
                            memberId: member.id,
                            memberName: member.name,
                            month: firstDueItem.month,
                            amount: firstDueItem.due,
                          });
                          setWaiveReason('');
                        }}
                        className="tap-scale flex min-h-[48px] items-center justify-center gap-1.5 rounded-2xl border border-rose-200 bg-rose-50 px-3 text-sm font-bold text-rose-700"
                      >
                        <Ban className="h-4 w-4" />
                        <span>বাতিল</span>
                      </button>
                    )}
                  </div>
                )}
              </article>
            );
          })
        )}
      </section>

      <EntryFormSheet
        open={Boolean(collectTarget)}
        onClose={() => setCollectTarget(null)}
        initialType={MoneyEntryType.CHANDA}
        defaultFundId={chandaSettings?.fundId || 'main'}
        presetMemberId={collectTarget?.memberId}
        presetChandaMonth={collectTarget?.month}
        presetAmount={collectTarget?.amount}
        onSaved={(msg) => onToast('success', msg)}
      />

      <BottomSheet
        open={Boolean(waiveTarget)}
        onClose={() => !waiveBusy && setWaiveTarget(null)}
        title="পুরোনো বকেয়া বাতিল"
        subtitle={
          waiveTarget
            ? `${waiveTarget.memberName} · ${formatMonthLabel(waiveTarget.month)} (${formatMoney(waiveTarget.amount)})`
            : ''
        }
        footer={
          <div className="grid grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => setWaiveTarget(null)}
              disabled={waiveBusy}
              className="tap-scale min-h-[50px] rounded-2xl border border-[#10231C]/15 bg-white text-sm font-semibold text-[#47635A]"
            >
              বাতিল
            </button>
            <button
              type="button"
              onClick={() => void handleConfirmWaive()}
              disabled={waiveBusy || !waiveReason.trim()}
              className="tap-scale min-h-[50px] rounded-2xl bg-rose-600 text-sm font-bold text-white disabled:opacity-50"
            >
              {waiveBusy ? 'বাতিল হচ্ছে…' : 'নিশ্চিত করুন'}
            </button>
          </div>
        }
      >
        <div>
          <label htmlFor="waive-reason" className="mb-1.5 block text-sm font-semibold text-[#10231C]">
            বাতিল করার কারণ <span className="text-rose-600">*</span>
          </label>
          <textarea
            id="waive-reason"
            rows={3}
            maxLength={FINANCE_LIMITS.VOID_REASON_MAX}
            value={waiveReason}
            onChange={(e) => setWaiveReason(e.target.value)}
            placeholder="যেমন: কমিটির সিদ্ধান্তে মওকুফ করা হলো"
            className="w-full rounded-2xl border border-rose-200 bg-white px-4 py-3 text-base"
          />
        </div>
      </BottomSheet>

      <PrintableReceiptSheet
        receipt={receiptData}
        onClose={() => setReceiptData(null)}
      />
    </div>
  );
}
