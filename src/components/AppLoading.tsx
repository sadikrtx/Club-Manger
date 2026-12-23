import { BrandMark } from './BrandMark';
import { OFFICIAL_CLUB_NAME_BN, OFFICIAL_CLUB_NAME_EN } from '../types/club';

export function AppLoading() {
  return (
    <div className="relative flex min-h-dvh flex-col items-center justify-center p-6">
      <div className="glass-surface flex w-full max-w-xs flex-col items-center rounded-[24px] px-6 py-8 text-center">
        <BrandMark size="lg" />
        <p className="mt-4 text-base font-bold text-[#10231C]">{OFFICIAL_CLUB_NAME_EN}</p>
        <p className="mt-0.5 text-sm text-[#47635A]">{OFFICIAL_CLUB_NAME_BN}</p>
        <div
          className="mt-6 h-8 w-8 rounded-full border-3 border-[#059669]/20 border-t-[#059669] animate-spin"
          aria-hidden="true"
        />
        <p className="mt-3 text-sm font-medium text-[#47635A]">অ্যাপ লোড হচ্ছে…</p>
      </div>
    </div>
  );
}
