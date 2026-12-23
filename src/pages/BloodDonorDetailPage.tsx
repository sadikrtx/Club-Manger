import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  Calendar,
  Droplets,
  Lock,
  MapPin,
  Pencil,
  Phone,
  Plus,
} from 'lucide-react';
import { useSocial } from '../context/SocialContext';
import { getSaveErrorMessage } from '../lib/errors';
import { formatDateBnEn } from '../lib/finance';
import { getDonorEligibility } from '../types/social';
import { DonorFormSheet, RecordDonationSheet } from '../components/SocialFormSheets';
import { Toast, type ToastMessage } from '../components/Toast';

export function BloodDonorDetailPage() {
  const { donorId } = useParams<{ donorId: string }>();
  const {
    donors,
    donations,
    donorNoteMap,
    canEditSocial,
    isCommittee,
    getDonorStats,
    toggleDonorWilling,
    canToggleWillingForDonor,
    canRecordDonationForDonor,
  } = useSocial();

  const [editOpen, setEditOpen] = useState(false);
  const [recordOpen, setRecordOpen] = useState(false);
  const [toggling, setToggling] = useState(false);
  const [toast, setToast] = useState<ToastMessage | null>(null);

  const showToast = (type: 'success' | 'error', text: string) => {
    setToast({ id: Date.now(), type, text });
  };

  const donor = donors.find((d) => d.id === donorId);
  if (!donor) {
    return (
      <div className="space-y-4 pb-6">
        <Link
          to="/social"
          className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl px-2 text-[14px] font-bold text-rose-800"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>রক্তদাতা তালিকায় ফিরুন</span>
        </Link>
        <div className="rounded-[22px] border border-[#10231C]/8 bg-white/95 p-6 text-center shadow-sm">
          <p className="text-[15px] font-bold text-[#10231C]">রক্তদাতা পাওয়া যায়নি</p>
        </div>
      </div>
    );
  }

  const stats = getDonorStats(donor);
  const eligibility = getDonorEligibility(stats.lastDonationDate);
  const donorDonations = donations.filter((dn) => dn.donorId === donor.id);
  const committeeNote = isCommittee ? donorNoteMap[donor.id] || '' : '';
  const canToggle = canToggleWillingForDonor(donor);
  const canRecord = canRecordDonationForDonor(donor);

  const handleToggleWilling = async () => {
    setToggling(true);
    try {
      await toggleDonorWilling(donor, !donor.willingToDonate);
      showToast(
        'success',
        !donor.willingToDonate
          ? 'এখন রক্ত দিতে ইচ্ছুক হিসেবে দেখানো হবে।'
          : 'রক্তদানের ইচ্ছা সাময়িকভাবে বন্ধ করা হয়েছে।',
      );
    } catch (err) {
      showToast('error', getSaveErrorMessage(err));
    } finally {
      setToggling(false);
    }
  };

  return (
    <div className="space-y-4 pb-6">
      <Toast toast={toast} onDismiss={() => setToast(null)} />

      <div className="flex items-center justify-between gap-2">
        <Link
          to="/social"
          className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl px-2 text-[14px] font-bold text-rose-800"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>ফিরে যান</span>
        </Link>
        {canEditSocial && (
          <button
            type="button"
            onClick={() => setEditOpen(true)}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-rose-200 bg-white px-3.5 text-[13px] font-bold text-rose-800 shadow-sm"
          >
            <Pencil className="h-4 w-4" />
            <span>সম্পাদনা</span>
          </button>
        )}
      </div>

      {/* Main Profile Card */}
      <section className="rounded-[24px] border border-rose-200/80 bg-white/95 p-5 shadow-sm">
        <div className="flex items-center gap-4">
          <span className="flex h-18 w-18 shrink-0 items-center justify-center rounded-full bg-rose-600 text-[22px] font-bold text-white shadow-md">
            {donor.bloodGroup}
          </span>
          <div className="min-w-0 flex-1">
            <h2 className="break-words text-[20px] font-bold leading-snug text-[#10231C]">
              {donor.name}
            </h2>
            <div className="mt-1 flex flex-wrap items-center gap-1.5">
              <span className="rounded-lg bg-rose-100 px-2 py-0.5 text-[11px] font-bold text-rose-800">
                {donor.isMember ? 'ক্লাবের সদস্য' : 'বাইরের দাতা'}
              </span>
              {donor.willingToDonate ? (
                <span
                  className={`rounded-lg px-2 py-0.5 text-[11px] font-bold ${
                    eligibility.eligible
                      ? 'bg-emerald-100 text-emerald-800'
                      : 'bg-amber-100 text-amber-800'
                  }`}
                >
                  {eligibility.shortLabel}
                </span>
              ) : (
                <span className="rounded-lg bg-slate-200 px-2 py-0.5 text-[11px] font-bold text-slate-700">
                  এখন ইচ্ছুক নন
                </span>
              )}
            </div>
          </div>
        </div>

        <div className="mt-4 space-y-2 text-[14px] text-[#10231C]">
          <p className="flex items-center gap-2">
            <Phone className="h-4 w-4 text-rose-600" />
            <span className="font-semibold">{donor.mobile}</span>
          </p>
          {donor.area && (
            <p className="flex items-center gap-2">
              <MapPin className="h-4 w-4 text-rose-600" />
              <span>{donor.area}</span>
            </p>
          )}
          <p className="text-[12px] text-[#5B7068]">
            এটি আনুমানিক হিসাব — রক্তদাতার নিজের কথাই চূড়ান্ত।
          </p>
        </div>

        <div className="mt-4 grid grid-cols-2 gap-2.5">
          <div className="rounded-2xl bg-rose-50 px-3.5 py-2.5">
            <p className="text-[11px] text-[#5B7068]">মোট রক্তদান</p>
            <p className="text-[20px] font-bold text-rose-700">{stats.count} বার</p>
          </div>
          <div className="rounded-2xl bg-rose-50 px-3.5 py-2.5">
            <p className="text-[11px] text-[#5B7068]">শেষ রক্তদান</p>
            <p className="text-[15px] font-bold text-[#10231C]">
              {stats.lastDonationDate ? formatDateBnEn(stats.lastDonationDate) : 'তথ্য নেই'}
            </p>
          </div>
        </div>

        <div className="mt-4 space-y-2.5">
          <a
            href={`tel:${donor.mobile}`}
            className="flex min-h-[50px] w-full items-center justify-center gap-2 rounded-2xl bg-rose-600 px-5 text-[15px] font-bold text-white shadow-sm"
          >
            <Phone className="h-5 w-5" />
            <span>কল করুন</span>
          </a>

          {canRecord && (
            <button
              type="button"
              onClick={() => setRecordOpen(true)}
              className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-2xl border border-rose-300 bg-rose-50 px-4 text-[14px] font-bold text-rose-800"
            >
              <Plus className="h-4 w-4" />
              <span>রক্ত দিলেন</span>
            </button>
          )}

          {canToggle && (
            <button
              type="button"
              disabled={toggling}
              onClick={handleToggleWilling}
              className="flex min-h-[48px] w-full items-center justify-between rounded-2xl border border-[#10231C]/12 bg-white px-4 text-[14px] font-semibold text-[#10231C] disabled:opacity-60"
            >
              <span>রক্ত দিতে ইচ্ছুক</span>
              <span
                className={`rounded-lg px-2.5 py-1 text-[12px] font-bold ${
                  donor.willingToDonate
                    ? 'bg-emerald-100 text-emerald-800'
                    : 'bg-slate-200 text-slate-700'
                }`}
              >
                {donor.willingToDonate ? 'হ্যাঁ' : 'না'}
              </span>
            </button>
          )}
        </div>
      </section>

      {/* Committee-only note */}
      {isCommittee && committeeNote && (
        <section className="rounded-[22px] border border-amber-200 bg-amber-50/90 p-4 shadow-sm">
          <p className="flex items-center gap-1.5 text-[13px] font-bold text-amber-900">
            <Lock className="h-4 w-4" />
            <span>কমিটি নোট (শুধু কমিটি দেখে)</span>
          </p>
          <p className="mt-1.5 whitespace-pre-wrap text-[14px] text-[#10231C]">{committeeNote}</p>
        </section>
      )}

      {/* Donation History */}
      <section className="space-y-2.5 rounded-[22px] border border-[#10231C]/8 bg-white/95 p-4 shadow-sm">
        <h3 className="flex items-center gap-1.5 text-[15px] font-bold text-[#10231C]">
          <Droplets className="h-4 w-4 text-rose-600" />
          <span>রক্তদানের ইতিহাস ({donorDonations.length})</span>
        </h3>

        {donorDonations.length === 0 ? (
          <p className="py-4 text-center text-[13px] text-[#5B7068]">
            এখনো কোনো রক্তদান রেকর্ড করা হয়নি।
          </p>
        ) : (
          <div className="space-y-2">
            {donorDonations.map((dn) => (
              <div
                key={dn.id}
                className="flex items-start justify-between gap-3 rounded-2xl border border-[#10231C]/8 bg-rose-50/40 px-3.5 py-3"
              >
                <div className="min-w-0">
                  <p className="flex items-center gap-1.5 text-[14px] font-bold text-[#10231C]">
                    <Calendar className="h-3.5 w-3.5 text-rose-600" />
                    <span>{formatDateBnEn(dn.date)}</span>
                  </p>
                  {dn.placeOrFor && (
                    <p className="mt-0.5 text-[13px] text-[#5B7068]">{dn.placeOrFor}</p>
                  )}
                </div>
                <span className="shrink-0 rounded-lg bg-rose-600 px-2 py-0.5 text-[11px] font-bold text-white">
                  {dn.bloodGroup}
                </span>
              </div>
            ))}
          </div>
        )}
      </section>

      <DonorFormSheet
        open={editOpen}
        onClose={() => setEditOpen(false)}
        editingDonor={donor}
        onSaved={(msg) => showToast('success', msg)}
      />
      <RecordDonationSheet
        open={recordOpen}
        onClose={() => setRecordOpen(false)}
        donor={donor}
        onSaved={(msg) => showToast('success', msg)}
      />
    </div>
  );
}
