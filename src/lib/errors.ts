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
      return 'পাসওয়ার্ডটি খুব দুর্বল। কমপক্ষে ৮ অক্ষরের পাসওয়ার্ড দিন।';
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
      return 'এই ইমেইলটি অন্য একটি লগইন পদ্ধতিতে নিবন্ধিত আছে। নিচে পাসওয়ার্ড দিয়ে একাউন্টটি যুক্ত করুন।';
    case 'auth/provider-already-linked':
      return 'এই লগইন পদ্ধতিটি ইতিমধ্যেই আপনার অ্যাকাউন্টে যুক্ত আছে।';
    case 'auth/credential-already-in-use':
      return 'এই Google বা ইমেইল অ্যাকাউন্টটি ইতিমধ্যেই অন্য একটি অ্যাকাউন্টে যুক্ত আছে।';
    case 'auth/email-change-needs-verification':
      return 'নতুন Gmail-এ পাঠানো যাচাই লিংকে ক্লিক করে ইমেইল পরিবর্তন নিশ্চিত করুন।';
    case 'auth/invalid-action-code':
      return 'লিংকটি সঠিক নয় অথবা আগেই ব্যবহার করা হয়েছে। নতুন লিংক পাঠান।';
    case 'auth/expired-action-code':
      return 'লিংকটির মেয়াদ শেষ হয়ে গেছে। নতুন করে লিংক পাঠান।';
    case 'auth/invalid-continue-uri':
    case 'auth/unauthorized-continue-uri':
      return 'ইমেইল যাচাই লিংক তৈরি করা যায়নি। ডোমেইন সেটিংস পরীক্ষা করুন।';
    case 'auth/operation-not-allowed':
      return 'ইমেইল ও পাসওয়ার্ড লগইন এখনো চালু করা হয়নি। অনুগ্রহ করে Firebase কনসোলে Email/Password চালু করুন অথবা Google দিয়ে প্রবেশ করুন।';
    case 'auth/user-disabled':
      return 'এই অ্যাকাউন্টটি সাময়িকভাবে বন্ধ আছে।';
    case 'auth/requires-recent-login':
      return 'নিরাপত্তার জন্য আবার লগইন করুন।';
    case 'auth/cancelled-popup-request':
      return 'আগের পপ-আপটি বাতিল হয়েছে। আবার চেষ্টা করুন।';
    default:
      return 'দুঃখিত, কাজটি সম্পন্ন করা যায়নি। কিছুক্ষণ পর আবার চেষ্টা করুন।';
  }
}

export function getFacebookAuthErrorMessage(error: unknown): string {
  const code =
    typeof error === 'object' && error !== null && 'code' in error
      ? String((error as { code?: unknown }).code ?? '')
      : '';

  switch (code) {
    case 'auth/operation-not-allowed':
    case 'auth/auth-domain-config-required':
    case 'auth/unauthorized-domain':
    case 'auth/invalid-api-key':
    case 'auth/configuration-not-found':
    case 'auth/app-not-authorized':
    case 'auth/invalid-oauth-provider':
      return 'Facebook লগইন এখনো Firebase Console-এ সেটআপ করা হয়নি। Firebase Console → Authentication → Sign-in method → Facebook চালু করে App ID ও App Secret যুক্ত করুন, অথবা Google বা ইমেইল দিয়ে লগইন করুন।';
    case 'auth/popup-closed-by-user':
      return 'Facebook লগইন উইন্ডোটি বন্ধ করা হয়েছে।';
    case 'auth/popup-blocked':
      return 'ব্রাউজার পপ-আপ আটকে দিয়েছে। অনুগ্রহ করে পপ-আপ অনুমতি দিন।';
    case 'auth/account-exists-with-different-credential':
      return 'এই ইমেইলটি ইতিমধ্যেই অন্য একটি লগইন পদ্ধতিতে (Google বা ইমেইল) নিবন্ধিত আছে। নিচে একই ইমেইল নিশ্চিত করে Facebook যুক্ত করুন।';
    case 'auth/credential-already-in-use':
      return 'এই Facebook অ্যাকাউন্টটি ইতিমধ্যেই অন্য একটি অ্যাকাউন্টে যুক্ত আছে।';
    case 'auth/provider-already-linked':
      return 'Facebook লগইন ইতিমধ্যেই আপনার অ্যাকাউন্টে যুক্ত আছে।';
    case 'auth/cancelled-popup-request':
      return 'আগের পপ-আপটি বাতিল হয়েছে। আবার চেষ্টা করুন।';
    default:
      return getAuthErrorMessage(error);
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
