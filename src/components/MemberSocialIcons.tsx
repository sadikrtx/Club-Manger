import { EyeOff, Globe, Phone } from 'lucide-react';
import type { MouseEvent } from 'react';
import type { MemberSocialLinks } from '../types/club';
import {
  resolveMemberSocialLinks,
  toAsciiDigits,
  type ResolvedSocialLink,
} from '../lib/socialLinks';

function normalizeTelHref(raw?: string | null): string | null {
  if (!raw) return null;
  const cleaned = toAsciiDigits(raw).trim().replace(/[^\d+]/g, '');
  if (cleaned.replace(/\D/g, '').length < 6) return null;
  return `tel:${cleaned}`;
}

function WhatsAppIcon({ className = 'h-4 w-4' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" className={className}>
      <path d="M12.04 2C6.58 2 2.13 6.45 2.13 11.91c0 1.75.46 3.45 1.32 4.95L2.05 22l5.25-1.38c1.45.79 3.08 1.21 4.74 1.21 5.46 0 9.91-4.45 9.91-9.91 0-2.65-1.03-5.14-2.9-7.01A9.82 9.82 0 0 0 12.04 2Zm5.82 14.13c-.24.68-1.42 1.3-1.95 1.38-.5.08-1.13.11-1.82-.11-.42-.13-.96-.31-1.65-.61-2.9-1.25-4.79-4.17-4.93-4.36-.14-.19-1.17-1.56-1.17-2.98 0-1.42.74-2.11 1.01-2.4.26-.29.58-.36.77-.36h.55c.18 0 .42-.07.65.49.24.58.82 2 .89 2.14.07.15.12.32.02.51-.1.19-.14.31-.29.48-.14.17-.3.38-.43.51-.14.14-.29.3-.12.59.17.29.74 1.22 1.59 1.98 1.09.97 2.01 1.27 2.3 1.42.29.14.46.12.62-.07.17-.19.72-.84.91-1.13.19-.29.38-.24.65-.14.26.1 1.68.79 1.97.94.29.14.48.22.55.34.07.12.07.69-.17 1.37Z" />
    </svg>
  );
}

function FacebookIcon({ className = 'h-4 w-4' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" className={className}>
      <path d="M13.5 22v-8h2.7l.4-3h-3.1V9.1c0-.9.3-1.5 1.5-1.5h1.7V4.9c-.3 0-1.3-.1-2.5-.1-2.5 0-4.2 1.5-4.2 4.3V11H7.2v3H10v8h3.5Z" />
    </svg>
  );
}

function InstagramIcon({ className = 'h-4 w-4' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className={className}>
      <rect x="3" y="3" width="18" height="18" rx="5" />
      <circle cx="12" cy="12" r="4" />
      <circle cx="17.5" cy="6.5" r="0.9" fill="currentColor" stroke="none" />
    </svg>
  );
}

function getButtonTone(key: ResolvedSocialLink['key']): string {
  switch (key) {
    case 'whatsapp':
      return 'bg-[#E7FBF0] text-[#15803D] border-[#25D366]/35 hover:bg-[#25D366] hover:text-white';
    case 'facebook':
      return 'bg-[#EAF3FF] text-[#1877F2] border-[#1877F2]/25 hover:bg-[#1877F2] hover:text-white';
    case 'instagram':
      return 'bg-[#FFF0F5] text-[#D62976] border-[#E4405F]/25 hover:bg-gradient-to-tr hover:from-[#F58529] hover:via-[#DD2A7B] hover:to-[#8134AF] hover:text-white';
    default:
      return 'bg-[#ECFDF5] text-[#065F46] border-[#065F46]/20 hover:bg-[#059669] hover:text-white';
  }
}

function renderIcon(key: ResolvedSocialLink['key'], sizeClass: string) {
  switch (key) {
    case 'whatsapp':
      return <WhatsAppIcon className={sizeClass} />;
    case 'facebook':
      return <FacebookIcon className={sizeClass} />;
    case 'instagram':
      return <InstagramIcon className={sizeClass} />;
    default:
      return <Globe className={sizeClass} />;
  }
}

interface MemberSocialIconsProps {
  /** Member phone number; renders a round direct-call (tel:) button when valid. */
  mobile?: string | null;
  socialLinks?: MemberSocialLinks | null;
  memberName?: string;
  size?: 'xs' | 'sm' | 'md';
  includeHidden?: boolean;
  className?: string;
}

/**
 * Compact clickable round icon buttons beside member phone number on mobile & desktop.
 * Renders only valid call number + added (and visible) links — zero empty icons.
 */
export function MemberSocialIcons({
  mobile,
  socialLinks,
  memberName,
  size = 'sm',
  includeHidden = false,
  className = '',
}: MemberSocialIconsProps) {
  const telHref = normalizeTelHref(mobile);
  const items = resolveMemberSocialLinks(socialLinks, includeHidden);
  if (!telHref && items.length === 0) return null;

  const boxClass =
    size === 'xs'
      ? 'h-8 w-8 rounded-full'
      : size === 'md'
        ? 'h-10 w-10 rounded-full'
        : 'h-9 w-9 sm:h-8 sm:w-8 rounded-full';
  const iconClass = size === 'md' ? 'h-4.5 w-4.5' : 'h-4 w-4';

  const handleStop = (e: MouseEvent) => {
    e.stopPropagation();
  };

  return (
    <div className={`inline-flex flex-wrap items-center gap-1.5 ${className}`} onClick={handleStop}>
      {telHref && (
        <a
          href={telHref}
          onClick={handleStop}
          title={`${memberName ? `${memberName} — ` : ''}কল করুন`}
          aria-label={`${memberName ? `${memberName}-কে ` : ''}কল করুন`}
          className={`tap-scale relative inline-flex shrink-0 items-center justify-center border border-[#059669]/30 bg-[#ECFDF5] text-[#059669] transition-colors hover:bg-[#059669] hover:text-white ${boxClass}`}
        >
          <Phone className={iconClass} />
        </a>
      )}
      {items.map((item) => (
        <a
          key={item.key}
          href={item.href}
          target="_blank"
          rel="noopener noreferrer"
          onClick={handleStop}
          title={
            item.visible
              ? `${memberName ? `${memberName} — ` : ''}${item.label}`
              : `${item.label} (অন্যদের কাছে লুকানো)`
          }
          aria-label={`${memberName ? `${memberName}-এর ` : ''}${item.label}`}
          className={`tap-scale relative inline-flex shrink-0 items-center justify-center border transition-colors ${boxClass} ${getButtonTone(item.key)} ${
            item.visible ? '' : 'opacity-65 ring-1 ring-slate-300'
          }`}
        >
          {renderIcon(item.key, iconClass)}
          {!item.visible && (
            <span className="absolute -bottom-0.5 -right-0.5 flex h-3.5 w-3.5 items-center justify-center rounded-full bg-slate-700 text-white">
              <EyeOff className="h-2.5 w-2.5" />
            </span>
          )}
        </a>
      ))}
    </div>
  );
}

interface MemberSocialLinksListProps {
  socialLinks?: MemberSocialLinks | null;
  includeHidden?: boolean;
}

/**
 * Full labeled link cards for member profile pages.
 * Renders null when no links should be shown.
 */
export function MemberSocialLinksList({
  socialLinks,
  includeHidden = false,
}: MemberSocialLinksListProps) {
  const items = resolveMemberSocialLinks(socialLinks, includeHidden);
  if (items.length === 0) return null;

  return (
    <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
      {items.map((item) => (
        <a
          key={item.key}
          href={item.href}
          target="_blank"
          rel="noopener noreferrer"
          className={`tap-scale flex min-h-[54px] items-center gap-3 rounded-2xl border px-3.5 py-2.5 transition-colors ${
            item.visible
              ? 'border-[#10231C]/10 bg-white hover:bg-emerald-50/40'
              : 'border-dashed border-slate-300 bg-slate-50/80'
          }`}
        >
          <span
            className={`inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full border ${getButtonTone(item.key)}`}
          >
            {renderIcon(item.key, 'h-4.5 w-4.5')}
          </span>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5">
              <span className="text-sm font-bold text-[#10231C]">{item.label}</span>
              {!item.visible && (
                <span className="inline-flex items-center gap-1 rounded-full bg-slate-200 px-2 py-0.5 text-[10px] font-bold text-slate-700">
                  <EyeOff className="h-3 w-3" />
                  <span>লুকানো</span>
                </span>
              )}
            </div>
            <p className="truncate text-xs text-[#47635A]">{item.displayValue}</p>
          </div>
        </a>
      ))}
    </div>
  );
}
