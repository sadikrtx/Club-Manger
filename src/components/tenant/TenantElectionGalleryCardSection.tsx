import { useEffect, useState, type ChangeEvent, type FormEvent } from 'react';
import QRCode from 'qrcode';
import {
  Archive,
  Check,
  History,
  IdCard,
  ImagePlus,
  Plus,
  Printer,
  QrCode,
  Search,
  Trophy,
  Vote,
} from 'lucide-react';
import { collection, doc, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';
import { BrandMark } from '../BrandMark';
import { TurnoutProgressRing } from '../elections/ElectionVisuals';
import { deriveClubMonogram } from '../../lib/clubBranding';
import { compressImageToDataUrl } from '../../lib/clubTheme';
import { db } from '../../lib/firebase';
import { toBanglaDigits } from '../../lib/format';
import { getTodayIso } from '../../lib/members';
import { ROLE_META } from '../../lib/roles';
import { ClubRole, type UserProfile } from '../../types/club';
import type { TenantMember } from '../../types/platform';
import type {
  TenantElectionOrPoll,
  TenantGalleryItem,
  TenantSectionSharedProps,
} from './tenantTypes';

interface Props extends TenantSectionSharedProps {
  mode: 'elections' | 'polls' | 'gallery' | 'card';
  elections: TenantElectionOrPoll[];
  gallery: TenantGalleryItem[];
  myMember: TenantMember | null;
  profile: UserProfile | null;
}

export function TenantElectionGalleryCardSection({
  mode,
  club,
  uid,
  userName,
  userRole,
  isReadOnly,
  accessCan,
  members,
  elections,
  gallery,
  myMember,
  profile,
  showNotice,
}: Props) {
  const canManage = accessCan
    ? accessCan.create || accessCan.edit || accessCan.delete
    : userRole === ClubRole.PRESIDENT || userRole === ClubRole.GENERAL_SECRETARY;

  // Election / Poll create state
  const [epKind, setEpKind] = useState<'poll' | 'election'>(mode === 'elections' ? 'election' : 'poll');
  const [epTitle, setEpTitle] = useState('');
  const [epDesc, setEpDesc] = useState('');
  const [epEndDate, setEpEndDate] = useState(getTodayIso());
  const [epOptionsText, setEpOptionsText] = useState('');
  const [epBusy, setEpBusy] = useState(false);

  useEffect(() => {
    if (mode === 'elections') setEpKind('election');
    if (mode === 'polls') setEpKind('poll');
  }, [mode]);

  // Gallery upload state
  const [galKind, setGalKind] = useState<'photo' | 'history'>('photo');
  const [galAlbum, setGalAlbum] = useState('সাধারণ অ্যালবাম');
  const [galCaption, setGalCaption] = useState('');
  const [galYear, setGalYear] = useState(String(new Date().getFullYear()));
  const [galPhotoUrl, setGalPhotoUrl] = useState('');
  const [galBusy, setGalBusy] = useState(false);

  // Card QR & Verifier
  const [cardQrUrl, setCardQrUrl] = useState('');
  const [verifyQuery, setVerifyQuery] = useState('');

  useEffect(() => {
    if (mode !== 'card') return;
    let alive = true;
    const payload = `${window.location.origin}/c/${club.slug}?member=${encodeURIComponent(
      myMember?.memberNumber || uid,
    )}`;
    QRCode.toDataURL(payload, {
      width: 300,
      margin: 1,
      color: { dark: '#064E3B', light: '#FFFFFF' },
    })
      .then((url) => {
        if (alive) setCardQrUrl(url);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [mode, club.slug, myMember?.memberNumber, uid]);

  const handleCreatePollOrElection = async (e: FormEvent) => {
    e.preventDefault();
    if (!canManage || isReadOnly || !epTitle.trim()) return;
    const lines = epOptionsText
      .split('\n')
      .map((s) => s.trim())
      .filter(Boolean);
    if (lines.length < 2) {
      showNotice('error', 'প্রতি লাইনে কমপক্ষে ২টি অপশন / প্রার্থী লিখুন।');
      return;
    }
    setEpBusy(true);
    try {
      const ref = doc(collection(db, 'clubs', club.id, epKind === 'election' ? 'elections' : 'polls'));
      await setDoc(ref, {
        id: ref.id,
        clubId: club.id,
        kind: epKind,
        title: epTitle.trim().slice(0, 160),
        description: epDesc.trim().slice(0, 1000),
        endDate: epEndDate || getTodayIso(),
        status: 'open',
        options: lines.slice(0, 10).map((label, idx) => ({ id: `opt_${idx + 1}`, label })),
        votes: {},
        createdBy: uid,
        createdByName: userName,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setEpTitle('');
      setEpDesc('');
      setEpOptionsText('');
      showNotice('success', epKind === 'election' ? 'নির্বাচন চালু হয়েছে।' : 'পোল / জরিপ চালু হয়েছে।');
    } catch {
      showNotice('error', 'তৈরি করা যায়নি।');
    } finally {
      setEpBusy(false);
    }
  };

  const handleVote = async (ep: TenantElectionOrPoll, optionId: string) => {
    if (isReadOnly || ep.status !== 'open') return;
    const colName = ep.kind === 'election' ? 'elections' : 'polls';
    try {
      await updateDoc(doc(db, 'clubs', club.id, colName, ep.id), {
        votes: { ...(ep.votes || {}), [uid]: optionId },
        updatedAt: serverTimestamp(),
      });
      showNotice('success', 'আপনার ভোট সংরক্ষিত হয়েছে!');
    } catch {
      showNotice('error', 'ভোট দেওয়া যায়নি।');
    }
  };

  const handleGalleryFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const compressed = await compressImageToDataUrl(file, 960, 165000);
      setGalPhotoUrl(compressed);
    } catch (err) {
      showNotice('error', err instanceof Error ? err.message : 'ছবি প্রক্রিয়া করা যায়নি।');
    }
  };

  const handleUploadGallery = async (e: FormEvent) => {
    e.preventDefault();
    if (isReadOnly) return;
    if (galKind === 'photo' && !galPhotoUrl) {
      showNotice('error', 'একটি ছবি নির্বাচন করুন।');
      return;
    }
    if (!galCaption.trim()) {
      showNotice('error', 'শিরোনাম বা বিবরণ লিখুন।');
      return;
    }
    setGalBusy(true);
    try {
      const ref = doc(collection(db, 'clubs', club.id, 'gallery'));
      await setDoc(ref, {
        id: ref.id,
        clubId: club.id,
        kind: galKind,
        album: galAlbum.trim() || 'সাধারণ',
        caption: galCaption.trim().slice(0, 300),
        year: galYear.trim().slice(0, 10),
        imageDataUrl: galPhotoUrl,
        status: canManage ? 'approved' : 'pending',
        uploadedBy: uid,
        uploadedByName: userName,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setGalCaption('');
      setGalPhotoUrl('');
      showNotice(
        'success',
        canManage ? 'গ্যালারিতে যুক্ত হয়েছে।' : 'ছবি জমা হয়েছে — কমিটির অনুমোদনের পর দেখা যাবে।',
      );
    } catch {
      showNotice('error', 'আপলোড করা যায়নি।');
    } finally {
      setGalBusy(false);
    }
  };

  if (mode === 'elections' || mode === 'polls') {
    const targetKind = mode === 'elections' ? 'election' : 'poll';
    const filteredList = elections.filter((e) => e.kind === targetKind);
    const totalEligible = Math.max(
      1,
      members.filter((m) => m.status === 'active').length || members.length,
    );
    return (
      <div className="space-y-4">
        {canManage && !isReadOnly && (
          <form onSubmit={handleCreatePollOrElection} className="glass-surface space-y-3 rounded-[22px] p-4 sm:p-5">
            <h2 className="flex items-center gap-2 text-base font-bold text-[#10231C]">
              <Vote className="h-5 w-5 text-[#059669]" />
              <span>{mode === 'elections' ? 'নতুন নির্বাচন চালু করুন' : 'নতুন মতামত জরিপ (পোল) তৈরি করুন'}</span>
            </h2>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
              <select
                value={epKind}
                onChange={(e) => setEpKind(e.target.value as 'poll' | 'election')}
                className="min-h-[46px] rounded-xl border border-[#065F46]/15 bg-white px-3 text-sm"
              >
                <option value="poll">সদস্য পোল / মতামত</option>
                <option value="election">নির্বাচন (ভোট)</option>
              </select>
              <input
                type="text"
                value={epTitle}
                onChange={(e) => setEpTitle(e.target.value)}
                placeholder="প্রশ্ন বা পদের নাম *"
                className="min-h-[46px] rounded-xl border border-[#065F46]/15 bg-white px-3 text-sm sm:col-span-2"
              />
              <input
                type="date"
                value={epEndDate}
                onChange={(e) => setEpEndDate(e.target.value)}
                className="min-h-[46px] rounded-xl border border-[#065F46]/15 bg-white px-3 text-sm"
              />
            </div>
            <textarea
              rows={3}
              value={epOptionsText}
              onChange={(e) => setEpOptionsText(e.target.value)}
              placeholder={'প্রতি লাইনে একটি করে অপশন বা প্রার্থীর নাম লিখুন:\nউদাহরণ ১\nউদাহরণ ২'}
              className="w-full rounded-xl border border-[#065F46]/15 bg-white p-3 text-sm"
            />
            <input
              type="text"
              value={epDesc}
              onChange={(e) => setEpDesc(e.target.value)}
              placeholder="সংক্ষিপ্ত নিয়ম বা বর্ণনা (ঐচ্ছিক)"
              className="min-h-[44px] w-full rounded-xl border border-[#065F46]/15 bg-white px-3 text-sm"
            />
            <button
              type="submit"
              disabled={epBusy || !epTitle.trim()}
              className="tap-scale inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-[#059669] px-5 text-xs font-bold text-white disabled:opacity-50"
            >
              <Plus className="h-4 w-4" />
              <span>{epBusy ? 'চালু হচ্ছে…' : mode === 'elections' ? 'নির্বাচন চালু করুন' : 'পোল চালু করুন'}</span>
            </button>
          </form>
        )}

        <section className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {filteredList.length === 0 ? (
            <div className="glass-surface col-span-full rounded-[22px] p-8 text-center">
              <Vote className="mx-auto h-9 w-9 text-[#059669]/50" />
              <p className="mt-2 text-sm font-bold text-[#10231C]">
                {mode === 'elections' ? 'কোনো চলমান নির্বাচন নেই' : 'কোনো মতামত জরিপ (পোল) নেই'}
              </p>
            </div>
          ) : (
            filteredList.map((ep) => {
              const votesMap = ep.votes || {};
              const myChoice = votesMap[uid];
              const totalVotes = Object.keys(votesMap).length;
              const turnoutPct = Math.min(100, Math.round((totalVotes / totalEligible) * 100));
              const maxVotes = ep.options.reduce(
                (max, o) =>
                  Math.max(max, Object.values(votesMap).filter((v) => v === o.id).length),
                0,
              );
              return (
                <article
                  key={ep.id}
                  className={`list-card flex h-full flex-col justify-between space-y-4 rounded-[22px] p-4 sm:p-5 ${
                    ep.status === 'open' ? 'border-[#059669]/35 ring-1 ring-[#059669]/15' : ''
                  }`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0 flex-1 space-y-1.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${
                            ep.status === 'open'
                              ? 'border-emerald-200 bg-emerald-50 text-[#065F46]'
                              : 'border-slate-200 bg-slate-100 text-slate-700'
                          }`}
                        >
                          <span className="relative flex h-2 w-2">
                            {ep.status === 'open' && (
                              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-500 opacity-75" />
                            )}
                            <span
                              className={`relative inline-flex h-2 w-2 rounded-full ${
                                ep.status === 'open' ? 'bg-emerald-500' : 'bg-slate-500'
                              }`}
                            />
                          </span>
                          {ep.status === 'open' ? 'চলমান' : 'সমাপ্ত'}
                        </span>
                        <span className="text-[11px] font-semibold text-[#47635A] tabular-nums">
                          শেষ: {toBanglaDigits(ep.endDate)}
                        </span>
                      </div>
                      <h3 className="break-words text-base font-bold text-[#10231C]">{ep.title}</h3>
                      {ep.description && <p className="text-xs text-[#47635A]">{ep.description}</p>}
                    </div>

                    <div className="flex shrink-0 flex-col items-center gap-0.5">
                      <TurnoutProgressRing
                        percent={turnoutPct}
                        size={56}
                        strokeWidth={5}
                        tone={ep.status === 'open' ? 'emerald' : 'gold'}
                      />
                      <span className="text-[10px] font-bold text-[#47635A] tabular-nums">
                        {toBanglaDigits(totalVotes)} ভোট
                      </span>
                    </div>
                  </div>

                  <div className="space-y-2">
                    {ep.options.map((opt) => {
                      const count = Object.values(votesMap).filter((v) => v === opt.id).length;
                      const pct = totalVotes > 0 ? Math.round((count / totalVotes) * 100) : 0;
                      const chosen = myChoice === opt.id;
                      const isWinner = ep.status !== 'open' && maxVotes > 0 && count === maxVotes;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          disabled={ep.status !== 'open' || isReadOnly}
                          onClick={() => void handleVote(ep, opt.id)}
                          className={`relative w-full overflow-hidden rounded-2xl border p-3.5 text-left transition ${
                            isWinner
                              ? 'border-amber-400/80 bg-amber-50/60'
                              : chosen
                                ? 'border-2 border-[#059669] bg-emerald-50/75'
                                : 'border-[#10231C]/12 bg-white hover:border-[#059669]/40'
                          }`}
                        >
                          <div
                            className={`chart-bar-grow-x absolute inset-y-0 left-0 transition-all ${
                              isWinner ? 'bg-amber-400/20' : 'bg-emerald-500/12'
                            }`}
                            style={{ width: `${pct}%` }}
                          />
                          <div className="relative flex items-center justify-between gap-2 text-xs font-bold text-[#10231C]">
                            <span className="flex items-center gap-2">
                              {isWinner && <Trophy className="h-4 w-4 text-amber-600" />}
                              {chosen && (
                                <span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-[#059669] text-white">
                                  <Check className="h-3 w-3" strokeWidth={3} />
                                </span>
                              )}
                              <span>{opt.label}</span>
                            </span>
                            <span className="tabular-nums text-[#065F46]">
                              {toBanglaDigits(count)} ({toBanglaDigits(pct)}%)
                            </span>
                          </div>
                        </button>
                      );
                    })}
                  </div>

                  {canManage && !isReadOnly && ep.status === 'open' && (
                    <div className="flex justify-end border-t border-[#10231C]/8 pt-2.5">
                      <button
                        type="button"
                        onClick={() =>
                          void updateDoc(
                            doc(db, 'clubs', club.id, ep.kind === 'election' ? 'elections' : 'polls', ep.id),
                            { status: 'closed', updatedAt: serverTimestamp() },
                          )
                        }
                        className="rounded-xl border border-slate-200 bg-slate-100 px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-200"
                      >
                        ভোট গ্রহণ বন্ধ করুন
                      </button>
                    </div>
                  )}
                </article>
              );
            })
          )}
        </section>
      </div>
    );
  }

  if (mode === 'gallery') {
    const visibleItems = gallery.filter((g) => g.status !== 'archived' && (canManage || g.status === 'approved' || g.uploadedBy === uid));
    return (
      <div className="space-y-4">
        {!isReadOnly && (
          <form onSubmit={handleUploadGallery} className="glass-surface space-y-3 rounded-[24px] p-5">
            <h2 className="flex items-center gap-2 text-base font-bold text-[#10231C]">
              <ImagePlus className="h-5 w-5 text-[#059669]" />
              <span>গ্যালারিতে ছবি বা ইতিহাস যোগ করুন</span>
            </h2>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <select
                value={galKind}
                onChange={(e) => setGalKind(e.target.value as 'photo' | 'history')}
                className="min-h-[46px] rounded-xl border border-[#065F46]/15 bg-white px-3 text-sm"
              >
                <option value="photo">অ্যালবামের ছবি</option>
                <option value="history">ক্লাব ইতিহাস / মাইলফলক</option>
              </select>
              <input
                type="text"
                value={galKind === 'history' ? galYear : galAlbum}
                onChange={(e) =>
                  galKind === 'history' ? setGalYear(e.target.value) : setGalAlbum(e.target.value)
                }
                placeholder={galKind === 'history' ? 'সাল (যেমন: ২০২৫)' : 'অ্যালবামের নাম'}
                className="min-h-[46px] rounded-xl border border-[#065F46]/15 bg-white px-3 text-sm"
              />
              <input
                type="text"
                value={galCaption}
                onChange={(e) => setGalCaption(e.target.value)}
                placeholder="ক্যাপশন বা বিবরণ *"
                className="min-h-[46px] rounded-xl border border-[#065F46]/15 bg-white px-3 text-sm"
              />
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <label className="inline-flex min-h-[42px] cursor-pointer items-center gap-1.5 rounded-xl border border-[#065F46]/15 bg-white px-4 text-xs font-bold text-[#065F46]">
                <ImagePlus className="h-4 w-4" />
                <span>{galPhotoUrl ? 'ছবি নির্বাচিত ✓' : 'ছবি বেছে নিন'}</span>
                <input type="file" accept="image/*" onChange={handleGalleryFile} className="hidden" />
              </label>
              <button
                type="submit"
                disabled={galBusy}
                className="tap-scale inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-[#059669] px-5 text-xs font-bold text-white disabled:opacity-50"
              >
                <Plus className="h-4 w-4" />
                <span>{galBusy ? 'আপলোড হচ্ছে…' : 'সংরক্ষণ করুন'}</span>
              </button>
            </div>
          </form>
        )}

        <section className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {visibleItems.length === 0 ? (
            <div className="glass-surface col-span-full rounded-[24px] p-8 text-center">
              <History className="mx-auto h-9 w-9 text-[#059669]/50" />
              <p className="mt-2 text-sm font-bold text-[#10231C]">গ্যালারি এখনো খালি</p>
            </div>
          ) : (
            visibleItems.map((item) => (
              <article key={item.id} className="list-card overflow-hidden rounded-[22px]">
                {item.imageDataUrl && (
                  <img
                    src={item.imageDataUrl}
                    alt={item.caption}
                    className="h-44 w-full object-cover"
                  />
                )}
                <div className="space-y-2 p-4">
                  <div className="flex items-center justify-between gap-2 text-[11px]">
                    <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 font-bold text-[#065F46]">
                      {item.kind === 'history' ? `ইতিহাস · ${item.year}` : item.album}
                    </span>
                    {item.status === 'pending' && (
                      <span className="rounded-full bg-amber-100 px-2 py-0.5 font-bold text-amber-800">
                        অপেক্ষমাণ
                      </span>
                    )}
                  </div>
                  <p className="text-sm font-semibold text-[#10231C]">{item.caption}</p>
                  {canManage && !isReadOnly && (
                    <div className="flex gap-2 pt-1">
                      {item.status === 'pending' && (
                        <button
                          type="button"
                          onClick={() =>
                            void updateDoc(doc(db, 'clubs', club.id, 'gallery', item.id), {
                              status: 'approved',
                              updatedAt: serverTimestamp(),
                            })
                          }
                          className="inline-flex items-center gap-1 rounded-lg bg-[#059669] px-2.5 py-1 text-[11px] font-bold text-white"
                        >
                          <Check className="h-3 w-3" /> অনুমোদন
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() =>
                          void updateDoc(doc(db, 'clubs', club.id, 'gallery', item.id), {
                            status: 'archived',
                            updatedAt: serverTimestamp(),
                          })
                        }
                        className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-2.5 py-1 text-[11px] font-semibold text-slate-600"
                      >
                        <Archive className="h-3 w-3" /> আর্কাইভ
                      </button>
                    </div>
                  )}
                </div>
              </article>
            ))
          )}
        </section>
      </div>
    );
  }

  // DIGITAL CARD & QR VERIFIER TAB
  const verifyHits = verifyQuery.trim()
    ? members.filter((m) => {
        const q = verifyQuery.trim().toLowerCase();
        return (
          m.name.toLowerCase().includes(q) ||
          (m.memberNumber || '').toLowerCase().includes(q) ||
          (m.mobile || '').includes(q)
        );
      })
    : [];

  return (
    <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
      <section className="glass-surface rounded-[26px] p-5 space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="flex items-center gap-2 text-base font-bold text-[#10231C]">
            <IdCard className="h-5 w-5 text-[#059669]" />
            <span>আমার ডিজিটাল সদস্য কার্ড</span>
          </h2>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1 rounded-xl border border-[#065F46]/15 bg-white px-3 py-1.5 text-xs font-bold text-[#065F46]"
          >
            <Printer className="h-3.5 w-3.5" />
            প্রিন্ট
          </button>
        </div>

        <div
          className="overflow-hidden rounded-[22px] border border-emerald-200 bg-white shadow-sm"
        >
          <div
            className="flex items-center gap-3 px-4 py-3 text-white"
            style={{ backgroundColor: club.themeColor || '#059669' }}
          >
            <BrandMark
              logoUrl={club.logoDataUrl || undefined}
              monogram={deriveClubMonogram(club.nameEn, club.nameBn)}
              size="sm"
            />
            <div className="min-w-0">
              <p className="truncate text-sm font-bold">{club.nameBn}</p>
              <p className="truncate text-[11px] opacity-90">{club.district}</p>
            </div>
          </div>
          <div className="grid grid-cols-[1fr_auto] items-center gap-4 p-4">
            <div className="space-y-1 text-xs">
              <p className="text-base font-extrabold text-[#10231C]">
                {myMember?.name || profile?.name || userName}
              </p>
              <p className="font-semibold text-[#059669]">{ROLE_META[userRole]?.label}</p>
              <p className="text-[#47635A]">
                সদস্য নং: <strong>{myMember?.memberNumber || 'সক্রিয়'}</strong>
              </p>
              <p className="text-[#47635A]">
                রক্তের গ্রুপ:{' '}
                <strong className="text-rose-700">
                  {myMember?.bloodGroup && myMember.bloodGroup !== 'unknown'
                    ? myMember.bloodGroup
                    : profile?.bloodGroup || '—'}
                </strong>
              </p>
            </div>
            {cardQrUrl && (
              <div className="rounded-xl border border-[#10231C]/10 bg-white p-1.5">
                <img src={cardQrUrl} alt="সদস্য QR" className="h-24 w-24" />
              </div>
            )}
          </div>
        </div>
      </section>

      <section className="glass-surface rounded-[26px] p-5 space-y-4">
        <h2 className="flex items-center gap-2 text-base font-bold text-[#10231C]">
          <QrCode className="h-5 w-5 text-[#059669]" />
          <span>সদস্য কার্ড যাচাই</span>
        </h2>
        <div className="relative">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#47635A]" />
          <input
            type="search"
            value={verifyQuery}
            onChange={(e) => setVerifyQuery(e.target.value)}
            placeholder="সদস্য নম্বর, নাম বা মোবাইল দিয়ে যাচাই করুন…"
            className="min-h-[46px] w-full rounded-xl border border-[#065F46]/15 bg-white pl-10 pr-3 text-sm"
          />
        </div>
        {verifyQuery.trim() ? (
          verifyHits.length === 0 ? (
            <p className="rounded-xl bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-800">
              এই ক্লাবে কোনো সদস্য পাওয়া যায়নি।
            </p>
          ) : (
            <div className="space-y-2">
              {verifyHits.slice(0, 6).map((m) => (
                <div
                  key={m.id}
                  className="flex items-center justify-between rounded-2xl border border-emerald-200 bg-emerald-50/60 px-3.5 py-2.5 text-xs"
                >
                  <div>
                    <p className="font-bold text-[#10231C]">{m.name}</p>
                    <p className="text-[#47635A]">
                      {m.memberNumber} · {ROLE_META[m.role]?.label}
                    </p>
                  </div>
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                      m.status === 'active'
                        ? 'bg-emerald-600 text-white'
                        : 'bg-slate-200 text-slate-700'
                    }`}
                  >
                    {m.status === 'active' ? 'বৈধ সক্রিয় সদস্য' : 'নিষ্ক্রিয়'}
                  </span>
                </div>
              ))}
            </div>
          )
        ) : (
          <p className="text-xs text-[#47635A]">
            অতিথি বা কমিটি যেকোনো সদস্য নম্বর বা নাম লিখে এই ক্লাবের সক্রিয় সদস্যপদ তাৎক্ষণিক যাচাই করতে পারবেন।
          </p>
        )}
      </section>
    </div>
  );
}
