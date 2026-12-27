import { useMemo, useState, type FormEvent } from 'react';
import {
  AlertTriangle,
  Archive,
  Droplet,
  HeartHandshake,
  Package,
  Phone,
  Plus,
  Wrench,
} from 'lucide-react';
import { collection, doc, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';
import { db } from '../../lib/firebase';
import { toBanglaDigits } from '../../lib/format';
import { getTodayIso } from '../../lib/members';
import { ClubRole } from '../../types/club';
import type {
  TenantInventoryItem,
  TenantSectionSharedProps,
  TenantSocialRecord,
} from './tenantTypes';

interface Props extends TenantSectionSharedProps {
  mode: 'inventory' | 'social';
  inventory: TenantInventoryItem[];
  socialItems: TenantSocialRecord[];
}

export function TenantInventorySocialSection({
  mode,
  club,
  uid,
  userName,
  userRole,
  isReadOnly,
  members,
  inventory,
  socialItems,
  showNotice,
}: Props) {
  const canEditInventory =
    userRole === ClubRole.PRESIDENT ||
    userRole === ClubRole.GENERAL_SECRETARY ||
    userRole === ClubRole.SPORTS_SECRETARY;
  const canEditSocial =
    userRole === ClubRole.PRESIDENT ||
    userRole === ClubRole.GENERAL_SECRETARY ||
    userRole === ClubRole.SOCIAL_WELFARE_SECRETARY;

  // Inventory form
  const [invName, setInvName] = useState('');
  const [invCat, setInvCat] = useState('ক্রীড়া সামগ্রী');
  const [invQty, setInvQty] = useState('1');
  const [invMin, setInvMin] = useState('1');
  const [invLocation, setInvLocation] = useState('');
  const [invBusy, setInvBusy] = useState(false);

  // Social form
  const [socKind, setSocKind] = useState<TenantSocialRecord['kind']>('activity');
  const [socTitle, setSocTitle] = useState('');
  const [socLocation, setSocLocation] = useState('');
  const [socDate, setSocDate] = useState(getTodayIso());
  const [socBlood, setSocBlood] = useState('O+');
  const [socPhone, setSocPhone] = useState('');
  const [socDesc, setSocDesc] = useState('');
  const [socBusy, setSocBusy] = useState(false);

  const handleAddInventory = async (e: FormEvent) => {
    e.preventDefault();
    if (!canEditInventory || isReadOnly || !invName.trim()) return;
    setInvBusy(true);
    try {
      const ref = doc(collection(db, 'clubs', club.id, 'inventory'));
      await setDoc(ref, {
        id: ref.id,
        clubId: club.id,
        name: invName.trim().slice(0, 120),
        category: invCat,
        qtyTotal: Math.max(0, Number(invQty) || 0),
        qtyRepair: 0,
        qtyDamaged: 0,
        qtyIssued: 0,
        minStock: Math.max(0, Number(invMin) || 0),
        location: invLocation.trim().slice(0, 120),
        issuedToNote: '',
        archived: false,
        createdBy: uid,
        createdByName: userName,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setInvName('');
      setInvQty('1');
      setInvLocation('');
      showNotice('success', 'সরঞ্জাম তালিকায় যোগ হয়েছে।');
    } catch {
      showNotice('error', 'সরঞ্জাম যোগ করা যায়নি।');
    } finally {
      setInvBusy(false);
    }
  };

  const updateInventoryField = async (
    item: TenantInventoryItem,
    patch: Partial<TenantInventoryItem>,
  ) => {
    if (!canEditInventory || isReadOnly) return;
    try {
      await updateDoc(doc(db, 'clubs', club.id, 'inventory', item.id), {
        ...patch,
        updatedAt: serverTimestamp(),
      });
    } catch {
      showNotice('error', 'হালনাগাদ করা যায়নি।');
    }
  };

  const handleAddSocial = async (e: FormEvent) => {
    e.preventDefault();
    if (!canEditSocial || isReadOnly || !socTitle.trim()) return;
    setSocBusy(true);
    try {
      const ref = doc(collection(db, 'clubs', club.id, 'social'));
      await setDoc(ref, {
        id: ref.id,
        clubId: club.id,
        kind: socKind,
        title: socTitle.trim().slice(0, 140),
        description: socDesc.trim().slice(0, 1200),
        location: socLocation.trim().slice(0, 140),
        date: socDate || getTodayIso(),
        bloodGroup: socKind === 'blood_need' ? socBlood : '',
        urgency: socKind === 'blood_need' ? 'urgent' : 'normal',
        contactPhone: socPhone.trim().slice(0, 30),
        status: 'open',
        volunteers: [],
        createdBy: uid,
        createdByName: userName,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setSocTitle('');
      setSocLocation('');
      setSocPhone('');
      setSocDesc('');
      showNotice('success', 'সামাজিক কার্যক্রম / আবেদন যোগ হয়েছে।');
    } catch {
      showNotice('error', 'সংরক্ষণ করা যায়নি।');
    } finally {
      setSocBusy(false);
    }
  };

  const handleToggleSocialVolunteer = async (item: TenantSocialRecord) => {
    if (isReadOnly) return;
    const list = item.volunteers || [];
    const exists = list.some((v) => v.uid === uid);
    const next = exists ? list.filter((v) => v.uid !== uid) : [...list, { uid, name: userName }];
    try {
      await updateDoc(doc(db, 'clubs', club.id, 'social', item.id), {
        volunteers: next,
        updatedAt: serverTimestamp(),
      });
    } catch {
      showNotice('error', 'স্বেচ্ছাসেবক আপডেট করা যায়নি।');
    }
  };

  const bloodDonors = useMemo(
    () =>
      members.filter(
        (m) =>
          m.status === 'active' &&
          m.bloodGroup &&
          m.bloodGroup !== 'unknown' &&
          m.bloodGroup.trim() !== '',
      ),
    [members],
  );

  if (mode === 'inventory') {
    const visibleInv = inventory.filter((x) => !x.archived);
    return (
      <div className="space-y-4">
        {canEditInventory && !isReadOnly && (
          <form onSubmit={handleAddInventory} className="glass-surface space-y-3 rounded-[24px] p-5">
            <h2 className="flex items-center gap-2 text-base font-bold text-[#10231C]">
              <Package className="h-5 w-5 text-[#059669]" />
              <span>নতুন সরঞ্জাম / সম্পদ যোগ করুন</span>
            </h2>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
              <input
                type="text"
                value={invName}
                onChange={(e) => setInvName(e.target.value)}
                placeholder="সরঞ্জামের নাম *"
                className="min-h-[46px] rounded-xl border border-[#065F46]/15 bg-white px-3 text-sm sm:col-span-2"
              />
              <select
                value={invCat}
                onChange={(e) => setInvCat(e.target.value)}
                className="min-h-[46px] rounded-xl border border-[#065F46]/15 bg-white px-3 text-sm"
              >
                <option value="ক্রীড়া সামগ্রী">ক্রীড়া সামগ্রী</option>
                <option value="আসবাব ও ইলেকট্রনিক্স">আসবাব ও ইলেকট্রনিক্স</option>
                <option value="বই ও শিক্ষা">বই ও শিক্ষা</option>
                <option value="অন্যান্য">অন্যান্য</option>
              </select>
              <input
                type="number"
                value={invQty}
                onChange={(e) => setInvQty(e.target.value)}
                placeholder="মোট সংখ্যা"
                className="min-h-[46px] rounded-xl border border-[#065F46]/15 bg-white px-3 text-sm"
              />
              <input
                type="text"
                value={invLocation}
                onChange={(e) => setInvLocation(e.target.value)}
                placeholder="সংরক্ষণ স্থান"
                className="min-h-[46px] rounded-xl border border-[#065F46]/15 bg-white px-3 text-sm"
              />
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <label className="text-xs text-[#47635A]">সর্বনিম্ন স্টক সতর্কতা:</label>
              <input
                type="number"
                value={invMin}
                onChange={(e) => setInvMin(e.target.value)}
                className="min-h-[40px] w-20 rounded-xl border border-[#065F46]/15 bg-white px-3 text-xs"
              />
              <button
                type="submit"
                disabled={invBusy || !invName.trim()}
                className="tap-scale inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-[#059669] px-5 text-xs font-bold text-white disabled:opacity-50"
              >
                <Plus className="h-4 w-4" />
                <span>{invBusy ? 'যোগ হচ্ছে…' : 'সরঞ্জাম সংরক্ষণ'}</span>
              </button>
            </div>
          </form>
        )}

        <section className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {visibleInv.length === 0 ? (
            <div className="glass-surface col-span-full rounded-[24px] p-8 text-center">
              <Package className="mx-auto h-9 w-9 text-[#059669]/50" />
              <p className="mt-2 text-sm font-bold text-[#10231C]">কোনো সরঞ্জাম নিবন্ধিত নেই</p>
              <p className="mt-1 text-xs text-[#47635A]">বল, ব্যাট, চেয়ার বা ক্লাব সম্পদের স্টক এখানে ট্র্যাক করুন।</p>
            </div>
          ) : (
            visibleInv.map((item) => {
              const available = Math.max(0, item.qtyTotal - item.qtyRepair - item.qtyDamaged - item.qtyIssued);
              const lowStock = available <= item.minStock;
              return (
                <article key={item.id} className="list-card space-y-2.5 rounded-[22px] p-4">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-[#065F46]">
                        {item.category}
                      </span>
                      <h3 className="mt-1 text-sm font-bold text-[#10231C]">{item.name}</h3>
                      {item.location && <p className="text-[11px] text-[#47635A]">স্থান: {item.location}</p>}
                    </div>
                    {lowStock && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-0.5 text-[10px] font-bold text-amber-900">
                        <AlertTriangle className="h-3 w-3" />
                        স্টক কম
                      </span>
                    )}
                  </div>
                  <div className="grid grid-cols-4 gap-1.5 rounded-xl bg-[#F3F6F5] p-2 text-center text-[11px]">
                    <div>
                      <p className="text-[#47635A]">মোট</p>
                      <p className="font-bold text-[#10231C]">{toBanglaDigits(item.qtyTotal)}</p>
                    </div>
                    <div>
                      <p className="text-[#47635A]">হাতে</p>
                      <p className="font-bold text-[#065F46]">{toBanglaDigits(available)}</p>
                    </div>
                    <div>
                      <p className="text-[#47635A]">ধারে</p>
                      <p className="font-bold text-sky-700">{toBanglaDigits(item.qtyIssued)}</p>
                    </div>
                    <div>
                      <p className="text-[#47635A]">মেরামত</p>
                      <p className="font-bold text-amber-700">{toBanglaDigits(item.qtyRepair)}</p>
                    </div>
                  </div>
                  {canEditInventory && !isReadOnly && (
                    <div className="flex flex-wrap gap-1.5 text-[11px]">
                      <button
                        type="button"
                        onClick={() => void updateInventoryField(item, { qtyTotal: item.qtyTotal + 1 })}
                        className="rounded-lg border border-emerald-200 bg-white px-2.5 py-1 font-bold text-[#065F46]"
                      >
                        +১ স্টক
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          void updateInventoryField(item, {
                            qtyIssued: available > 0 ? item.qtyIssued + 1 : Math.max(0, item.qtyIssued - 1),
                          })
                        }
                        className="rounded-lg border border-sky-200 bg-white px-2.5 py-1 font-bold text-sky-800"
                      >
                        {available > 0 ? 'ধার দিন' : 'ফেরত নিন'}
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          void updateInventoryField(item, {
                            qtyRepair: item.qtyRepair > 0 ? item.qtyRepair - 1 : item.qtyRepair + 1,
                          })
                        }
                        className="inline-flex items-center gap-1 rounded-lg border border-amber-200 bg-white px-2.5 py-1 font-bold text-amber-800"
                      >
                        <Wrench className="h-3 w-3" />
                        মেরামত
                      </button>
                      <button
                        type="button"
                        onClick={() => void updateInventoryField(item, { archived: true })}
                        className="ml-auto inline-flex items-center gap-1 rounded-lg bg-slate-100 px-2.5 py-1 font-semibold text-slate-600"
                      >
                        <Archive className="h-3 w-3" />
                        আর্কাইভ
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

  // SOCIAL WORK & BLOOD DONORS TAB
  return (
    <div className="space-y-4">
      {canEditSocial && !isReadOnly && (
        <form onSubmit={handleAddSocial} className="glass-surface space-y-3 rounded-[24px] p-5">
          <h2 className="flex items-center gap-2 text-base font-bold text-[#10231C]">
            <HeartHandshake className="h-5 w-5 text-[#059669]" />
            <span>সামাজিক কাজ বা জরুরি রক্তের ডাক</span>
          </h2>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <select
              value={socKind}
              onChange={(e) => setSocKind(e.target.value as TenantSocialRecord['kind'])}
              className="min-h-[46px] rounded-xl border border-[#065F46]/15 bg-white px-3 text-sm"
            >
              <option value="activity">সামাজিক কার্যক্রম / ত্রাণ</option>
              <option value="blood_need">জরুরি রক্তের প্রয়োজন</option>
              <option value="aid_case">সাহায্যের কেস</option>
            </select>
            <input
              type="text"
              value={socTitle}
              onChange={(e) => setSocTitle(e.target.value)}
              placeholder={socKind === 'blood_need' ? 'রোগী / হাসপাতালের তথ্য *' : 'কার্যক্রমের শিরোনাম *'}
              className="min-h-[46px] rounded-xl border border-[#065F46]/15 bg-white px-3 text-sm sm:col-span-2"
            />
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <input
              type="text"
              value={socLocation}
              onChange={(e) => setSocLocation(e.target.value)}
              placeholder="স্থান / হাসপাতাল"
              className="min-h-[46px] rounded-xl border border-[#065F46]/15 bg-white px-3 text-sm"
            />
            {socKind === 'blood_need' ? (
              <select
                value={socBlood}
                onChange={(e) => setSocBlood(e.target.value)}
                className="min-h-[46px] rounded-xl border border-[#065F46]/15 bg-white px-3 text-sm font-bold text-rose-700"
              >
                {['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'].map((bg) => (
                  <option key={bg} value={bg}>
                    {bg} রক্ত
                  </option>
                ))}
              </select>
            ) : (
              <input
                type="date"
                value={socDate}
                onChange={(e) => setSocDate(e.target.value)}
                className="min-h-[46px] rounded-xl border border-[#065F46]/15 bg-white px-3 text-sm"
              />
            )}
            <input
              type="tel"
              value={socPhone}
              onChange={(e) => setSocPhone(e.target.value)}
              placeholder="যোগাযোগ নম্বর"
              className="min-h-[46px] rounded-xl border border-[#065F46]/15 bg-white px-3 text-sm"
            />
          </div>
          <textarea
            rows={2}
            value={socDesc}
            onChange={(e) => setSocDesc(e.target.value)}
            placeholder="বিস্তারিত বিবরণ…"
            className="w-full rounded-xl border border-[#065F46]/15 bg-white p-3 text-sm"
          />
          <button
            type="submit"
            disabled={socBusy || !socTitle.trim()}
            className="tap-scale inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-[#059669] px-5 text-xs font-bold text-white disabled:opacity-50"
          >
            <Plus className="h-4 w-4" />
            <span>{socBusy ? 'সংরক্ষণ হচ্ছে…' : 'প্রকাশ করুন'}</span>
          </button>
        </form>
      )}

      {/* Auto-derived Blood Donors Directory from active club members */}
      <section className="glass-surface space-y-3 rounded-[24px] p-5">
        <div className="flex items-center justify-between gap-2">
          <h3 className="flex items-center gap-2 text-base font-bold text-[#10231C]">
            <Droplet className="h-5 w-5 text-rose-600" />
            <span>ক্লাব রক্তদাতা তালিকা ({toBanglaDigits(bloodDonors.length)} জন)</span>
          </h3>
        </div>
        {bloodDonors.length === 0 ? (
          <p className="text-xs text-[#47635A]">
            সদস্যদের প্রোফাইলে রক্তের গ্রুপ যোগ করলে এখানে রক্তদাতা তালিকা তৈরি হবে।
          </p>
        ) : (
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {bloodDonors.map((d) => (
              <div
                key={d.id}
                className="flex items-center justify-between gap-2 rounded-2xl border border-rose-100 bg-white px-3.5 py-2.5"
              >
                <div className="min-w-0">
                  <p className="truncate text-xs font-bold text-[#10231C]">{d.name}</p>
                  {d.mobile && (
                    <a
                      href={`tel:${d.mobile}`}
                      className="mt-0.5 inline-flex items-center gap-1 text-[11px] font-semibold text-[#059669]"
                    >
                      <Phone className="h-3 w-3" />
                      {d.mobile}
                    </a>
                  )}
                </div>
                <span className="shrink-0 rounded-full bg-rose-100 px-2.5 py-1 text-xs font-extrabold text-rose-800">
                  {d.bloodGroup}
                </span>
              </div>
            ))}
          </div>
        )}
      </section>

      <section className="space-y-3">
        {socialItems.length === 0 ? (
          <div className="glass-surface rounded-[24px] p-8 text-center">
            <HeartHandshake className="mx-auto h-9 w-9 text-[#059669]/50" />
            <p className="mt-2 text-sm font-bold text-[#10231C]">কোনো সামাজিক কার্যক্রম এখনো যোগ হয়নি</p>
          </div>
        ) : (
          socialItems.map((item) => {
            const volunteers = item.volunteers || [];
            const isVol = volunteers.some((v) => v.uid === uid);
            return (
              <article key={item.id} className="list-card space-y-2.5 rounded-[22px] p-4 sm:p-5">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                        item.kind === 'blood_need'
                          ? 'bg-rose-100 text-rose-800'
                          : item.kind === 'aid_case'
                            ? 'bg-amber-100 text-amber-900'
                            : 'bg-emerald-100 text-[#065F46]'
                      }`}
                    >
                      {item.kind === 'blood_need'
                        ? `জরুরি রক্ত: ${item.bloodGroup}`
                        : item.kind === 'aid_case'
                          ? 'সাহায্যের কেস'
                          : 'সামাজিক কাজ'}
                    </span>
                    <h3 className="mt-1 text-base font-bold text-[#10231C]">{item.title}</h3>
                    <p className="text-xs text-[#47635A]">
                      {item.date} {item.location ? `· ${item.location}` : ''}
                      {item.contactPhone ? ` · যোগাযোগ: ${item.contactPhone}` : ''}
                    </p>
                  </div>
                  {item.status === 'completed' && (
                    <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-bold text-[#065F46]">
                      সম্পন্ন
                    </span>
                  )}
                </div>
                {item.description && (
                  <p className="text-xs leading-relaxed text-[#47635A]">{item.description}</p>
                )}
                <div className="flex flex-wrap items-center gap-2">
                  {!isReadOnly && item.status === 'open' && (
                    <button
                      type="button"
                      onClick={() => void handleToggleSocialVolunteer(item)}
                      className={`rounded-xl border px-3 py-1.5 text-xs font-bold ${
                        isVol
                          ? 'border-[#059669] bg-[#059669] text-white'
                          : 'border-[#065F46]/15 bg-white text-[#065F46]'
                      }`}
                    >
                      {isVol
                        ? `যুক্ত আছেন (${toBanglaDigits(volunteers.length)})`
                        : `সহায়তা করব (${toBanglaDigits(volunteers.length)})`}
                    </button>
                  )}
                  {canEditSocial && !isReadOnly && item.status === 'open' && (
                    <button
                      type="button"
                      onClick={() =>
                        void updateDoc(doc(db, 'clubs', club.id, 'social', item.id), {
                          status: 'completed',
                          updatedAt: serverTimestamp(),
                        })
                      }
                      className="rounded-xl bg-emerald-50 px-3 py-1.5 text-xs font-bold text-[#065F46]"
                    >
                      সম্পন্ন চিহ্নিত করুন
                    </button>
                  )}
                </div>
              </article>
            );
          })
        )}
      </section>
    </div>
  );
}
