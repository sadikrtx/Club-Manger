import { useState, type FormEvent } from 'react';
import { ExternalLink, Eye, EyeOff, Globe, Link2, Pencil, Plus, Trash2 } from 'lucide-react';
import { BottomSheet } from './BottomSheet';
import {
  QUICK_LINK_MAX_CUSTOM,
  QUICK_LINK_MAX_NAME,
  QUICK_LINK_MAX_URL,
  emptyClubQuickLinks,
  getSafePublicFacebookLinks,
  resolveVisibleClubQuickLinks,
  saveClubQuickLinks,
  useClubQuickLinks,
  type ClubCustomQuickLink,
  type ClubQuickLinksData,
  type QuickLinkIconKey,
} from '../lib/clubQuickLinks';

function BrandGlyph({ icon, className = 'h-4 w-4' }: { icon: QuickLinkIconKey; className?: string }) {
  switch (icon) {
    case 'messenger':
      return (
        <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
          <path d="M12 2C6.477 2 2 6.145 2 11.243c0 2.912 1.447 5.51 3.708 7.21V22l3.39-1.86c.9.248 1.857.382 2.902.382 5.523 0 10-4.145 10-9.243S17.523 2 12 2zm1.007 12.444l-2.55-2.722-4.977 2.722 5.475-5.812 2.612 2.722 4.915-2.722-5.475 5.812z" />
        </svg>
      );
    case 'whatsapp':
      return (
        <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
          <path d="M12.04 2C6.58 2 2.13 6.45 2.13 11.91c0 1.75.46 3.45 1.32 4.95L2.05 22l5.25-1.38c1.45.79 3.08 1.21 4.74 1.21 5.46 0 9.91-4.45 9.91-9.91C21.95 6.45 17.5 2 12.04 2zm5.79 14.07c-.24.68-1.41 1.3-1.95 1.38-.5.07-1.13.1-1.82-.12-.42-.13-.96-.31-1.65-.61-2.9-1.25-4.79-4.18-4.93-4.37-.14-.19-1.18-1.57-1.18-2.99 0-1.42.74-2.12 1.01-2.41.27-.29.58-.36.78-.36.19 0 .39 0 .56.01.18.01.42-.07.66.5.24.58.82 2.01.9 2.15.07.14.12.31.02.5-.1.19-.14.31-.29.48-.14.17-.3.38-.43.51-.14.14-.29.3-.13.58.17.29.74 1.22 1.59 1.98 1.09.97 2.01 1.27 2.3 1.42.29.14.46.12.63-.07.17-.19.72-.84.91-1.13.19-.29.39-.24.65-.14.27.1 1.69.8 1.98.94.29.14.48.22.55.34.07.12.07.7-.17 1.38z" />
        </svg>
      );
    case 'facebookPage':
      return (
        <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
          <path d="M13.5 22v-8h2.7l.4-3h-3.1V9.1c0-.87.24-1.46 1.5-1.46h1.6V4.96c-.28-.04-1.24-.12-2.36-.12-2.33 0-3.94 1.42-3.94 4.04V11H7.6v3h2.7v8h3.2z" />
        </svg>
      );
    case 'facebookGroup':
      return (
        <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
          <path d="M16 11c1.66 0 2.99-1.34 2.99-3S17.66 5 16 5s-3 1.34-3 3 1.34 3 3 3zM8 11c1.66 0 2.99-1.34 2.99-3S9.66 5 8 5 5 6.34 5 8s1.34 3 3 3zm0 2c-2.33 0-7 1.17-7 3.5V19h14v-2.5c0-2.33-4.67-3.5-7-3.5zm8 0c-.29 0-.62.02-.97.05 1.16.84 1.97 1.97 1.97 3.45V19h6v-2.5c0-2.33-4.67-3.5-7-3.5z" />
        </svg>
      );
    case 'youtube':
      return (
        <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
          <path d="M21.58 7.19a2.51 2.51 0 0 0-1.77-1.77C18.25 5 12 5 12 5s-6.25 0-7.81.42A2.51 2.51 0 0 0 2.42 7.2 26.2 26.2 0 0 0 2 12a26.2 26.2 0 0 0 .42 4.81 2.51 2.51 0 0 0 1.77 1.77C5.75 19 12 19 12 19s6.25 0 7.81-.42a2.51 2.51 0 0 0 1.77-1.77A26.2 26.2 0 0 0 22 12a26.2 26.2 0 0 0-.42-4.81zM10 15V9l5.2 3L10 15z" />
        </svg>
      );
    case 'instagram':
      return (
        <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
          <path d="M12 2.16c3.2 0 3.58.01 4.85.07 1.17.05 1.8.25 2.23.41.56.22.96.48 1.38.9.42.42.68.82.9 1.38.16.43.36 1.06.41 2.23.06 1.27.07 1.65.07 4.85s-.01 3.58-.07 4.85c-.05 1.17-.25 1.8-.41 2.23a3.7 3.7 0 0 1-.9 1.38c-.42.42-.82.68-1.38.9-.43.16-1.06.36-2.23.41-1.27.06-1.65.07-4.85.07s-3.58-.01-4.85-.07c-1.17-.05-1.8-.25-2.23-.41a3.7 3.7 0 0 1-1.38-.9 3.7 3.7 0 0 1-.9-1.38c-.16-.43-.36-1.06-.41-2.23C2.17 15.58 2.16 15.2 2.16 12s.01-3.58.07-4.85c.05-1.17.25-1.8.41-2.23.22-.56.48-.96.9-1.38.42-.42.82-.68 1.38-.9.43-.16 1.06-.36 2.23-.41C8.42 2.17 8.8 2.16 12 2.16zm0 4.62a5.22 5.22 0 1 0 0 10.44 5.22 5.22 0 0 0 0-10.44zm0 8.6a3.38 3.38 0 1 1 0-6.76 3.38 3.38 0 0 1 0 6.76zm6.64-8.81a1.22 1.22 0 1 1-2.44 0 1.22 1.22 0 0 1 2.44 0z" />
        </svg>
      );
    case 'tiktok':
      return (
        <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
          <path d="M19.59 6.69a4.83 4.83 0 0 1-3.77-4.25V2h-3.45v13.67a2.89 2.89 0 1 1-2-2.76V9.4a6.34 6.34 0 1 0 5.45 6.27V8.76a8.24 8.24 0 0 0 4.82 1.54V6.85a4.8 4.8 0 0 1-1.05-.16z" />
        </svg>
      );
    case 'telegram':
      return (
        <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
          <path d="M21.9 4.6L18.7 19.7c-.24 1.08-.88 1.35-1.78.84l-4.9-3.61-2.36 2.27c-.26.26-.48.48-.98.48l.35-4.99 9.09-8.22c.4-.35-.09-.54-.61-.2L5.26 13.4.44 11.9c-1.05-.33-1.07-1.05.22-1.55L19.5 3.1c.87-.32 1.64.2 1.4 1.5z" />
        </svg>
      );
    default:
      return <Globe className={className} />;
  }
}

function brandButtonStyle(icon: QuickLinkIconKey): string {
  switch (icon) {
    case 'messenger':
      return 'border-sky-200 bg-sky-50 text-[#0084FF] hover:bg-sky-100';
    case 'whatsapp':
      return 'border-emerald-200 bg-emerald-50 text-[#128C7E] hover:bg-emerald-100';
    case 'facebookPage':
      return 'border-blue-200 bg-blue-50 text-[#1877F2] hover:bg-blue-100';
    case 'facebookGroup':
      return 'border-indigo-200 bg-indigo-50 text-[#1877F2] hover:bg-indigo-100';
    case 'youtube':
      return 'border-rose-200 bg-rose-50 text-[#FF0000] hover:bg-rose-100';
    case 'instagram':
      return 'border-pink-200 bg-pink-50 text-[#E1306C] hover:bg-pink-100';
    case 'tiktok':
      return 'border-slate-300 bg-slate-100 text-slate-900 hover:bg-slate-200';
    case 'telegram':
      return 'border-sky-200 bg-sky-50 text-[#229ED9] hover:bg-sky-100';
    default:
      return 'border-[#065F46]/15 bg-[#F3F6F5] text-[#065F46] hover:bg-emerald-50';
  }
}

/**
 * Clean row of club quick links for members (Home dashboard, Member list, Club profile).
 * Renders nothing if no link is added and shown.
 */
export function ClubQuickLinksRow({
  clubId,
  className = '',
  compact = false,
}: {
  clubId: string | null | undefined;
  className?: string;
  compact?: boolean;
}) {
  const { links } = useClubQuickLinks(clubId);
  const items = resolveVisibleClubQuickLinks(links);
  if (items.length === 0) return null;

  return (
    <div className={`flex flex-wrap items-center gap-2 ${className}`}>
      {items.map((item) => (
        <a
          key={item.key}
          href={item.url}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={item.label}
          title={item.label}
          className={`tap-scale inline-flex items-center gap-1.5 rounded-xl border font-bold transition-colors ${brandButtonStyle(item.icon)} ${
            compact ? 'min-h-[34px] px-2.5 text-[11px]' : 'min-h-[40px] px-3.5 text-xs'
          }`}
        >
          <BrandGlyph icon={item.icon} className={compact ? 'h-3.5 w-3.5 shrink-0' : 'h-4 w-4 shrink-0'} />
          <span className="max-w-[130px] truncate">{item.label}</span>
        </a>
      ))}
    </div>
  );
}

/**
 * Compact Messenger + WhatsApp buttons for the top of the Chat tab.
 * Renders nothing if neither is added and shown.
 */
export function ClubChatExternalButtons({
  clubId,
  className = '',
}: {
  clubId: string | null | undefined;
  className?: string;
}) {
  const { links } = useClubQuickLinks(clubId);
  const items = resolveVisibleClubQuickLinks(links, { only: ['messenger', 'whatsapp'] });
  if (items.length === 0) return null;

  return (
    <div className={`flex flex-wrap items-center gap-1.5 ${className}`}>
      {items.map((item) => (
        <a
          key={item.key}
          href={item.url}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={item.label}
          className={`tap-scale inline-flex min-h-[34px] items-center gap-1.5 rounded-xl border px-3 text-[11px] font-bold transition-colors ${brandButtonStyle(item.icon)}`}
        >
          <BrandGlyph icon={item.icon} className="h-3.5 w-3.5 shrink-0" />
          <span>{item.label}</span>
          <ExternalLink className="h-3 w-3 opacity-60" />
        </a>
      ))}
    </div>
  );
}

/**
 * Public Club Page Facebook-only links row.
 * NEVER displays Messenger, WhatsApp, YouTube, or custom links.
 */
export function PublicClubFacebookLinks({
  links,
}: {
  links: unknown;
}) {
  const safe = getSafePublicFacebookLinks(links);
  const items: Array<{ key: string; label: string; url: string; icon: QuickLinkIconKey }> = [];
  if (safe.facebookPage) {
    items.push({ key: 'facebookPage', label: 'Facebook পেজ', url: safe.facebookPage, icon: 'facebookPage' });
  }
  if (safe.facebookGroup) {
    items.push({ key: 'facebookGroup', label: 'Facebook গ্রুপ', url: safe.facebookGroup, icon: 'facebookGroup' });
  }
  if (items.length === 0) return null;

  return (
    <div className="flex flex-wrap items-center justify-center gap-2">
      {items.map((item) => (
        <a
          key={item.key}
          href={item.url}
          target="_blank"
          rel="noopener noreferrer"
          className={`tap-scale inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border px-3.5 text-xs font-bold transition-colors ${brandButtonStyle(item.icon)}`}
        >
          <BrandGlyph icon={item.icon} className="h-4 w-4 shrink-0" />
          <span>{item.label}</span>
        </a>
      ))}
    </div>
  );
}

function VisibilityToggle({
  checked,
  onChange,
  label,
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  label: string;
}) {
  return (
    <button
      type="button"
      onClick={() => onChange(!checked)}
      aria-pressed={checked}
      aria-label={`${label} ${checked ? 'লুকান' : 'দেখান'}`}
      className={`tap-scale inline-flex min-h-[34px] shrink-0 items-center gap-1 rounded-xl border px-2.5 text-[11px] font-bold transition-colors ${
        checked
          ? 'border-[#059669]/25 bg-[#ECFDF5] text-[#065F46]'
          : 'border-[#10231C]/12 bg-[#F3F6F5] text-[#47635A]'
      }`}
    >
      {checked ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
      <span>{checked ? 'দৃশ্যমান' : 'লুকানো'}</span>
    </button>
  );
}

/**
 * Full Club Quick Links card with president/authorized editor BottomSheet.
 * Label + control only — zero extra helper text.
 */
export function ClubQuickLinksCard({
  clubId,
  slug,
  updatedBy,
  canEdit,
  onNotice,
}: {
  clubId: string;
  slug?: string | null;
  updatedBy?: string | null;
  canEdit: boolean;
  onNotice: (type: 'success' | 'error', text: string) => void;
}) {
  const { links } = useClubQuickLinks(clubId);
  const visibleItems = resolveVisibleClubQuickLinks(links);

  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<ClubQuickLinksData>(() => emptyClubQuickLinks(clubId));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!canEdit && visibleItems.length === 0) return null;

  const openEditor = () => {
    const src = links || emptyClubQuickLinks(clubId);
    setDraft({
      ...src,
      clubId,
      customLinks: (src.customLinks || []).map((c) => ({ ...c })),
    });
    setError(null);
    setOpen(true);
  };

  const handleAddCustom = () => {
    if (draft.customLinks.length >= QUICK_LINK_MAX_CUSTOM) return;
    const id = `l_${Date.now().toString(36)}_${draft.customLinks.length}`;
    setDraft((prev) => ({
      ...prev,
      customLinks: [...prev.customLinks, { id, name: '', url: '', show: true }],
    }));
  };

  const handleUpdateCustom = (idx: number, patch: Partial<ClubCustomQuickLink>) => {
    setDraft((prev) => ({
      ...prev,
      customLinks: prev.customLinks.map((row, i) => (i === idx ? { ...row, ...patch } : row)),
    }));
  };

  const handleRemoveCustom = (idx: number) => {
    setDraft((prev) => ({
      ...prev,
      customLinks: prev.customLinks.filter((_, i) => i !== idx),
    }));
  };

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    if (!canEdit || !updatedBy) return;
    setError(null);
    setSaving(true);
    try {
      const res = await saveClubQuickLinks({
        clubId,
        slug,
        draft,
        updatedBy,
      });
      if (!res.ok) {
        setError(res.error);
        return;
      }
      setOpen(false);
      onNotice('success', 'ক্লাবের লিংক সংরক্ষণ করা হয়েছে।');
    } catch {
      setError('সংরক্ষণ করা যায়নি।');
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <section className="list-card rounded-[22px] p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-emerald-100 text-emerald-700">
              <Link2 className="h-5 w-5" />
            </div>
            <h2 className="text-sm font-bold text-[#10231C]">ক্লাব কুইক লিংক</h2>
          </div>
          {canEdit && (
            <button
              type="button"
              onClick={openEditor}
              className="tap-scale inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-[#059669] px-3.5 text-xs font-bold text-white hover:bg-[#065F46]"
            >
              <Pencil className="h-3.5 w-3.5" />
              <span>{visibleItems.length > 0 ? 'সম্পাদনা' : 'লিংক যোগ করুন'}</span>
            </button>
          )}
        </div>

        {visibleItems.length > 0 && (
          <div className="mt-3 flex flex-wrap items-center gap-2">
            {visibleItems.map((item) => (
              <a
                key={item.key}
                href={item.url}
                target="_blank"
                rel="noopener noreferrer"
                className={`tap-scale inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border px-3.5 text-xs font-bold transition-colors ${brandButtonStyle(item.icon)}`}
              >
                <BrandGlyph icon={item.icon} className="h-4 w-4 shrink-0" />
                <span className="max-w-[140px] truncate">{item.label}</span>
              </a>
            ))}
          </div>
        )}
      </section>

      <BottomSheet
        open={open}
        size="lg"
        onClose={() => {
          if (!saving) setOpen(false);
        }}
        title="ক্লাব কুইক লিংক"
        footer={
          <div className="grid grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => setOpen(false)}
              disabled={saving}
              className="tap-scale min-h-[48px] rounded-2xl border border-[#10231C]/15 bg-white px-4 text-sm font-semibold text-[#47635A] disabled:opacity-60"
            >
              বাতিল
            </button>
            <button
              type="submit"
              form="club-quick-links-form"
              disabled={saving}
              className="tap-scale min-h-[48px] rounded-2xl bg-[#059669] px-4 text-sm font-bold text-white hover:bg-[#065F46] disabled:opacity-60"
            >
              {saving ? 'সংরক্ষণ হচ্ছে…' : 'সংরক্ষণ করুন'}
            </button>
          </div>
        }
      >
        <form id="club-quick-links-form" onSubmit={handleSave} className="space-y-4">
          {error && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-semibold text-rose-800">
              {error}
            </div>
          )}

          {(
            [
              {
                key: 'messenger',
                showKey: 'showMessenger',
                label: 'Messenger গ্রুপ চ্যাট লিংক',
                placeholder: 'https://m.me/j/...',
                icon: 'messenger',
              },
              {
                key: 'whatsapp',
                showKey: 'showWhatsapp',
                label: 'WhatsApp গ্রুপ লিংক',
                placeholder: 'https://chat.whatsapp.com/...',
                icon: 'whatsapp',
              },
              {
                key: 'facebookPage',
                showKey: 'showFacebookPage',
                label: 'Facebook পেজ লিংক',
                placeholder: 'https://facebook.com/...',
                icon: 'facebookPage',
              },
              {
                key: 'facebookGroup',
                showKey: 'showFacebookGroup',
                label: 'Facebook গ্রুপ লিংক',
                placeholder: 'https://facebook.com/groups/...',
                icon: 'facebookGroup',
              },
              {
                key: 'youtube',
                showKey: 'showYoutube',
                label: 'YouTube / অন্য লিংক',
                placeholder: 'https://youtube.com/...',
                icon: 'youtube',
              },
            ] as const
          ).map((field) => (
            <div key={field.key} className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor={`cql-${field.key}`}
                  className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#10231C]"
                >
                  <BrandGlyph icon={field.icon} className="h-4 w-4 text-[#059669]" />
                  <span>{field.label}</span>
                </label>
                <VisibilityToggle
                  checked={draft[field.showKey]}
                  onChange={(next) => setDraft((prev) => ({ ...prev, [field.showKey]: next }))}
                  label={field.label}
                />
              </div>
              <input
                id={`cql-${field.key}`}
                type="url"
                inputMode="url"
                maxLength={QUICK_LINK_MAX_URL}
                value={draft[field.key]}
                onChange={(e) => setDraft((prev) => ({ ...prev, [field.key]: e.target.value }))}
                placeholder={field.placeholder}
                className="min-h-[46px] w-full rounded-xl border border-[#065F46]/15 bg-white px-3.5 text-sm text-[#10231C] placeholder:text-[#47635A]/50 focus:border-[#059669] focus:outline-none focus:ring-2 focus:ring-[#059669]/20"
              />
            </div>
          ))}

          {/* Custom Links */}
          <div className="space-y-2.5 border-t border-[#10231C]/10 pt-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-sm font-bold text-[#10231C]">অতিরিক্ত লিংক</span>
              {draft.customLinks.length < QUICK_LINK_MAX_CUSTOM && (
                <button
                  type="button"
                  onClick={handleAddCustom}
                  className="tap-scale inline-flex min-h-[34px] items-center gap-1 rounded-xl border border-[#059669]/25 bg-[#ECFDF5] px-3 text-xs font-bold text-[#065F46]"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>যোগ করুন</span>
                </button>
              )}
            </div>

            {draft.customLinks.map((row, idx) => (
              <div
                key={row.id}
                className="space-y-2 rounded-2xl border border-[#10231C]/10 bg-[#F3F6F5]/60 p-3"
              >
                <div className="flex items-center justify-between gap-2">
                  <input
                    type="text"
                    maxLength={QUICK_LINK_MAX_NAME}
                    value={row.name}
                    onChange={(e) => handleUpdateCustom(idx, { name: e.target.value })}
                    placeholder="নাম (যেমন: Instagram)"
                    className="min-h-[40px] min-w-0 flex-1 rounded-xl border border-[#065F46]/15 bg-white px-3 text-sm"
                  />
                  <VisibilityToggle
                    checked={row.show}
                    onChange={(next) => handleUpdateCustom(idx, { show: next })}
                    label={row.name || 'লিংক'}
                  />
                  <button
                    type="button"
                    onClick={() => handleRemoveCustom(idx)}
                    aria-label="মুছুন"
                    className="tap-scale flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-rose-50 text-rose-700 hover:bg-rose-100"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
                <input
                  type="url"
                  inputMode="url"
                  maxLength={QUICK_LINK_MAX_URL}
                  value={row.url}
                  onChange={(e) => handleUpdateCustom(idx, { url: e.target.value })}
                  placeholder="https://..."
                  className="min-h-[40px] w-full rounded-xl border border-[#065F46]/15 bg-white px-3 text-sm"
                />
              </div>
            ))}
          </div>
        </form>
      </BottomSheet>
    </>
  );
}
