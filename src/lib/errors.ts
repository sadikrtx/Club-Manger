export function getAuthErrorMessage(error: unknown): string {
  const code =
    typeof error === 'object' && error !== null && 'code' in error
      ? String((error as { code?: unknown }).code ?? '')
      : '';

  switch (code) {
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
      return 'ইমেইল অথবা পাসওয়ার্ড সঠিক নয়। আবার চেষ্টা করুন।';
    case 'auth/user-not-found':
      return 'এই ইমেইলে কোনো অ্যাকাউন্ট পাওয়া যায়নি।';
    case 'auth/email-already-in-use':
      return 'এই ইমেইল দিয়ে আগেই একটি অ্যাকাউন্ট খোলা হয়েছে।';
    case 'auth/weak-password':
      return 'পাসওয়ার্ডটি খুব দুর্বল। কমপক্ষে ৬ অক্ষরের পাসওয়ার্ড দিন।';
    case 'auth/invalid-email':
      return 'সঠিক একটি ইমেইল ঠিকানা লিখুন।';
    case 'auth/too-many-requests':
      return 'অনেকবার ভুল চেষ্টা হয়েছে। কিছুক্ষণ পর আবার চেষ্টা করুন।';
    case 'auth/network-request-failed':
      return 'ইন্টারনেট সংযোগে সমস্যা হয়েছে। সংযোগ পরীক্ষা করে আবার চেষ্টা করুন।';
    case 'auth/popup-closed-by-user':
      return 'Google লগইন উইন্ডোটি বন্ধ করা হয়েছে।';
    case 'auth/popup-blocked':
      return 'ব্রাউজার পপ-আপ আটকে দিয়েছে। অনুগ্রহ করে পপ-আপ অনুমতি দিন।';
    case 'auth/account-exists-with-different-credential':
      return 'এই ইমেইলটি অন্য একটি লগইন পদ্ধতিতে নিবন্ধিত আছে।';
    case 'auth/operation-not-allowed':
      return 'ইমেইল ও পাসওয়ার্ড লগইন এখনো চালু করা হয়নি। অনুগ্রহ করে Firebase কনসোলে Email/Password চালু করুন অথবা Google দিয়ে প্রবেশ করুন।';
    case 'auth/user-disabled':
      return 'এই অ্যাকাউন্টটি সাময়িকভাবে বন্ধ আছে।';
    case 'auth/requires-recent-login':
      return 'নিরাপত্তার জন্য আবার লগইন করুন।';
    default:
      return 'দুঃখিত, কাজটি সম্পন্ন করা যায়নি। কিছুক্ষণ পর আবার চেষ্টা করুন।';
  }
}

export function getSaveErrorMessage(error: unknown): string {
  const msg = error instanceof Error ? error.message : String(error ?? '');
  if (msg.toLowerCase().includes('quota exceeded')) {
    return 'দৈনিক ডেটা সীমা পূর্ণ হয়েছে। আগামীকাল আবার চেষ্টা করুন।';
  }
  if (msg.toLowerCase().includes('permission')) {
    return 'এই কাজটি করার অনুমতি আপনার নেই।';
  }
  if (msg.toLowerCase().includes('offline') || msg.toLowerCase().includes('network')) {
    return 'ইন্টারনেট সংযোগ নেই। সংযোগ ঠিক করে আবার চেষ্টা করুন।';
  }
  return 'তথ্য সংরক্ষণ করা যায়নি। অনুগ্রহ করে আবার চেষ্টা করুন।';
}

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

export function isValidEmail(email: string): boolean {
  return /^[a-z0-9._%+\-]+@[a-z0-9.\-]+\.[a-z]{2,}$/.test(normalizeEmail(email));
}
