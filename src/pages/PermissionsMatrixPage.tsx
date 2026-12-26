import { Check, Minus, ShieldCheck } from 'lucide-react';
import { ROLE_META } from '../lib/roles';
import { ClubRole } from '../types/club';

const ROLE_ORDER: ClubRole[] = [
  ClubRole.PRESIDENT,
  ClubRole.GENERAL_SECRETARY,
  ClubRole.CASHIER,
  ClubRole.SPORTS_SECRETARY,
  ClubRole.SOCIAL_WELFARE_SECRETARY,
  ClubRole.MEMBER,
];

interface MatrixRow {
  feature: string;
  group: string;
  allowed: ClubRole[];
}

const MATRIX: MatrixRow[] = [
  { group: 'সদস্য ও কমিটি', feature: 'সদস্য তালিকা ও ডিরেক্টরি দেখা', allowed: [ClubRole.PRESIDENT, ClubRole.GENERAL_SECRETARY, ClubRole.CASHIER, ClubRole.SPORTS_SECRETARY, ClubRole.SOCIAL_WELFARE_SECRETARY] },
  { group: 'সদস্য ও কমিটি', feature: 'নতুন সদস্য যুক্ত, সম্পাদনা ও CSV ইম্পোর্ট', allowed: [ClubRole.PRESIDENT, ClubRole.GENERAL_SECRETARY] },
  { group: 'সদস্য ও কমিটি', feature: 'সদস্য আবেদন অনুমোদন / বাতিল', allowed: [ClubRole.PRESIDENT, ClubRole.GENERAL_SECRETARY] },
  { group: 'সদস্য ও কমিটি', feature: 'অ্যাকাউন্ট অনুমোদন, পদবি পরিবর্তন ও ব্যাকআপ', allowed: [ClubRole.PRESIDENT] },
  { group: 'সদস্য ও কমিটি', feature: 'সনদপত্র ও প্রিন্টযোগ্য QR ID শিট তৈরি', allowed: [ClubRole.PRESIDENT, ClubRole.GENERAL_SECRETARY, ClubRole.CASHIER, ClubRole.SPORTS_SECRETARY, ClubRole.SOCIAL_WELFARE_SECRETARY] },
  { group: 'সদস্য ও কমিটি', feature: 'কমিটির ইতিহাস ও হস্তান্তর রেকর্ড যুক্ত', allowed: [ClubRole.PRESIDENT] },
  { group: 'হিসাব ও চাঁদা', feature: 'নিজের চাঁদা, বকেয়া ও রসিদ দেখা', allowed: ROLE_ORDER },
  { group: 'হিসাব ও চাঁদা', feature: 'ক্লাবের মোট ব্যালেন্স, তহবিল ও লেনদেন দেখা', allowed: [ClubRole.PRESIDENT, ClubRole.GENERAL_SECRETARY, ClubRole.CASHIER, ClubRole.SPORTS_SECRETARY, ClubRole.SOCIAL_WELFARE_SECRETARY] },
  { group: 'হিসাব ও চাঁদা', feature: 'আয়-ব্যয় ও চাঁদা এন্ট্রি / রসিদ তৈরি', allowed: [ClubRole.PRESIDENT, ClubRole.CASHIER] },
  { group: 'হিসাব ও চাঁদা', feature: 'বকেয়া বাতিল (Waive) ও লেনদেন বাতিল (Void)', allowed: [ClubRole.PRESIDENT] },
  { group: 'হিসাব ও চাঁদা', feature: 'খরচের আবেদন অনুমোদন', allowed: [ClubRole.PRESIDENT] },
  { group: 'যোগাযোগ ও সভা', feature: 'নোটিশ পড়া, RSVP ও মতামত ভোট', allowed: ROLE_ORDER },
  { group: 'যোগাযোগ ও সভা', feature: 'নোটিশ, সভা ও এজেন্ডা তৈরি/সম্পাদনা', allowed: [ClubRole.PRESIDENT, ClubRole.GENERAL_SECRETARY] },
  { group: 'যোগাযোগ ও সভা', feature: 'QR হাজিরা নেওয়া ও কার্ড যাচাই', allowed: [ClubRole.PRESIDENT, ClubRole.GENERAL_SECRETARY, ClubRole.CASHIER, ClubRole.SPORTS_SECRETARY, ClubRole.SOCIAL_WELFARE_SECRETARY] },
  { group: 'যোগাযোগ ও সভা', feature: 'ডকুমেন্ট ভল্টে নথি আপলোড ও আর্কাইভ', allowed: [ClubRole.PRESIDENT, ClubRole.GENERAL_SECRETARY, ClubRole.CASHIER, ClubRole.SPORTS_SECRETARY, ClubRole.SOCIAL_WELFARE_SECRETARY] },
  { group: 'যোগাযোগ ও সভা', feature: 'সরাসরি SMS পাঠানো', allowed: [ClubRole.PRESIDENT, ClubRole.GENERAL_SECRETARY, ClubRole.CASHIER] },
  { group: 'খেলা ও সম্পদ', feature: 'খেলা, টুর্নামেন্ট ও সম্পদের তালিকা দেখা', allowed: ROLE_ORDER },
  { group: 'খেলা ও সম্পদ', feature: 'খেলার জিনিস ও সাধারণ সম্পদ ইস্যু/ফেরত', allowed: [ClubRole.PRESIDENT, ClubRole.GENERAL_SECRETARY, ClubRole.SPORTS_SECRETARY, ClubRole.CASHIER] },
  { group: 'নিরাপত্তা ও স্বচ্ছতা', feature: 'অডিট লগ দেখা', allowed: [ClubRole.PRESIDENT, ClubRole.GENERAL_SECRETARY, ClubRole.CASHIER, ClubRole.SPORTS_SECRETARY, ClubRole.SOCIAL_WELFARE_SECRETARY] },
  { group: 'নিরাপত্তা ও স্বচ্ছতা', feature: 'পাবলিক ক্লাব পেজ প্রকাশ / আপডেট', allowed: [ClubRole.PRESIDENT, ClubRole.GENERAL_SECRETARY] },
];

export function PermissionsMatrixPage() {
  return (
    <div className="space-y-4 pb-8">
      <section className="glass-surface rounded-[24px] p-5">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-emerald-100 text-[#065F46]">
            <ShieldCheck className="h-6 w-6" />
          </div>
          <div>
            <h1 className="text-xl font-bold text-[#10231C]">ভূমিকা ও অনুমতি ম্যাট্রিক্স</h1>
            <p className="text-xs text-[#47635A]">
              কোন পদবির সদস্য ক্লাবে কী কী কাজ করতে পারবেন তার স্বচ্ছ তালিকা।
            </p>
          </div>
        </div>
      </section>

      <section className="list-card overflow-hidden rounded-[24px] p-4">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[760px] border-collapse text-left text-xs">
            <thead>
              <tr className="border-b-2 border-[#065F46]/20 bg-emerald-50/70">
                <th className="sticky left-0 bg-emerald-50 px-3 py-3 text-sm font-bold text-[#065F46]">
                  কাজের বিবরণ
                </th>
                {ROLE_ORDER.map((r) => (
                  <th key={r} className="px-2 py-3 text-center font-bold text-[#10231C]">
                    {ROLE_META[r].label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-[#10231C]/8">
              {MATRIX.map((row) => (
                <tr key={row.feature} className="hover:bg-emerald-50/35">
                  <td className="px-3 py-3 font-semibold text-[#10231C]">
                    <span className="block text-[10px] font-bold text-[#47635A]">
                      {row.group}
                    </span>
                    {row.feature}
                  </td>
                  {ROLE_ORDER.map((r) => {
                    const ok = row.allowed.includes(r);
                    return (
                      <td key={r} className="px-2 py-3 text-center">
                        {ok ? (
                          <span className="inline-flex h-7 w-7 items-center justify-center rounded-full bg-emerald-100 text-[#065F46]">
                            <Check className="h-4 w-4" />
                          </span>
                        ) : (
                          <span className="inline-flex h-7 w-7 items-center justify-center rounded-full bg-slate-100 text-slate-400">
                            <Minus className="h-3.5 w-3.5" />
                          </span>
                        )}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
