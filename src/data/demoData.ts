import { ClubRole } from '../types/club';

export const DEMO_ROLES: { role: ClubRole; label: string }[] = [
  { role: ClubRole.PRESIDENT, label: 'সভাপতি' },
  { role: ClubRole.GENERAL_SECRETARY, label: 'সাধারণ সম্পাদক' },
  { role: ClubRole.CASHIER, label: 'ক্যাশিয়ার' },
  { role: ClubRole.SPORTS_SECRETARY, label: 'ক্রীড়া সম্পাদক' },
  { role: ClubRole.SOCIAL_WELFARE_SECRETARY, label: 'সমাজকল্যাণ সম্পাদক' },
  { role: ClubRole.MEMBER, label: 'সদস্য' },
];

export const DEMO_READ_ONLY_MESSAGE = 'ডেমোতে পরিবর্তন করা যায় না — নিজের ক্লাব খুলুন';
