import { Printer, X } from 'lucide-react';
import { formatDateBnEn, formatMoney } from '../lib/finance';
import { getPaymentMethodLabel } from '../types/finance';
import { OFFICIAL_CLUB_NAME_BN, OFFICIAL_CLUB_NAME_EN } from '../types/club';

export interface ReceiptData {
  receiptNumber: string;
  title: string;
  memberName?: string;
  memberNumber?: string;
  amount: number;
  date: string;
  paymentMethod?: string;
  category?: string;
  fundName?: string;
  note?: string;
  collectedBy?: string;
  clubNameBn?: string;
  clubNameEn?: string;
}

interface PrintableReceiptSheetProps {
  receipt: ReceiptData | null;
  onClose: () => void;
}

export function PrintableReceiptSheet({ receipt, onClose }: PrintableReceiptSheetProps) {
  if (!receipt) return null;

  const clubBn = receipt.clubNameBn || OFFICIAL_CLUB_NAME_BN;
  const clubEn = receipt.clubNameEn || OFFICIAL_CLUB_NAME_EN;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label="টাকার রসিদ"
    >
      <div className="w-full max-w-md overflow-hidden rounded-[24px] bg-white text-[#10231C] shadow-2xl">
        <div className="no-print flex items-center justify-between border-b border-[#10231C]/10 px-5 py-3.5">
          <h3 className="text-base font-bold">টাকার রসিদ</h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="বন্ধ করুন"
            className="flex h-10 w-10 items-center justify-center rounded-xl text-[#47635A] hover:bg-emerald-50"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="p-6 space-y-5">
          <div className="print-hero rounded-2xl bg-[#065F46] p-4 text-center text-white">
            <p className="text-lg font-bold leading-snug">{clubBn}</p>
            <p className="text-xs opacity-85">{clubEn}</p>
            <p className="mt-2 inline-block rounded-lg bg-white/15 px-3 py-1 text-xs font-bold tracking-wide">
              অফিসিয়াল মানি রসিদ
            </p>
          </div>

          <div className="grid grid-cols-2 gap-3 text-sm">
            <div>
              <p className="text-xs text-[#47635A]">রসিদ নম্বর</p>
              <p className="font-bold tabular-nums">{receipt.receiptNumber}</p>
            </div>
            <div className="text-right">
              <p className="text-xs text-[#47635A]">তারিখ</p>
              <p className="font-bold tabular-nums">{formatDateBnEn(receipt.date)}</p>
            </div>
          </div>

          <div className="divide-y divide-[#10231C]/10 rounded-2xl border border-[#10231C]/10 bg-emerald-50/40 px-4">
            <div className="flex items-center justify-between py-2.5 text-sm">
              <span className="text-[#47635A]">বিবরণ</span>
              <span className="font-bold text-right">{receipt.title}</span>
            </div>
            {receipt.memberName && (
              <div className="flex items-center justify-between py-2.5 text-sm">
                <span className="text-[#47635A]">সদস্য</span>
                <span className="font-semibold text-right">
                  {receipt.memberName}
                  {receipt.memberNumber ? ` (#${receipt.memberNumber})` : ''}
                </span>
              </div>
            )}
            {receipt.fundName && (
              <div className="flex items-center justify-between py-2.5 text-sm">
                <span className="text-[#47635A]">তহবিল</span>
                <span className="font-semibold">{receipt.fundName}</span>
              </div>
            )}
            {receipt.category && (
              <div className="flex items-center justify-between py-2.5 text-sm">
                <span className="text-[#47635A]">ধরন</span>
                <span className="font-semibold">{receipt.category}</span>
              </div>
            )}
            {receipt.paymentMethod && (
              <div className="flex items-center justify-between py-2.5 text-sm">
                <span className="text-[#47635A]">মাধ্যম</span>
                <span className="font-semibold">{getPaymentMethodLabel(receipt.paymentMethod)}</span>
              </div>
            )}
            {receipt.collectedBy && (
              <div className="flex items-center justify-between py-2.5 text-sm">
                <span className="text-[#47635A]">আদায়কারী</span>
                <span className="font-semibold">{receipt.collectedBy}</span>
              </div>
            )}
            <div className="flex items-center justify-between py-3 text-base">
              <span className="font-bold text-[#065F46]">মোট টাকা</span>
              <span className="text-xl font-bold tabular-nums text-[#065F46]">
                {formatMoney(receipt.amount)}
              </span>
            </div>
          </div>

          {receipt.note && (
            <p className="text-xs text-[#47635A]">মন্তব্য: {receipt.note}</p>
          )}

          <div className="flex items-center justify-between pt-4 text-[11px] text-[#47635A]">
            <span className="border-t border-dashed border-[#47635A]/50 pt-1">সদস্যের স্বাক্ষর</span>
            <span className="border-t border-dashed border-[#47635A]/50 pt-1">ক্যাশিয়ার/সভাপতি</span>
          </div>
        </div>

        <div className="no-print flex gap-3 border-t border-[#10231C]/10 bg-emerald-50/40 px-5 py-3.5">
          <button
            type="button"
            onClick={() => window.print()}
            className="tap-scale flex min-h-[48px] flex-1 items-center justify-center gap-2 rounded-xl bg-[#059669] px-4 text-sm font-bold text-white hover:bg-[#047857]"
          >
            <Printer className="h-4 w-4" />
            <span>প্রিন্ট / PDF</span>
          </button>
          <button
            type="button"
            onClick={onClose}
            className="tap-scale flex min-h-[48px] items-center justify-center rounded-xl border border-[#10231C]/15 bg-white px-4 text-sm font-bold text-[#10231C]"
          >
            বন্ধ
          </button>
        </div>
      </div>
    </div>
  );
}
