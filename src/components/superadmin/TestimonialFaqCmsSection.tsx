import { useEffect, useState } from 'react';
import { MessageSquareQuote, Plus, Trash2 } from 'lucide-react';
import {
  collection,
  deleteDoc,
  doc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
} from 'firebase/firestore';
import { db } from '../../lib/firebase';
import { toBanglaDigits } from '../../lib/format';
import type { PlatformCmsItem } from '../../types/features2';

interface Props {
  adminUid: string;
  onLogAudit: (action: string, targetId: string, targetName: string, reason: string) => Promise<void>;
  onToast: (type: 'success' | 'error', text: string) => void;
}

export function TestimonialFaqCmsSection({ adminUid, onLogAudit, onToast }: Props) {
  const [items, setItems] = useState<PlatformCmsItem[]>([]);
  const [kind, setKind] = useState<'faq' | 'testimonial'>('faq');
  const [title, setTitle] = useState('');
  const [subtitle, setSubtitle] = useState('');
  const [body, setBody] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    return onSnapshot(
      query(collection(db, 'platformCmsItems'), limit(100)),
      (snap) => {
        const list = snap.docs.map((d) => d.data() as PlatformCmsItem);
        list.sort((a, b) => (a.order || 0) - (b.order || 0));
        setItems(list);
      },
      () => setItems([]),
    );
  }, []);

  const addItem = async () => {
    if (!title.trim() || !body.trim()) {
      onToast('error', 'শিরোনাম ও বিবরণ লিখুন।');
      return;
    }
    setSaving(true);
    try {
      const ref = doc(collection(db, 'platformCmsItems'));
      await setDoc(ref, {
        id: ref.id,
        kind,
        title: title.trim().slice(0, 200),
        subtitle: subtitle.trim().slice(0, 160),
        body: body.trim().slice(0, 1500),
        order: items.length + 1,
        active: true,
        updatedBy: adminUid,
        updatedAt: serverTimestamp(),
      });
      const kindBn = kind === 'faq' ? 'জিজ্ঞাসা' : 'মতামত';
      await onLogAudit(`কন্টেন্ট ${kindBn} যোগ`, ref.id, title.trim(), 'ল্যান্ডিং পেজ');
      setTitle('');
      setSubtitle('');
      setBody('');
      onToast('success', 'আইটেম ল্যান্ডিং পেজের জন্য যুক্ত হয়েছে।');
    } catch {
      onToast('error', 'সংরক্ষণ করা যায়নি।');
    } finally {
      setSaving(false);
    }
  };

  const remove = async (item: PlatformCmsItem) => {
    try {
      await deleteDoc(doc(db, 'platformCmsItems', item.id));
      const kindBn = item.kind === 'faq' ? 'জিজ্ঞাসা' : 'মতামত';
      await onLogAudit(`কন্টেন্ট ${kindBn} মুছুন`, item.id, item.title, 'ল্যান্ডিং পেজ');
      onToast('success', 'মুছে ফেলা হয়েছে।');
    } catch {
      onToast('error', 'মুছে ফেলা যায়নি।');
    }
  };

  return (
    <section className="h-fit rounded-3xl border border-[#10231C]/10 bg-white/95 p-5 shadow-[0_8px_30px_rgba(6,24,18,0.05)] space-y-4 dark:border-white/10 dark:bg-[#0B1722]/90 dark:shadow-[0_12px_36px_rgba(0,0,0,0.3)]">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <MessageSquareQuote className="h-5 w-5 text-[#059669] dark:text-emerald-400" />
          <h3 className="text-base font-bold text-[#10231C] dark:text-white">
            মতামত ও সচরাচর জিজ্ঞাসা ({toBanglaDigits(items.length)})
          </h3>
        </div>
        <span className="text-xs text-[#47635A] dark:text-slate-400">ল্যান্ডিং পেজে সরাসরি প্রকাশিত হয়</span>
      </div>

      <div className="grid grid-cols-1 gap-2.5 rounded-2xl border border-[#10231C]/10 bg-slate-50/70 p-3.5 sm:grid-cols-4 dark:border-white/10 dark:bg-white/[0.03]">
        <select
          value={kind}
          onChange={(e) => setKind(e.target.value as 'faq' | 'testimonial')}
          className="min-h-[40px] rounded-xl border border-[#10231C]/12 bg-white px-2.5 text-xs font-bold text-[#10231C] dark:border-white/12 dark:bg-[#0D1C29] dark:text-white"
        >
          <option value="faq">সচরাচর জিজ্ঞাসা (প্রশ্নোত্তর)</option>
          <option value="testimonial">ক্লাব মতামত</option>
        </select>
        <input
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder={kind === 'faq' ? 'প্রশ্ন *' : 'দাতার নাম *'}
          className="min-h-[40px] rounded-xl border border-[#10231C]/12 bg-white px-3 text-xs text-[#10231C] sm:col-span-2 dark:border-white/12 dark:bg-[#0D1C29] dark:text-white dark:placeholder:text-slate-500"
        />
        <input
          value={subtitle}
          onChange={(e) => setSubtitle(e.target.value)}
          placeholder={kind === 'faq' ? 'বিভাগ (ঐচ্ছিক)' : 'ক্লাবের নাম ও পদবি'}
          className="min-h-[40px] rounded-xl border border-[#10231C]/12 bg-white px-3 text-xs text-[#10231C] dark:border-white/12 dark:bg-[#0D1C29] dark:text-white dark:placeholder:text-slate-500"
        />
        <textarea
          rows={2}
          value={body}
          onChange={(e) => setBody(e.target.value)}
          placeholder={kind === 'faq' ? 'উত্তর *' : 'মতামতের লেখা *'}
          className="rounded-xl border border-[#10231C]/12 bg-white px-3 py-2 text-xs text-[#10231C] sm:col-span-3 dark:border-white/12 dark:bg-[#0D1C29] dark:text-white dark:placeholder:text-slate-500"
        />
        <button
          type="button"
          disabled={saving}
          onClick={() => void addItem()}
          className="inline-flex min-h-[40px] items-center justify-center gap-1 rounded-xl bg-gradient-to-r from-[#064E3B] to-[#059669] px-4 text-xs font-bold text-white shadow-sm hover:opacity-95 disabled:opacity-50"
        >
          <Plus className="h-3.5 w-3.5" />
          <span>{saving ? 'যোগ হচ্ছে…' : 'যোগ করুন'}</span>
        </button>
      </div>

      {items.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[#065F46]/20 bg-[#F8FAF9] px-4 py-6 text-center dark:border-emerald-500/25 dark:bg-white/[0.03]">
          <p className="text-sm font-bold text-[#10231C] dark:text-white">এখনো কোনো প্রশ্নোত্তর বা মতামত যোগ করা হয়নি</p>
          <p className="mt-1 text-xs text-[#47635A] dark:text-slate-400">
            উপরের ফর্ম থেকে নতুন প্রশ্নোত্তর বা ক্লাবের প্রশংসাপত্র যোগ করলে পাবলিক ল্যান্ডিং পেজে দেখাবে।
          </p>
        </div>
      ) : (
        <div className="divide-y divide-[#10231C]/8 rounded-2xl border border-[#10231C]/8 bg-white dark:divide-white/8 dark:border-white/10 dark:bg-white/[0.03]">
          {items.map((item) => (
            <div key={item.id} className="flex items-start justify-between gap-3 p-3.5">
              <div className="min-w-0">
                <p className="text-sm font-bold text-[#10231C] dark:text-white">
                  <span className="mr-2 rounded-md bg-[#ECFDF5] px-1.5 py-0.5 text-[10px] font-bold text-[#065F46] dark:bg-emerald-500/15 dark:text-emerald-300">
                    {item.kind === 'faq' ? 'জিজ্ঞাসা' : 'মতামত'}
                  </span>
                  {item.title}
                </p>
                {item.subtitle && <p className="text-[11px] text-[#059669] dark:text-emerald-400">{item.subtitle}</p>}
                <p className="mt-1 text-xs text-[#47635A] dark:text-slate-300">{item.body}</p>
              </div>
              <button
                type="button"
                aria-label="মুছে ফেলুন"
                onClick={() => void remove(item)}
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100 dark:border-rose-500/30 dark:bg-rose-500/15 dark:text-rose-300 dark:hover:bg-rose-500/25"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
