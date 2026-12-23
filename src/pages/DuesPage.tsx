import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AlertCircle, ArrowLeft, Ban, MessageSquareText, Wallet } from 'lucide-react';
import { BottomSheet } from '../components/BottomSheet';
import { EntryFormSheet } from '../components/EntryFormSheet';
import { MemberAvatar } from '../components/MemberAvatar';
import { useFinance } from '../context/FinanceContext';
import { useMembers } from '../context/MembersContext';
import { useSms } from '../context/SmsContext';
import { getSaveErrorMessage } from '../lib/errors';
import { formatMoney, formatMonthLabel } from '../lib/finance';
import { MemberStatus } from '../types/club';
import { FINANCE_LIMITS, MoneyEntryType } from '../types/finance';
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

  const dueRows = useMemo(() => {
    return members
      .map((m) => chandaLedgers[m.id])
      .filter((l): l is NonNullable<typeof l> => Boolean(l && l.totalDue > 0))
      .sort((a, b) => b.totalDue - a.totalDue);
  }, [members, chandaLedgers]);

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
        className="tap-scale inline-flex min-h-[48px] items-center gap-2 rounded-2xl border border-white bg-white/85 px-4 text-sm font-semibold text-[#10231C] shadow-sm"
      >
        <ArrowLeft className="h-4 w-4" />
        <span>চাঁদা</span>
      </Link>

      {/* Total Due Card */}
      <section className="glass-surface rounded-[24px] p-5 space-y-3.5">
        <div className="flex items-center gap-3.5">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-amber-100 text-amber-700">
            <AlertCircle className="h-6 w-6" />
          </div>
          <div>
            <p className="text-sm font-semibold text-[#47635A]">মোট বকেয়া চাঁদা</p>
            <h1 className="text-3xl font-bold tabular-nums text-amber-800">
              {formatMoney(totalDueAmount)}
            </h1>
          </div>
        </div>
        {canSendDirect && dueRows.length > 0 && (
          <button
            type="button"
            onClick={openDueSmsAll}
            className="tap-scale flex min-h-[46px] w-full items-center justify-center gap-2 rounded-2xl border border-sky-200 bg-sky-50 px-4 text-sm font-bold text-sky-800 hover:bg-sky-100"
          >
            <MessageSquareText className="h-4 w-4" />
            <span>সবাইকে SMS রিমাইন্ডার</span>
          </button>
        )}
      </section>

      {/* Sorted Dues List */}
      <section className="space-y-3">
        {dueRows.length === 0 ? (
          <div className="list-card rounded-[22px] p-8 text-center">
            <p className="text-base font-bold text-[#10231C]">কোনো বকেয়া চাঁদা নেই</p>
            <p className="mt-1 text-sm text-[#47635A]">
              সব সদস্যের বকেয়া পরিশোধিত আছে অথবা মাসিক চাঁদা এখনো নির্ধারণ করা হয়নি।
            </p>
          </div>
        ) : (
          dueRows.map((row) => {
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
                      tintClass="bg-amber-100 text-amber-700"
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

                {(canManageFinance || isPresident || canSendDirect) && firstDueItem && (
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
                        className="tap-scale flex min-h-[46px] flex-1 items-center justify-center gap-1.5 rounded-2xl bg-[#059669] px-3 text-sm font-bold text-white"
                      >
                        <Wallet className="h-4 w-4" />
                        <span>আদায় করুন</span>
                      </button>
                    )}
                    {canSendDirect && (
                      <button
                        type="button"
                        onClick={() => openDueSmsMember(member.id, member.name)}
                        className="tap-scale flex min-h-[46px] flex-1 items-center justify-center gap-1.5 rounded-2xl border border-sky-200 bg-sky-50 px-3 text-sm font-bold text-sky-800 hover:bg-sky-100"
                      >
                        <MessageSquareText className="h-4 w-4" />
                        <span>SMS রিমাইন্ডার</span>
                      </button>
                    )}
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
                        className="tap-scale flex min-h-[46px] flex-1 items-center justify-center gap-1.5 rounded-2xl border border-rose-200 bg-rose-50 px-3 text-sm font-bold text-rose-700"
                      >
                        <Ban className="h-4 w-4" />
                        <span>বকেয়া বাতিল</span>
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
    </div>
  );
}
