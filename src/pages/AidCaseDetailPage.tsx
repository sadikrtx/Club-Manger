import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  Banknote,
  Calendar,
  CheckCircle2,
  Clock,
  HandCoins,
  HandHeart,
  Lock,
  MapPin,
  Pencil,
  Phone,
  Plus,
  ShieldCheck,
  UserCheck,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useRoleView } from '../context/RoleViewContext';
import { useFinance } from '../context/FinanceContext';
import { useSocial } from '../context/SocialContext';
import { formatDateBnEn, formatMoney } from '../lib/finance';
import { toBanglaDigits } from '../lib/format';
import { ClubRole } from '../types/club';
import {
  EXPENSE_REQUEST_STATUS_META,
  MoneyEntryType,
  type ExpenseRequestRecord,
  type MoneyEntryRecord,
} from '../types/finance';
import {
  AID_CASE_STATUS_META,
  AID_CASE_TYPE_META,
  AidCaseStatus,
  getDaysLeftInfo,
  parseAidCaseMeta,
} from '../types/social';
import {
  AidCaseFormSheet,
  CloseAidCaseSheet,
  HelpDonateSheet,
} from '../components/SocialFormSheets';
import { EntryFormSheet } from '../components/EntryFormSheet';
import { EntryDetailSheet } from '../components/EntryDetailSheet';
import {
  ExpenseRequestDetailSheet,
  ExpenseRequestFormSheet,
} from '../components/ExpenseRequestModals';
import { Toast, type ToastMessage } from '../components/Toast';

export function AidCaseDetailPage() {
  const { caseId } = useParams<{ caseId: string }>();
  const { profile } = useAuth();
  const { effectiveRole } = useRoleView();
  const { canManageFinance, isPresident, getFundName } = useFinance();
  const {
    aidCases,
    aidCasePrivateMap,
    aidCasePhotoMap,
    canEditSocial,
    isCommittee,
    getAidCaseMoneySummary,
    getLinkedCampaignForAidCase,
  } = useSocial();

  const [editOpen, setEditOpen] = useState(false);
  const [closeOpen, setCloseOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const [entrySheetOpen, setEntrySheetOpen] = useState(false);
  const [entryInitialType, setEntryInitialType] = useState<MoneyEntryType>(
    MoneyEntryType.DONATION,
  );
  const [editingEntry, setEditingEntry] = useState<MoneyEntryRecord | null>(null);
  const [editingReceiptUrl, setEditingReceiptUrl] = useState<string | null>(null);
  const [selectedEntry, setSelectedEntry] = useState<MoneyEntryRecord | null>(null);
  const [reqFormOpen, setReqFormOpen] = useState(false);
  const [resubmitFrom, setResubmitFrom] = useState<ExpenseRequestRecord | null>(null);
  const [selectedReq, setSelectedReq] = useState<ExpenseRequestRecord | null>(null);
  const [toast, setToast] = useState<ToastMessage | null>(null);

  const showToast = (type: 'success' | 'error', text: string) => {
    setToast({ id: Date.now(), type, text });
  };

  const aidCase = aidCases.find((c) => c.id === caseId);
  if (!aidCase) {
    return (
      <div className="space-y-4 pb-6">
        <Link
          to="/social/aid"
          className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl px-2 text-[14px] font-bold text-amber-800"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>সাহায্যের তালিকায় ফিরুন</span>
        </Link>
        <div className="rounded-[22px] border border-[#10231C]/8 bg-white/95 p-6 text-center shadow-sm">
          <p className="text-[15px] font-bold text-[#10231C]">সাহায্যের কেস পাওয়া যায়নি</p>
        </div>
      </div>
    );
  }

  const money = getAidCaseMoneySummary(aidCase.id);
  const meta = parseAidCaseMeta(aidCase.description);
  const daysLeft = aidCase.status === AidCaseStatus.OPEN ? getDaysLeftInfo(meta.deadline) : null;
  const linkedCampaign = getLinkedCampaignForAidCase(aidCase);
  const typeMeta = AID_CASE_TYPE_META[aidCase.type];
  const statusMeta = AID_CASE_STATUS_META[aidCase.status];
  const priv = isCommittee ? aidCasePrivateMap[aidCase.id] : null;
  const photoUrl = aidCase.hasPhoto ? aidCasePhotoMap[aidCase.id] || null : null;
  const canDirectFinance = canManageFinance || isPresident;
  const role = effectiveRole;
  const canLaunchCampaign = role === ClubRole.PRESIDENT || role === ClubRole.CASHIER;
  const campaignUrl = `/fundraising?fromAidCase=${aidCase.id}&title=${encodeURIComponent(
    aidCase.publicTitle,
  )}&target=${aidCase.targetAmount || 10000}&fundId=${aidCase.fundId || 'social'}&deadline=${
    meta.deadline || ''
  }`;

  return (
    <div className="space-y-4 pb-6">
      <Toast toast={toast} onDismiss={() => setToast(null)} />

      <div className="flex items-center justify-between gap-2">
        <Link
          to="/social/aid"
          className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl px-2 text-[14px] font-bold text-amber-800"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>ফিরে যান</span>
        </Link>
        {canEditSocial && (
          <button
            type="button"
            onClick={() => setEditOpen(true)}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-amber-200 bg-white px-3.5 text-[13px] font-bold text-amber-900 shadow-sm hover:bg-amber-50"
          >
            <Pencil className="h-4 w-4" />
            <span>সম্পাদনা</span>
          </button>
        )}
      </div>

      {/* Header Card */}
      <section className="overflow-hidden rounded-[24px] border border-amber-200/80 bg-white shadow-sm">
        {photoUrl && (
          <img
            src={photoUrl}
            alt={aidCase.publicTitle}
            className="max-h-60 w-full object-cover"
          />
        )}
        <div className="p-4">
          <div className="flex flex-wrap items-center gap-1.5">
            <span
              className={`rounded-lg px-2 py-0.5 text-[11px] font-bold ${typeMeta.badgeBg} ${typeMeta.badgeText}`}
            >
              {typeMeta.label}
            </span>
            <span
              className={`rounded-lg px-2 py-0.5 text-[11px] font-bold ${statusMeta.badgeBg} ${statusMeta.badgeText}`}
            >
              {statusMeta.label}
            </span>
            {aidCase.isPrivate && (
              <span className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-2 py-0.5 text-[11px] font-bold text-slate-700">
                <ShieldCheck className="h-3 w-3" />
                গোপনীয়তা সংরক্ষিত
              </span>
            )}
            {daysLeft && (
              <span
                className={`inline-flex items-center gap-1 rounded-lg px-2 py-0.5 text-[11px] font-bold ${
                  daysLeft.urgent ? 'bg-rose-50 text-rose-700' : 'bg-amber-50 text-amber-800'
                }`}
              >
                <Clock className="h-3 w-3" />
                {daysLeft.label}
              </span>
            )}
            {money.targetReached && (
              <span className="rounded-lg bg-emerald-600 px-2 py-0.5 text-[11px] font-bold text-white">
                লক্ষ্য পূরণ হয়েছে
              </span>
            )}
          </div>

          <h2 className="mt-2 break-words text-[20px] font-bold leading-snug text-[#10231C]">
            {aidCase.publicTitle}
          </h2>
          <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[12px] text-[#5B7068]">
            <span>তহবিল: {getFundName(aidCase.fundId || 'social')}</span>
            {meta.deadline && <span>সময়সীমা: {formatDateBnEn(meta.deadline)}</span>}
            {meta.assigneeName && (
              <span className="inline-flex items-center gap-1">
                <UserCheck className="h-3.5 w-3.5 text-amber-700" />
                দায়িত্বপ্রাপ্ত: {meta.assigneeName}
              </span>
            )}
            {meta.verifierName && <span>যাচাইকারী: {meta.verifierName}</span>}
          </div>

          {meta.description && (
            <p className="mt-3 whitespace-pre-wrap text-[14px] leading-relaxed text-[#10231C]/90">
              {meta.description}
            </p>
          )}

          {/* Emerald progress bar */}
          <div className="mt-4">
            <div className="mb-1.5 flex items-center justify-between text-[13px] font-bold">
              <span className="text-emerald-700">
                {formatMoney(money.collected)} সংগ্রহ
              </span>
              <span className="text-[#5B7068]">
                {aidCase.targetAmount > 0
                  ? `/ ${formatMoney(aidCase.targetAmount)}`
                  : 'লক্ষ্য নির্ধারিত নয়'}
              </span>
            </div>
            <div className="h-3 w-full overflow-hidden rounded-full bg-emerald-100">
              <div
                className="h-full rounded-full bg-emerald-500 transition-all"
                style={{
                  width: `${
                    aidCase.targetAmount > 0
                      ? money.progressPct
                      : money.collected > 0
                        ? 100
                        : 0
                  }%`,
                }}
              />
            </div>
          </div>

          {/* 4-box summary */}
          <div className="mt-4 grid grid-cols-2 gap-2">
            <div className="rounded-2xl bg-[#10231C]/5 px-3 py-2.5">
              <p className="text-[11px] text-[#5B7068]">লক্ষ্য</p>
              <p className="text-[15px] font-bold text-[#10231C]">
                {aidCase.targetAmount > 0 ? formatMoney(aidCase.targetAmount) : '—'}
              </p>
            </div>
            <div className="rounded-2xl bg-emerald-50 px-3 py-2.5">
              <p className="text-[11px] text-emerald-700">সংগ্রহ</p>
              <p className="text-[15px] font-bold text-emerald-800">
                {formatMoney(money.collected)}
              </p>
            </div>
            <div className="rounded-2xl bg-amber-50 px-3 py-2.5">
              <p className="text-[11px] text-amber-800">দেওয়া হয়েছে</p>
              <p className="text-[15px] font-bold text-amber-900">
                {formatMoney(money.given)}
              </p>
            </div>
            <div className="rounded-2xl bg-emerald-50 px-3 py-2.5">
              <p className="text-[11px] text-emerald-700">বাকি আছে</p>
              <p className="text-[15px] font-bold text-emerald-900">
                {formatMoney(money.remaining)}
              </p>
            </div>
          </div>

          {/* Main actions */}
          <div className="mt-4 space-y-2">
            {aidCase.status === AidCaseStatus.OPEN && (
              <button
                type="button"
                onClick={() => setHelpOpen(true)}
                className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-2xl bg-amber-600 px-5 text-[15px] font-bold text-white shadow-sm hover:bg-amber-700"
              >
                <HandHeart className="h-5 w-5" />
                <span>সাহায্য করতে চাই</span>
              </button>
            )}

            {linkedCampaign ? (
              <Link
                to="/fundraising"
                className="flex min-h-[46px] w-full items-center justify-center gap-2 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 text-[14px] font-bold text-[#065F46] hover:bg-emerald-100"
              >
                <HandCoins className="h-4 w-4" />
                <span>যুক্ত তহবিল সংগ্রহ ক্যাম্পেইন দেখুন →</span>
              </Link>
            ) : (
              canLaunchCampaign &&
              aidCase.status === AidCaseStatus.OPEN && (
                <Link
                  to={campaignUrl}
                  className="flex min-h-[46px] w-full items-center justify-center gap-2 rounded-2xl border border-amber-300 bg-amber-50 px-4 text-[14px] font-bold text-amber-900 hover:bg-amber-100"
                >
                  <Plus className="h-4 w-4" />
                  <span>তহবিল সংগ্রহ শুরু করুন</span>
                </Link>
              )
            )}

            {canDirectFinance && (
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setEditingEntry(null);
                    setEditingReceiptUrl(null);
                    setEntryInitialType(MoneyEntryType.DONATION);
                    setEntrySheetOpen(true);
                  }}
                  className="flex min-h-[46px] items-center justify-center gap-1.5 rounded-2xl bg-[#059669] px-3 text-[13px] font-bold text-white"
                >
                  <Plus className="h-4 w-4" />
                  <span>অনুদান নিন</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setEditingEntry(null);
                    setEditingReceiptUrl(null);
                    setEntryInitialType(MoneyEntryType.EXPENSE);
                    setEntrySheetOpen(true);
                  }}
                  className="flex min-h-[46px] items-center justify-center gap-1.5 rounded-2xl border border-amber-300 bg-amber-50 px-3 text-[13px] font-bold text-amber-900"
                >
                  <Banknote className="h-4 w-4" />
                  <span>টাকা দিন</span>
                </button>
              </div>
            )}

            {isCommittee && !canDirectFinance && (
              <button
                type="button"
                onClick={() => {
                  setResubmitFrom(null);
                  setReqFormOpen(true);
                }}
                className="flex min-h-[46px] w-full items-center justify-center gap-1.5 rounded-2xl border border-amber-300 bg-amber-50 px-4 text-[14px] font-bold text-amber-900"
              >
                <Banknote className="h-4 w-4" />
                <span>খরচের আবেদন</span>
              </button>
            )}

            {canEditSocial && aidCase.status === AidCaseStatus.OPEN && (
              <button
                type="button"
                onClick={() => setCloseOpen(true)}
                className="flex min-h-[48px] w-full items-center justify-center gap-1.5 rounded-2xl border border-emerald-300 bg-emerald-50 px-4 text-[14px] font-bold text-emerald-800"
              >
                <CheckCircle2 className="h-4 w-4" />
                <span>সম্পন্ন / বন্ধ করুন</span>
              </button>
            )}
          </div>
        </div>
      </section>

      {/* Closing Summary (when completed/closed) */}
      {aidCase.status !== AidCaseStatus.OPEN && (
        <section className="rounded-[22px] border border-emerald-200 bg-emerald-50/90 p-4 shadow-sm">
          <h3 className="flex items-center gap-1.5 text-[14px] font-bold text-emerald-900">
            <CheckCircle2 className="h-4 w-4" />
            <span>{aidCase.status === AidCaseStatus.COMPLETED ? 'সম্পন্ন বিবরণ' : 'বন্ধের বিবরণ'}</span>
          </h3>
          <div className="mt-2 space-y-1 text-[13px] text-[#10231C]">
            {aidCase.closingDate && (
              <p className="flex items-center gap-1.5">
                <Calendar className="h-3.5 w-3.5 text-emerald-700" />
                <span>তারিখ: {formatDateBnEn(aidCase.closingDate)}</span>
              </p>
            )}
            <p>
              মোট দেওয়া হয়েছে:{' '}
              <span className="font-bold">
                {formatMoney(aidCase.closingAmountGiven || money.given)}
              </span>
            </p>
            {aidCase.closingNote && (
              <p className="mt-1 whitespace-pre-wrap text-[#10231C]/90">{aidCase.closingNote}</p>
            )}
          </div>
        </section>
      )}

      {/* Committee-only Private Details */}
      {isCommittee && priv && (
        <section className="space-y-2 rounded-[22px] border border-amber-200 bg-amber-50/90 p-4 shadow-sm">
          <h3 className="flex items-center gap-1.5 text-[14px] font-bold text-amber-900">
            <Lock className="h-4 w-4" />
            <span>ব্যক্তিগত তথ্য (শুধু কমিটি দেখবে)</span>
          </h3>
          <div className="space-y-1.5 text-[14px] text-[#10231C]">
            {priv.recipientName && (
              <p>
                <span className="text-[#5B7068]">আসল নাম: </span>
                <span className="font-bold">{priv.recipientName}</span>
              </p>
            )}
            {priv.contactPhone && (
              <div className="flex items-center justify-between gap-2 pt-1">
                <span className="text-[14px] font-semibold">{priv.contactPhone}</span>
                <a
                  href={`tel:${priv.contactPhone}`}
                  className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-amber-600 px-3.5 text-[13px] font-bold text-white"
                >
                  <Phone className="h-4 w-4" />
                  <span>কল</span>
                </a>
              </div>
            )}
            {priv.address && (
              <p className="flex items-start gap-1.5">
                <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
                <span>{priv.address}</span>
              </p>
            )}
            {priv.privateDetails && (
              <p className="whitespace-pre-wrap text-[13px] text-[#10231C]/90">
                {priv.privateDetails}
              </p>
            )}
          </div>
        </section>
      )}

      {/* Donor List */}
      <section className="space-y-2.5 rounded-[22px] border border-[#10231C]/8 bg-white/95 p-4 shadow-sm">
        <h3 className="text-[15px] font-bold text-[#10231C]">
          যাঁরা অনুদান দিয়েছেন ({toBanglaDigits(money.donations.length + money.otherIncomes.length)})
        </h3>
        {money.donations.length === 0 && money.otherIncomes.length === 0 ? (
          <p className="py-3 text-center text-[13px] text-[#5B7068]">
            এখনো কোনো অনুদান এন্ট্রি হয়নি।
          </p>
        ) : (
          <div className="space-y-2">
            {[...money.donations, ...money.otherIncomes].map((entry) => {
              const displayName =
                entry.donorAnonymous && !isCommittee
                  ? 'নাম প্রকাশে অনিচ্ছুক'
                  : entry.personName || 'দাতা';
              return (
                <button
                  key={entry.id}
                  type="button"
                  onClick={() => setSelectedEntry(entry)}
                  className="flex w-full items-center justify-between gap-3 rounded-2xl border border-[#10231C]/8 bg-emerald-50/40 px-3.5 py-3 text-left"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <p className="truncate text-[14px] font-bold text-[#10231C]">
                        {displayName}
                      </p>
                      {entry.donorAnonymous && isCommittee && (
                        <span className="rounded bg-slate-200 px-1.5 py-0.5 text-[10px] font-bold text-slate-700">
                          নাম গোপন
                        </span>
                      )}
                    </div>
                    <p className="text-[12px] text-[#5B7068]">
                      {formatDateBnEn(entry.date)}
                      {entry.note ? ` · ${entry.note}` : ''}
                    </p>
                  </div>
                  <span className="shrink-0 text-[15px] font-bold text-emerald-700">
                    +{formatMoney(entry.amount)}
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </section>

      {/* Payout / Expense List */}
      <section className="space-y-2.5 rounded-[22px] border border-[#10231C]/8 bg-white/95 p-4 shadow-sm">
        <h3 className="text-[15px] font-bold text-[#10231C]">
          টাকা দেওয়ার হিসাব ({toBanglaDigits(money.expenses.length)})
        </h3>
        {money.expenses.length === 0 ? (
          <p className="py-3 text-center text-[13px] text-[#5B7068]">
            এখনো কোনো খরচ এন্ট্রি হয়নি।
          </p>
        ) : (
          <div className="space-y-2">
            {money.expenses.map((entry) => (
              <button
                key={entry.id}
                type="button"
                onClick={() => setSelectedEntry(entry)}
                className="flex w-full items-center justify-between gap-3 rounded-2xl border border-[#10231C]/8 bg-rose-50/40 px-3.5 py-3 text-left"
              >
                <div className="min-w-0">
                  <p className="truncate text-[14px] font-bold text-[#10231C]">
                    {entry.category || 'সাহায্য প্রদান'}
                  </p>
                  <p className="text-[12px] text-[#5B7068]">
                    {formatDateBnEn(entry.date)}
                    {entry.note ? ` · ${entry.note}` : ''}
                  </p>
                </div>
                <span className="shrink-0 text-[15px] font-bold text-rose-700">
                  -{formatMoney(entry.amount)}
                </span>
              </button>
            ))}
          </div>
        )}
      </section>

      {/* Pending Approvals (NOT counted until paid) */}
      {money.pendingRequests.length > 0 && (
        <section className="space-y-2.5 rounded-[22px] border border-amber-200 bg-amber-50/80 p-4 shadow-sm">
          <h3 className="flex items-center gap-1.5 text-[14px] font-bold text-amber-900">
            <Clock className="h-4 w-4" />
            <span>অনুমোদনের অপেক্ষায় ({toBanglaDigits(money.pendingRequests.length)})</span>
          </h3>
          <p className="text-[12px] text-amber-800">
            পরিশোধ না হওয়া পর্যন্ত এগুলো উপরের হিসাবে যোগ করা হয়নি।
          </p>
          <div className="space-y-2">
            {money.pendingRequests.map((req) => {
              const sm = EXPENSE_REQUEST_STATUS_META[req.status];
              return (
                <button
                  key={req.id}
                  type="button"
                  onClick={() => setSelectedReq(req)}
                  className="flex w-full items-center justify-between gap-3 rounded-2xl bg-white px-3.5 py-3 text-left shadow-sm"
                >
                  <div className="min-w-0">
                    <p className="truncate text-[14px] font-bold text-[#10231C]">
                      {req.reason || req.category}
                    </p>
                    <span
                      className={`mt-0.5 inline-block rounded px-1.5 py-0.5 text-[10px] font-bold ${sm.badgeBg} ${sm.badgeText}`}
                    >
                      {sm.label}
                    </span>
                  </div>
                  <span className="shrink-0 text-[14px] font-bold text-[#10231C]">
                    {formatMoney(req.amount)}
                  </span>
                </button>
              );
            })}
          </div>
        </section>
      )}

      {/* Sheets */}
      <AidCaseFormSheet
        open={editOpen}
        onClose={() => setEditOpen(false)}
        editingCase={aidCase}
        onSaved={(msg) => showToast('success', msg)}
      />
      <CloseAidCaseSheet
        open={closeOpen}
        onClose={() => setCloseOpen(false)}
        aidCase={aidCase}
        defaultGiven={money.given}
        onSaved={(msg) => showToast('success', msg)}
      />
      <HelpDonateSheet
        open={helpOpen}
        onClose={() => setHelpOpen(false)}
        aidCase={aidCase}
        onCopied={(msg) => showToast('success', msg)}
      />
      <EntryFormSheet
        open={entrySheetOpen}
        onClose={() => {
          setEntrySheetOpen(false);
          setEditingEntry(null);
          setEditingReceiptUrl(null);
        }}
        initialType={entryInitialType}
        editingEntry={editingEntry}
        initialReceiptUrl={editingReceiptUrl}
        defaultFundId={aidCase.fundId || 'social'}
        presetAidCaseId={aidCase.id}
        presetAidCaseTitle={aidCase.publicTitle}
        onSaved={(msg) => showToast('success', msg)}
      />
      <EntryDetailSheet
        entry={selectedEntry}
        open={Boolean(selectedEntry)}
        onClose={() => setSelectedEntry(null)}
        onEdit={(entry, receiptUrl) => {
          setSelectedEntry(null);
          setEditingEntry(entry);
          setEditingReceiptUrl(receiptUrl);
          setEntryInitialType(entry.type);
          setEntrySheetOpen(true);
        }}
        onToast={showToast}
      />
      <ExpenseRequestFormSheet
        open={reqFormOpen}
        onClose={() => {
          setReqFormOpen(false);
          setResubmitFrom(null);
        }}
        resubmitFrom={resubmitFrom}
        defaultFundId={aidCase.fundId || 'social'}
        presetAidCaseId={aidCase.id}
        presetAidCaseTitle={aidCase.publicTitle}
        onSaved={(msg) => showToast('success', msg)}
      />
      <ExpenseRequestDetailSheet
        request={selectedReq}
        open={Boolean(selectedReq)}
        onClose={() => setSelectedReq(null)}
        onResubmit={(req) => {
          setSelectedReq(null);
          setResubmitFrom(req);
          setReqFormOpen(true);
        }}
        onToast={showToast}
      />
    </div>
  );
}
