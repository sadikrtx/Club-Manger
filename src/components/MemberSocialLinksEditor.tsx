import { Eye, EyeOff, Globe, MessageCircle } from 'lucide-react';
import type { MemberSocialLinks } from '../types/club';

interface MemberSocialLinksFieldsProps {
  value: MemberSocialLinks;
  onChange: (next: MemberSocialLinks) => void;
  errors?: Partial<Record<'whatsapp' | 'facebook' | 'instagram' | 'other', string>>;
  disabled?: boolean;
}

const ROWS: Array<{
  key: 'whatsapp' | 'facebook' | 'instagram' | 'other';
  showKey: 'showWhatsapp' | 'showFacebook' | 'showInstagram' | 'showOther';
  label: string;
  placeholder: string;
  inputType: 'tel' | 'text';
  iconBg: string;
  iconText: string;
}> = [
  {
    key: 'whatsapp',
    showKey: 'showWhatsapp',
    label: 'WhatsApp নম্বর',
    placeholder: 'যেমন: 017XXXXXXXX',
    inputType: 'tel',
    iconBg: 'bg-[#E7FBF0]',
    iconText: 'text-[#15803D]',
  },
  {
    key: 'facebook',
    showKey: 'showFacebook',
    label: 'Facebook লিংক',
    placeholder: 'https://facebook.com/username',
    inputType: 'text',
    iconBg: 'bg-[#EAF3FF]',
    iconText: 'text-[#1877F2]',
  },
  {
    key: 'instagram',
    showKey: 'showInstagram',
    label: 'Instagram লিংক বা ইউজারনেম',
    placeholder: '@username বা instagram.com/...',
    inputType: 'text',
    iconBg: 'bg-[#FFF0F5]',
    iconText: 'text-[#D62976]',
  },
  {
    key: 'other',
    showKey: 'showOther',
    label: 'অন্যান্য লিংক (ওয়েব/YouTube/LinkedIn)',
    placeholder: 'https://...',
    inputType: 'text',
    iconBg: 'bg-[#ECFDF5]',
    iconText: 'text-[#065F46]',
  },
];

function FieldIcon({
  field,
}: {
  field: 'whatsapp' | 'facebook' | 'instagram' | 'other';
}) {
  if (field === 'whatsapp') return <MessageCircle className="h-4 w-4" />;
  if (field === 'facebook') {
    return (
      <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" className="h-4 w-4">
        <path d="M13.5 22v-8h2.7l.4-3h-3.1V9.1c0-.9.3-1.5 1.5-1.5h1.7V4.9c-.3 0-1.3-.1-2.5-.1-2.5 0-4.2 1.5-4.2 4.3V11H7.2v3H10v8h3.5Z" />
      </svg>
    );
  }
  if (field === 'instagram') {
    return (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="h-4 w-4">
        <rect x="3" y="3" width="18" height="18" rx="5" />
        <circle cx="12" cy="12" r="4" />
        <circle cx="17.5" cy="6.5" r="0.9" fill="currentColor" stroke="none" />
      </svg>
    );
  }
  return <Globe className="h-4 w-4" />;
}

/**
 * Editable fields for WhatsApp, Facebook, Instagram, and Other links,
 * each with an independent Show / Hide visibility toggle.
 */
export function MemberSocialLinksFields({
  value,
  onChange,
  errors,
  disabled = false,
}: MemberSocialLinksFieldsProps) {
  return (
    <div className="space-y-3">
      {ROWS.map((row) => {
        const currentVal = value[row.key] || '';
        const isShown = value[row.showKey] !== false;
        const errMsg = errors?.[row.key];

        return (
          <div
            key={row.key}
            className="rounded-2xl border border-[#065F46]/12 bg-[#F8FAF9] p-3"
          >
            <div className="mb-2 flex items-center justify-between gap-2">
              <div className="flex min-w-0 items-center gap-2">
                <span
                  className={`inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full ${row.iconBg} ${row.iconText}`}
                >
                  <FieldIcon field={row.key} />
                </span>
                <label
                  htmlFor={`social-${row.key}`}
                  className="truncate text-sm font-semibold text-[#10231C]"
                >
                  {row.label}
                </label>
              </div>
              <button
                type="button"
                disabled={disabled}
                aria-pressed={isShown}
                onClick={() => onChange({ ...value, [row.showKey]: !isShown })}
                className={`tap-scale inline-flex min-h-[34px] shrink-0 items-center gap-1.5 rounded-full border px-2.5 text-xs font-bold transition-colors disabled:opacity-50 ${
                  isShown
                    ? 'border-[#059669]/30 bg-[#ECFDF5] text-[#065F46]'
                    : 'border-slate-300 bg-white text-slate-600'
                }`}
              >
                {isShown ? (
                  <>
                    <Eye className="h-3.5 w-3.5" />
                    <span>দেখান</span>
                  </>
                ) : (
                  <>
                    <EyeOff className="h-3.5 w-3.5" />
                    <span>লুকান</span>
                  </>
                )}
              </button>
            </div>

            <input
              id={`social-${row.key}`}
              type={row.inputType}
              inputMode={row.inputType === 'tel' ? 'tel' : 'url'}
              disabled={disabled}
              maxLength={row.key === 'whatsapp' ? 30 : 300}
              value={currentVal}
              onChange={(e) => {
                const nextVal = e.target.value;
                const autoShow = !currentVal.trim() && nextVal.trim() ? true : isShown;
                onChange({
                  ...value,
                  [row.key]: nextVal,
                  [row.showKey]: autoShow,
                });
              }}
              placeholder={row.placeholder}
              className="min-h-[46px] w-full rounded-xl border border-[#065F46]/15 bg-white px-3.5 text-sm text-[#10231C] placeholder:text-[#47635A]/55 focus:border-[#059669] focus:outline-none focus:ring-2 focus:ring-[#059669]/15"
            />
            {errMsg && (
              <p className="mt-1 text-xs font-medium text-rose-700">{errMsg}</p>
            )}
          </div>
        );
      })}
    </div>
  );
}
