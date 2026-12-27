/**
 * WhatsApp & SMS share URL builders for notices, dues reminders, events, and blood broadcasts.
 */

export function normalizeBdWhatsAppNumber(mobile?: string): string {
  const digits = (mobile || '').replace(/\D+/g, '');
  if (!digits) return '';
  if (digits.startsWith('880') && digits.length === 13) return digits;
  if (digits.startsWith('01') && digits.length === 11) return `88${digits}`;
  if (digits.startsWith('1') && digits.length === 10) return `880${digits}`;
  return digits;
}

export function buildWhatsAppShareUrl(message: string, mobile?: string): string {
  const phone = normalizeBdWhatsAppNumber(mobile);
  const encoded = encodeURIComponent(message);
  return phone ? `https://wa.me/${phone}?text=${encoded}` : `https://wa.me/?text=${encoded}`;
}

export function buildSmsShareUrl(message: string, mobile?: string): string {
  const digits = (mobile || '').replace(/\D+/g, '');
  const encoded = encodeURIComponent(message);
  return digits ? `sms:${digits}?body=${encoded}` : `sms:?body=${encoded}`;
}

export function buildDuesReminderText(params: {
  clubName: string;
  memberName: string;
  dueAmount: number;
  unpaidMonthsCount: number;
  payMethods?: string;
}): string {
  return [
    `আসসালামু আলাইকুম ${params.memberName},`,
    `${params.clubName}-এর আপনার বকেয়া চাঁদার পরিমাণ ${params.dueAmount} টাকা (${params.unpaidMonthsCount} মাস বাকি)।`,
    params.payMethods ? `পরিশোধের মাধ্যম: ${params.payMethods}` : 'পরিশোধের মাধ্যম: নগদ / বিকাশ / নগদ (Nagad)',
    'অনুগ্রহ করে দ্রুত পরিশোধ করার অনুরোধ করা হলো। ধন্যবাদ।',
  ].join('\n');
}

export function buildBloodNeedBroadcastText(params: {
  clubName: string;
  bloodGroup: string;
  patientInfo: string;
  hospital: string;
  contactMobile: string;
  neededTime?: string;
}): string {
  return [
    `জরুরি রক্তের প্রয়োজন (${params.bloodGroup})`,
    `রোগী/বিবরণ: ${params.patientInfo}`,
    `হাসপাতাল: ${params.hospital}`,
    params.neededTime ? `সময়: ${params.neededTime}` : '',
    `যোগাযোগ: ${params.contactMobile}`,
    `— ${params.clubName}`,
  ]
    .filter(Boolean)
    .join('\n');
}

/**
 * Resolves/rejects with a timeout error if a promise hangs (e.g. iframe navigator.share or slow fetch).
 */
export function withTimeout<T>(promise: Promise<T>, ms: number, label = 'timeout'): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = window.setTimeout(() => reject(new Error(label)), ms);
    promise.then(
      (value) => {
        window.clearTimeout(timer);
        resolve(value);
      },
      (err) => {
        window.clearTimeout(timer);
        reject(err);
      },
    );
  });
}

/**
 * Copies text reliably even inside restricted iframes where navigator.clipboard may be blocked.
 */
export async function copyTextSafe(text: string): Promise<boolean> {
  try {
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      await withTimeout(navigator.clipboard.writeText(text), 2000, 'clipboard_timeout');
      return true;
    }
  } catch {
    // Fall through to legacy textarea copy
  }
  try {
    if (typeof document === 'undefined') return false;
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.left = '-9999px';
    ta.style.top = '0';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.focus();
    ta.select();
    ta.setSelectionRange(0, text.length);
    const ok = document.execCommand('copy');
    document.body.removeChild(ta);
    return ok;
  } catch {
    return false;
  }
}

