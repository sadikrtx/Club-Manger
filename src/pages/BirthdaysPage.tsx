import { Link } from 'react-router-dom';
import { Cake, MessageCircle, Phone } from 'lucide-react';
import { useCardApplication } from '../context/CardApplicationContext';
import { useMembers } from '../context/MembersContext';
import { ROLE_META } from '../lib/roles';
import { buildWhatsAppShareUrl } from '../lib/share';

export function BirthdaysPage() {
  const { upcomingBirthdays } = useCardApplication();
  const { photoMap } = useMembers();

  const todayList = upcomingBirthdays.filter((b) => b.isToday);
  const nextList = upcomingBirthdays.filter((b) => !b.isToday);

  return (
    <div className="space-y-4 pb-8">
      <section className="glass-surface rounded-[24px] p-5">
        <div className="flex items-center gap-3">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-amber-100 text-amber-700">
            <Cake className="h-5 w-5" />
          </span>
          <div>
            <h1 className="text-xl font-bold text-[#10231C]">আজকের জন্মদিন</h1>
            <p className="text-sm text-[#47635A]">
              আজ ও আগামী ৭ দিনের জন্মদিনের তালিকা
            </p>
          </div>
        </div>
      </section>

      {upcomingBirthdays.length === 0 ? (
        <div className="rounded-[24px] border border-[#10231C]/8 bg-white/95 p-8 text-center shadow-sm">
          <Cake className="mx-auto h-10 w-10 text-amber-300" />
          <p className="mt-3 text-base font-bold text-[#10231C]">
            আজ বা আগামী ৭ দিনে কারো জন্মদিন নেই
          </p>
          <p className="mt-1 text-sm text-[#47635A]">
            সদস্য প্রোফাইলে জন্মতারিখ যুক্ত থাকলে এখানে স্বয়ংক্রিয়ভাবে দেখাবে।
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {todayList.length > 0 && (
            <section className="space-y-2.5">
              <h2 className="px-1 text-sm font-bold text-amber-800">
                আজ জন্মদিন ({todayList.length})
              </h2>
              <div className="space-y-2.5 lg:grid lg:grid-cols-2 lg:gap-3.5 lg:space-y-0 xl:grid-cols-3">
              {todayList.map(({ member }) => {
                const photoUrl = member.hasPhoto ? photoMap[member.id] : null;
                return (
                  <div
                    key={member.id}
                    className="card-hover flex items-center justify-between gap-3 rounded-[22px] border border-amber-200 bg-amber-50/90 p-3.5 shadow-sm"
                  >
                    <Link
                      to={`/members/${member.id}`}
                      className="flex min-w-0 flex-1 items-center gap-3"
                    >
                      <div className="h-12 w-12 shrink-0 overflow-hidden rounded-full bg-amber-200 ring-2 ring-white">
                        {photoUrl ? (
                          <img
                            src={photoUrl}
                            alt={member.name}
                            className="h-full w-full object-cover"
                          />
                        ) : (
                          <div className="flex h-full w-full items-center justify-center text-lg font-bold text-amber-900">
                            {(member.name.trim()[0] || '?').toUpperCase()}
                          </div>
                        )}
                      </div>
                      <div className="min-w-0">
                        <p className="truncate text-base font-bold text-[#10231C]">
                          {member.name}
                        </p>
                        <p className="text-xs text-amber-800">
                          {ROLE_META[member.role]?.label || 'সদস্য'} · শুভ জন্মদিন!
                        </p>
                      </div>
                    </Link>
                    {member.mobile && (
                      <div className="flex shrink-0 items-center gap-1.5">
                        <a
                          href={buildWhatsAppShareUrl(
                            `শুভ জন্মদিন, ${member.name}! আপনার সুস্বাস্থ্য, আনন্দ ও উজ্জ্বল ভবিষ্যৎ কামনা করি। — ক্লাব পরিবার`,
                            member.mobile,
                          )}
                          target="_blank"
                          rel="noreferrer"
                          className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#059669] text-white"
                          aria-label="WhatsApp-এ শুভেচ্ছা পাঠান"
                          title="WhatsApp-এ শুভেচ্ছা"
                        >
                          <MessageCircle className="h-4 w-4" />
                        </a>
                        <a
                          href={`tel:${member.mobile}`}
                          className="flex h-11 w-11 items-center justify-center rounded-xl bg-amber-600 text-white"
                          aria-label="কল করুন"
                        >
                          <Phone className="h-4 w-4" />
                        </a>
                      </div>
                    )}
                  </div>
                );
              })}
              </div>
            </section>
          )}

          {nextList.length > 0 && (
            <section className="space-y-2.5">
              <h2 className="px-1 text-sm font-bold text-[#47635A]">
                আগামী ৭ দিনে ({nextList.length})
              </h2>
              <div className="space-y-2.5 lg:grid lg:grid-cols-2 lg:gap-3.5 lg:space-y-0 xl:grid-cols-3">
              {nextList.map(({ member, daysUntil, nextDateLabel }) => {
                const photoUrl = member.hasPhoto ? photoMap[member.id] : null;
                return (
                  <div
                    key={member.id}
                    className="card-hover flex items-center justify-between gap-3 rounded-[22px] border border-[#10231C]/8 bg-white/95 p-3.5 shadow-sm"
                  >
                    <Link
                      to={`/members/${member.id}`}
                      className="flex min-w-0 flex-1 items-center gap-3"
                    >
                      <div className="h-12 w-12 shrink-0 overflow-hidden rounded-full bg-emerald-100">
                        {photoUrl ? (
                          <img
                            src={photoUrl}
                            alt={member.name}
                            className="h-full w-full object-cover"
                          />
                        ) : (
                          <div className="flex h-full w-full items-center justify-center text-lg font-bold text-emerald-900">
                            {(member.name.trim()[0] || '?').toUpperCase()}
                          </div>
                        )}
                      </div>
                      <div className="min-w-0">
                        <p className="truncate text-base font-bold text-[#10231C]">
                          {member.name}
                        </p>
                        <p className="text-xs text-[#47635A] tabular-nums">
                          {daysUntil} দিন পর · {nextDateLabel}
                        </p>
                      </div>
                    </Link>
                    {member.mobile && (
                      <a
                        href={`tel:${member.mobile}`}
                        className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700 border border-emerald-200"
                        aria-label="কল করুন"
                      >
                        <Phone className="h-4 w-4" />
                      </a>
                    )}
                  </div>
                );
              })}
              </div>
            </section>
          )}
        </div>
      )}
    </div>
  );
}
