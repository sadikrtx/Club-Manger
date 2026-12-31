import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import type { FirebaseError } from 'firebase/app';
import {
  EmailAuthProvider,
  FacebookAuthProvider,
  GoogleAuthProvider,
  createUserWithEmailAndPassword,
  fetchSignInMethodsForEmail,
  linkWithCredential,
  linkWithPopup,
  onAuthStateChanged,
  reauthenticateWithCredential,
  reauthenticateWithPopup,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  unlink,
  updatePassword,
  updateProfile,
  verifyBeforeUpdateEmail,
  type OAuthCredential,
  type User,
} from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  increment,
  limit,
  onSnapshot,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  auth,
  authPersistenceReady,
  db,
  facebookProvider,
  googleProvider,
  handleFirestoreError,
} from '../lib/firebase';
import { getAuthErrorMessage, isValidEmail, normalizeEmail } from '../lib/errors';
import { formatMemberNumber, getTodayIso, normalizeMobile } from '../lib/members';
import { getCurrentMonth } from '../lib/finance';
import { ROLE_META, isClubRole } from '../lib/roles';
import {
  clearActiveTabAccount,
  getTabSessionId,
  rememberAccount,
} from '../lib/tabSession';
import { runPresenceOfflineBeforeLogout } from '../lib/presence';
import {
  clearAccountSession,
  clearSessionExpiredNotice,
  isAccountSessionExpired,
  setSessionExpiredNotice,
  touchAccountSession,
  writeAccountSession,
} from '../lib/sessionLifecycle';
import {
  readSwrCache,
  removeSwrKey,
  removeSwrKeysByPrefix,
  setAuthSessionHint,
  writeSwrCache,
} from '../lib/swrCache';
import {
  AccountStatus,
  type AccountTransferLog,
  type BootstrapState,
  type ClubProfile,
  ClubRole,
  type LoginGate,
  OFFICIAL_CLUB_NAME_BN,
  OFFICIAL_CLUB_NAME_EN,
  OperationType,
  type PendingEmailTransfer,
  type PreApprovedInvite,
  type UserProfile,
} from '../types/club';

const GATE_STORAGE_KEY = 'bgsc_login_gate';
const GATE_NOTICE_KEY = 'bgsc_gate_notice';

interface SignupInput {
  name: string;
  phone: string;
  email: string;
  password: string;
  requestedRole?: ClubRole | '';
}

interface PendingSetupDraft {
  name: string;
  phone: string;
  requestedRole?: ClubRole | '';
}

export interface PendingGoogleLinkInfo {
  email: string;
  credential: OAuthCredential;
  providerId?: 'google.com' | 'facebook.com';
  providerLabel?: 'Google' | 'Facebook';
  existingMethods?: string[];
}

export interface LoginProvidersInfo {
  hasPassword: boolean;
  hasGoogle: boolean;
  googleEmail: string;
  hasFacebook: boolean;
  facebookEmail: string;
  emailVerified: boolean;
  lastSignInTime: string | null;
}

export interface EmailTransferInput {
  newEmail: string;
  currentPassword?: string;
  useGoogleReauth?: boolean;
}

export interface AuthContextValue {
  firebaseUser: User | null;
  profile: UserProfile | null;
  avatarUrl: string | null;
  clubProfile: ClubProfile | null;
  clubLogoUrl: string | null;
  bootstrapState: BootstrapState | null;
  pendingCount: number;
  allUsers: UserProfile[];
  preApprovedList: PreApprovedInvite[];
  pendingTransfer: PendingEmailTransfer | null;
  transferLogs: AccountTransferLog[];
  authReady: boolean;
  needsFirstSetup: boolean;
  setupDraft: PendingSetupDraft;
  loginProviders: LoginProvidersInfo;
  pendingGoogleLink: PendingGoogleLinkInfo | null;
  loginGate: LoginGate;
  gateNotice: string | null;
  clearGateNotice: () => void;
  setGateNotice: (message: string | null) => void;
  setLoginGate: (gate: LoginGate) => void;
  loginWithEmail: (email: string, password: string, gate?: LoginGate) => Promise<void>;
  loginWithGoogle: (gate?: LoginGate) => Promise<void>;
  loginWithFacebook: (gate?: LoginGate) => Promise<void>;
  completePendingGoogleLink: (password: string) => Promise<void>;
  completePendingGoogleLinkWithProvider: (method: 'google' | 'facebook') => Promise<void>;
  clearPendingGoogleLink: () => void;
  signupWithEmail: (input: SignupInput) => Promise<void>;
  signupAdminWithEmail: (input: { name: string; email: string; password: string }) => Promise<void>;
  completeFirstSetup: (name: string, phone: string, chandaStartMonth?: string) => Promise<void>;
  resetPassword: (email: string) => Promise<void>;
  changePassword: (currentPassword: string, newPassword: string) => Promise<void>;
  setAccountPassword: (newPassword: string) => Promise<void>;
  linkGoogleAccount: () => Promise<void>;
  relinkGoogleToCurrentEmail: (currentPassword?: string) => Promise<void>;
  sendVerificationEmail: () => Promise<void>;
  reloadAuthUser: () => Promise<void>;
  requestEmailTransfer: (input: EmailTransferInput) => Promise<void>;
  cancelEmailTransfer: () => Promise<void>;
  logout: () => Promise<void>;
  refreshUserBootstrap: () => Promise<void>;
}

export const AuthContext = createContext<AuthContextValue | null>(null);

export const DEFAULT_CLUB_PROFILE: ClubProfile = {
  nameEn: OFFICIAL_CLUB_NAME_EN,
  nameBn: OFFICIAL_CLUB_NAME_BN,
  address: '',
  foundedDate: '',
  about: '',
  hasLogo: false,
  updatedBy: '',
};

function readStoredGate(): LoginGate {
  try {
    return sessionStorage.getItem(GATE_STORAGE_KEY) === 'committee' ? 'committee' : 'member';
  } catch {
    return 'member';
  }
}

function readStoredGateNotice(): string | null {
  try {
    return sessionStorage.getItem(GATE_NOTICE_KEY);
  } catch {
    return null;
  }
}

const CLEAN_LOGOUT_KEY = 'cm_clean_logout_until';
const CLEAN_LOGOUT_TTL_MS = 5000;
let cleanLogoutUntilMem = 0;

export function markCleanLogout(): void {
  const until = Date.now() + CLEAN_LOGOUT_TTL_MS;
  cleanLogoutUntilMem = until;
  try {
    sessionStorage.removeItem(GATE_STORAGE_KEY);
    sessionStorage.removeItem(GATE_NOTICE_KEY);
    sessionStorage.removeItem('bgsc_next_path');
    sessionStorage.removeItem('cm_next');
    sessionStorage.removeItem('returnTo');
    sessionStorage.removeItem('cm_clean_logout');
    sessionStorage.removeItem('bgsc_active_club_id');
    clearActiveTabAccount();
    sessionStorage.setItem(CLEAN_LOGOUT_KEY, String(until));
  } catch {
    // ignore storage errors
  }
}

export function isCleanLogoutActive(): boolean {
  const now = Date.now();
  if (now < cleanLogoutUntilMem) return true;
  try {
    const raw = sessionStorage.getItem(CLEAN_LOGOUT_KEY);
    const until = raw ? Number(raw) : 0;
    if (until > now) return true;
    if (raw) sessionStorage.removeItem(CLEAN_LOGOUT_KEY);
  } catch {
    // ignore storage errors
  }
  return false;
}

export function clearCleanLogout(): void {
  cleanLogoutUntilMem = 0;
  try {
    sessionStorage.removeItem(CLEAN_LOGOUT_KEY);
    sessionStorage.removeItem('cm_clean_logout');
  } catch {
    // ignore storage errors
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [authVersion, setAuthVersion] = useState(0);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [avatarUrl, setAvatarUrl] = useState<string | null>(null);
  const [clubProfile, setClubProfile] = useState<ClubProfile | null>(null);
  const [clubLogoUrl, setClubLogoUrl] = useState<string | null>(null);
  const [bootstrapState, setBootstrapState] = useState<BootstrapState | null>(null);
  const [allUsers, setAllUsers] = useState<UserProfile[]>([]);
  const [preApprovedList, setPreApprovedList] = useState<PreApprovedInvite[]>([]);
  const [pendingTransfer, setPendingTransfer] = useState<PendingEmailTransfer | null>(null);
  const [transferLogs, setTransferLogs] = useState<AccountTransferLog[]>([]);
  const [authReady, setAuthReady] = useState(false);
  const [needsFirstSetup, setNeedsFirstSetup] = useState(false);
  const [setupDraft, setSetupDraft] = useState<PendingSetupDraft>({ name: '', phone: '' });
  const [pendingGoogleLink, setPendingGoogleLink] = useState<PendingGoogleLinkInfo | null>(null);
  const [loginGate, setLoginGateState] = useState<LoginGate>(() => readStoredGate());
  const [gateNotice, setGateNoticeState] = useState<string | null>(() => readStoredGateNotice());

  const isManualRegisteringRef = useRef(false);
  const draftRef = useRef<PendingSetupDraft>({ name: '', phone: '' });
  const resolvingUidRef = useRef<string | null>(null);
  const syncingEmailKeyRef = useRef<string | null>(null);

  const setLoginGate = useCallback((gate: LoginGate) => {
    setLoginGateState(gate);
    try {
      sessionStorage.setItem(GATE_STORAGE_KEY, gate);
    } catch {
      // ignore storage errors
    }
  }, []);

  const setGateNotice = useCallback((message: string | null) => {
    setGateNoticeState(message);
    try {
      if (message) {
        sessionStorage.setItem(GATE_NOTICE_KEY, message);
      } else {
        sessionStorage.removeItem(GATE_NOTICE_KEY);
      }
    } catch {
      // ignore storage errors
    }
  }, []);

  const clearGateNotice = useCallback(() => {
    setGateNotice(null);
  }, [setGateNotice]);

  const bumpAuthUser = useCallback(() => {
    setFirebaseUser(auth.currentUser);
    setAuthVersion((v) => v + 1);
  }, []);

  const clearClubAndAdminState = useCallback(() => {
    setClubProfile(null);
    setClubLogoUrl(null);
    setAllUsers([]);
    setPreApprovedList([]);
    setTransferLogs([]);
  }, []);

  const ensurePostBootstrapUserDoc = useCallback(
    async (
      user: User,
      preferredName?: string,
      preferredPhone?: string,
      preferredRole?: ClubRole | '',
    ) => {
      const uid = user.uid;
      const email = normalizeEmail(user.email || '');
      const fallbackName = (preferredName || user.displayName || email.split('@')[0] || 'সদস্য').trim();
      const phone = (preferredPhone || '').trim();
      const safeRequestedRole: ClubRole | '' =
        preferredRole &&
        Object.values(ClubRole).includes(preferredRole) &&
        preferredRole !== ClubRole.PRESIDENT
          ? preferredRole
          : '';

      // Check pre-approved invite only when email is verified (e.g. Google sign-in)
      if (user.emailVerified && email) {
        try {
          const inviteRef = doc(db, 'preApproved', email);
          const inviteSnap = await getDoc(inviteRef);
          if (inviteSnap.exists()) {
            const inviteData = inviteSnap.data() as {
              role: ClubRole;
              displayName?: string;
            };
            const batch = writeBatch(db);
            batch.set(doc(db, 'users', uid), {
              uid,
              name: (preferredName || inviteData.displayName || fallbackName).slice(0, 100),
              email,
              phone: phone.slice(0, 30),
              bloodGroup: '',
              address: '',
              role: inviteData.role,
              status: AccountStatus.APPROVED,
              hasPhoto: false,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
            batch.delete(inviteRef);
            if (inviteData.role === ClubRole.PRESIDENT) {
              batch.update(doc(db, 'system', 'bootstrap'), {
                presidentCount: increment(1),
                updatedAt: serverTimestamp(),
              });
            }
            await batch.commit();
            return;
          }
        } catch (error) {
          // If preApproved check fails unexpectedly, continue to pending signup safely
          console.error('Pre-approved check error:', error);
        }
      }

      // Standard pending user creation (no club access until president approves)
      const userPath = `users/${uid}`;
      try {
        await setDoc(doc(db, 'users', uid), {
          uid,
          name: fallbackName.slice(0, 100),
          email,
          phone: phone.slice(0, 30),
          bloodGroup: '',
          address: '',
          role: '',
          ...(safeRequestedRole ? { requestedRole: safeRequestedRole } : {}),
          status: AccountStatus.PENDING,
          hasPhoto: false,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        const mobileNorm = normalizeMobile(phone);
        if (/^01[3-9]\d{8}$/.test(mobileNorm) && email) {
          await setDoc(
            doc(db, 'phoneLoginIndex', mobileNorm),
            {
              mobileNorm,
              uid,
              email,
              updatedAt: serverTimestamp(),
            },
            { merge: true },
          ).catch(() => {});
        }
      } catch (error) {
        handleFirestoreError(error, OperationType.CREATE, userPath);
      }
    },
    [],
  );

  const resolveMissingProfile = useCallback(
    async (
      user: User,
      preferredName?: string,
      preferredPhone?: string,
      preferredRole?: ClubRole | '',
    ) => {
      if (resolvingUidRef.current === user.uid) return;
      resolvingUidRef.current = user.uid;
      try {
        const bootSnap = await getDoc(doc(db, 'system', 'bootstrap')).catch(() => null);
        if (bootSnap?.exists()) {
          setBootstrapState(bootSnap.data() as BootstrapState);
        } else {
          setBootstrapState(null);
        }
        setNeedsFirstSetup(false);
        await ensurePostBootstrapUserDoc(user, preferredName, preferredPhone, preferredRole);
      } catch (error) {
        console.error('Bootstrap resolution failed:', error);
        setAuthReady(true);
      } finally {
        resolvingUidRef.current = null;
      }
    },
    [ensurePostBootstrapUserDoc],
  );

  const expiringUidRef = useRef<string | null>(null);

  const expireAndSignOutAccount = useCallback(
    async (uid: string) => {
      if (expiringUidRef.current === uid) return;
      expiringUidRef.current = uid;
      clearAccountSession(uid);
      removeSwrKey(`cm_swr_profile_v1_${uid}`);
      setAuthSessionHint(null);
      setSessionExpiredNotice();
      setProfile(null);
      setAvatarUrl(null);
      setBootstrapState(null);
      setNeedsFirstSetup(false);
      setPendingTransfer(null);
      clearClubAndAdminState();
      setFirebaseUser(null);
      setAuthReady(true);
      await signOut(auth).catch(() => {});
      expiringUidRef.current = null;
    },
    [clearClubAndAdminState],
  );

  // Subscribe to Firebase auth state only after LOCAL persistence is configured
  useEffect(() => {
    let active = true;
    let unsub: (() => void) | null = null;

    void authPersistenceReady.then(() => {
      if (!active) return;
      unsub = onAuthStateChanged(auth, (user) => {
        if (!user) {
          setFirebaseUser(null);
          setAuthVersion((v) => v + 1);
          setAuthSessionHint(null);
          setProfile(null);
          setAvatarUrl(null);
          setBootstrapState(null);
          setNeedsFirstSetup(false);
          setPendingTransfer(null);
          setSetupDraft({ name: '', phone: '' });
          draftRef.current = { name: '', phone: '' };
          syncingEmailKeyRef.current = null;
          clearClubAndAdminState();
          setAuthReady(true);
          return;
        }

        // Sliding 3-day rule: if existing session record expired, sign out cleanly once.
        if (isAccountSessionExpired(user.uid)) {
          void expireAndSignOutAccount(user.uid);
          return;
        }

        // Valid or newly upgraded session: immediately slide expiry forward to now + 3 days.
        clearSessionExpiredNotice();
        touchAccountSession(user.uid, { force: true });

        setFirebaseUser(user);
        setAuthVersion((v) => v + 1);
        setAuthSessionHint(user.uid);
        setProfile((prev) => (prev?.uid === user.uid ? prev : null));
        const cachedProfile = readSwrCache<UserProfile>(
          `cm_swr_profile_v1_${user.uid}`,
          3 * 24 * 60 * 60 * 1000,
        );
        if (cachedProfile && cachedProfile.uid === user.uid) {
          setProfile(cachedProfile);
          setNeedsFirstSetup(false);
          setAuthReady(true);
        } else {
          setAuthReady(false);
        }
      });
    });

    return () => {
      active = false;
      if (unsub) unsub();
    };
  }, [clearClubAndAdminState, expireAndSignOutAccount]);

  // Keep active session sliding on user activity/focus and enforce real 3-day inactivity expiry
  useEffect(() => {
    if (!firebaseUser) return;
    const uid = firebaseUser.uid;

    const handleActivity = () => {
      if (isAccountSessionExpired(uid)) {
        void expireAndSignOutAccount(uid);
        return;
      }
      touchAccountSession(uid);
    };

    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        handleActivity();
      }
    };

    window.addEventListener('focus', handleActivity);
    window.addEventListener('pointerdown', handleActivity, { passive: true });
    window.addEventListener('keydown', handleActivity, { passive: true });
    document.addEventListener('visibilitychange', handleVisibility);

    return () => {
      window.removeEventListener('focus', handleActivity);
      window.removeEventListener('pointerdown', handleActivity);
      window.removeEventListener('keydown', handleActivity);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [firebaseUser, expireAndSignOutAccount]);

  // Silent token refresh retry on reconnect/transient errors — NEVER logs out on network failure
  useEffect(() => {
    if (!firebaseUser) return;
    let cancelled = false;
    let retryTimer: number | null = null;
    let attempt = 0;

    const attemptSilentRefresh = async () => {
      if (cancelled || !auth.currentUser) return;
      if (isAccountSessionExpired(auth.currentUser.uid)) {
        void expireAndSignOutAccount(auth.currentUser.uid);
        return;
      }
      try {
        await auth.currentUser.getIdToken(false);
        attempt = 0;
      } catch {
        if (cancelled) return;
        attempt = Math.min(attempt + 1, 5);
        const delayMs = Math.min(60_000, 3_000 * 2 ** (attempt - 1));
        retryTimer = window.setTimeout(() => {
          void attemptSilentRefresh();
        }, delayMs);
      }
    };

    const onOnline = () => {
      attempt = 0;
      void attemptSilentRefresh();
    };

    window.addEventListener('online', onOnline);
    const intervalId = window.setInterval(() => {
      void attemptSilentRefresh();
    }, 30 * 60 * 1000);

    return () => {
      cancelled = true;
      window.removeEventListener('online', onOnline);
      window.clearInterval(intervalId);
      if (retryTimer !== null) window.clearTimeout(retryTimer);
    };
  }, [firebaseUser, expireAndSignOutAccount]);

  // Subscribe to signed-in user's own profile document
  useEffect(() => {
    if (!firebaseUser) return;
    const uid = firebaseUser.uid;
    const userPath = `users/${uid}`;

    const unsub = onSnapshot(
      doc(db, 'users', uid),
      (snap) => {
        if (snap.exists()) {
          const data = snap.data() as UserProfile;
          setProfile(data);
          writeSwrCache(`cm_swr_profile_v1_${uid}`, data);
          setNeedsFirstSetup(false);
          setAuthReady(true);
        } else {
          setProfile(null);
          if (typeof window !== 'undefined' && window.location.pathname.startsWith('/admin')) {
            setNeedsFirstSetup(false);
            setAuthReady(true);
          } else if (!isManualRegisteringRef.current) {
            void resolveMissingProfile(firebaseUser, draftRef.current.name, draftRef.current.phone);
          }
        }
      },
      (error) => {
        const msg = `${(error as { code?: string })?.code || ''} ${error?.message || ''}`.toLowerCase();
        if (msg.includes('unavailable') || msg.includes('deadline-exceeded') || msg.includes('network') || msg.includes('offline')) {
          // Keep cached user profile intact during transient network/token errors
          setAuthReady(true);
          return;
        }
        handleFirestoreError(error, OperationType.GET, userPath);
      },
    );

    return unsub;
  }, [firebaseUser, resolveMissingProfile]);

  // Listen to own pending email transfer document (if rules deployed)
  useEffect(() => {
    if (!firebaseUser) {
      setPendingTransfer(null);
      return;
    }
    const uid = firebaseUser.uid;
    const unsub = onSnapshot(
      doc(db, 'pendingEmailTransfers', uid),
      (snap) => {
        if (snap.exists()) {
          const data = snap.data() as PendingEmailTransfer;
          setPendingTransfer(data.status === 'pending' ? data : null);
        } else {
          setPendingTransfer(null);
        }
      },
      (err) => {
        console.warn('pendingEmailTransfers listener unavailable:', err.message);
        setPendingTransfer(null);
      },
    );
    return unsub;
  }, [firebaseUser]);

  // Automatic sync when Firebase Auth verified email changes (after clicking transfer verification link)
  useEffect(() => {
    if (!firebaseUser || !profile) return;
    const authEmail = normalizeEmail(firebaseUser.email || '');
    const profileEmail = normalizeEmail(profile.email || '');
    if (!authEmail || !profileEmail || authEmail === profileEmail) return;
    if (!firebaseUser.emailVerified) return;

    const syncKey = `${firebaseUser.uid}:${profileEmail}->${authEmail}`;
    if (syncingEmailKeyRef.current === syncKey) return;
    syncingEmailKeyRef.current = syncKey;

    void (async () => {
      try {
        await firebaseUser.getIdToken(true);
        const batch = writeBatch(db);
        const userRef = doc(db, 'users', firebaseUser.uid);

        batch.update(userRef, {
          email: authEmail,
          updatedAt: serverTimestamp(),
        });

        // Match linked member doc(s) by old email so memberNumber, dues & QR card stay attached
        try {
          const membersQ = query(
            collection(db, 'members'),
            where('email', '==', profile.email),
            limit(5),
          );
          const snap = await getDocs(membersQ);
          const seen = new Set<string>();
          for (const d of snap.docs) {
            seen.add(d.id);
            batch.update(doc(db, 'members', d.id), {
              email: authEmail,
              updatedBy: firebaseUser.uid,
              updatedAt: serverTimestamp(),
            });
          }
          if (profile.email !== profileEmail) {
            const snapLower = await getDocs(
              query(collection(db, 'members'), where('email', '==', profileEmail), limit(5)),
            );
            for (const d of snapLower.docs) {
              if (!seen.has(d.id)) {
                batch.update(doc(db, 'members', d.id), {
                  email: authEmail,
                  updatedBy: firebaseUser.uid,
                  updatedAt: serverTimestamp(),
                });
              }
            }
          }
        } catch (memberSyncErr) {
          console.warn('Linked member email sync skipped:', memberSyncErr);
        }

        // Complete pending transfer doc if present
        const transferRef = doc(db, 'pendingEmailTransfers', firebaseUser.uid);
        const transferSnap = await getDoc(transferRef).catch(() => null);
        if (transferSnap?.exists()) {
          batch.update(transferRef, {
            status: 'completed',
            completedAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }

        // Write immutable audit log entry
        const logRef = doc(collection(db, 'accountTransferLogs'));
        batch.set(logRef, {
          id: logRef.id,
          uid: firebaseUser.uid,
          userName: (profile.name || '').slice(0, 100),
          role: profile.role || '',
          oldEmail: profileEmail,
          newEmail: authEmail,
          status: 'completed',
          createdAt: serverTimestamp(),
        });

        await batch.commit();
      } catch (err) {
        console.warn('Email transfer Firestore sync pending rules update:', err);
        syncingEmailKeyRef.current = null;
      }
    })();
  }, [firebaseUser, authVersion, profile]);

  const isApproved =
    profile?.status === AccountStatus.APPROVED && Boolean(profile.role);
  const isPresident =
    isApproved && profile?.role === ClubRole.PRESIDENT;

  // Load own avatar only when approved and hasPhoto
  useEffect(() => {
    if (!firebaseUser || !isApproved || !profile?.hasPhoto) {
      setAvatarUrl(null);
      return;
    }
    const uid = firebaseUser.uid;
    const avatarPath = `userAvatars/${uid}`;
    const unsub = onSnapshot(
      doc(db, 'userAvatars', uid),
      (snap) => {
        if (snap.exists()) {
          const data = snap.data() as { dataUrl?: string };
          setAvatarUrl(data.dataUrl || null);
        } else {
          setAvatarUrl(null);
        }
      },
      (error) => {
        handleFirestoreError(error, OperationType.GET, avatarPath);
      },
    );
    return unsub;
  }, [firebaseUser, isApproved, profile?.hasPhoto]);

  // Load club profile & logo ONLY for approved users (unapproved users never query club data!)
  useEffect(() => {
    if (!firebaseUser || !isApproved) {
      clearClubAndAdminState();
      return;
    }

    const cachedClub = readSwrCache<ClubProfile>('cm_swr_club_profile_v1');
    if (cachedClub) {
      setClubProfile((prev) => prev || cachedClub);
    }

    const clubPath = 'club/profile';
    const unsubClub = onSnapshot(
      doc(db, 'club', 'profile'),
      (snap) => {
        if (snap.exists()) {
          const next = snap.data() as ClubProfile;
          setClubProfile(next);
          writeSwrCache('cm_swr_club_profile_v1', next);
        } else {
          setClubProfile(DEFAULT_CLUB_PROFILE);
          writeSwrCache('cm_swr_club_profile_v1', DEFAULT_CLUB_PROFILE);
        }
      },
      (error) => {
        const msg = `${(error as { code?: string })?.code || ''} ${error?.message || ''}`.toLowerCase();
        if (msg.includes('unavailable') || msg.includes('deadline-exceeded') || msg.includes('network') || msg.includes('offline')) {
          return;
        }
        handleFirestoreError(error, OperationType.GET, clubPath);
      },
    );

    return unsubClub;
  }, [firebaseUser, isApproved, clearClubAndAdminState]);

  useEffect(() => {
    if (!firebaseUser || !isApproved || !clubProfile?.hasLogo) {
      setClubLogoUrl(null);
      return;
    }

    const cachedLogo = readSwrCache<string>('cm_swr_club_logo_v1');
    if (cachedLogo) {
      setClubLogoUrl((prev) => prev || cachedLogo);
    }

    const logoPath = 'clubAssets/logo';
    const unsubLogo = onSnapshot(
      doc(db, 'clubAssets', 'logo'),
      (snap) => {
        if (snap.exists()) {
          const data = snap.data() as { dataUrl?: string };
          const url = data.dataUrl || null;
          setClubLogoUrl(url);
          if (url) writeSwrCache('cm_swr_club_logo_v1', url, 140_000);
        } else {
          setClubLogoUrl(null);
        }
      },
      (error) => {
        handleFirestoreError(error, OperationType.GET, logoPath);
      },
    );

    return unsubLogo;
  }, [firebaseUser, isApproved, clubProfile?.hasLogo]);

  // President-only live listeners: bootstrap count, users list, pre-approved list, transfer audit logs
  useEffect(() => {
    if (!firebaseUser || !isPresident) {
      setAllUsers([]);
      setPreApprovedList([]);
      setTransferLogs([]);
      return;
    }

    const unsubBoot = onSnapshot(
      doc(db, 'system', 'bootstrap'),
      (snap) => {
        if (snap.exists()) {
          setBootstrapState(snap.data() as BootstrapState);
        }
      },
      (error) => {
        handleFirestoreError(error, OperationType.GET, 'system/bootstrap');
      },
    );

    const usersQuery = query(collection(db, 'users'), limit(150));
    const unsubUsers = onSnapshot(
      usersQuery,
      (snap) => {
        const list = snap.docs.map((d) => d.data() as UserProfile);
        setAllUsers(list);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, 'users');
      },
    );

    const invitesQuery = query(collection(db, 'preApproved'), limit(100));
    const unsubInvites = onSnapshot(
      invitesQuery,
      (snap) => {
        const list = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<PreApprovedInvite, 'id'>),
        }));
        setPreApprovedList(list);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, 'preApproved');
      },
    );

    const logsQuery = query(collection(db, 'accountTransferLogs'), limit(100));
    const unsubLogs = onSnapshot(
      logsQuery,
      (snap) => {
        const list = snap.docs
          .map((d) => ({
            id: d.id,
            ...(d.data() as Omit<AccountTransferLog, 'id'>),
          }))
          .sort((a, b) => {
            const ta = a.createdAt?.toMillis?.() ?? 0;
            const tb = b.createdAt?.toMillis?.() ?? 0;
            return tb - ta;
          });
        setTransferLogs(list);
      },
      (err) => {
        console.warn('accountTransferLogs listener unavailable:', err.message);
        setTransferLogs([]);
      },
    );

    return () => {
      unsubBoot();
      unsubUsers();
      unsubInvites();
      unsubLogs();
    };
  }, [firebaseUser, isPresident]);

  const loginWithEmail = useCallback(
    async (email: string, password: string, gate: LoginGate = 'member') => {
      clearCleanLogout();
      clearSessionExpiredNotice();
      await authPersistenceReady;
      setLoginGate(gate);
      setGateNotice(null);
      setPendingGoogleLink(null);
      const cred = await signInWithEmailAndPassword(auth, normalizeEmail(email), password);
      writeAccountSession(cred.user.uid);
    },
    [setLoginGate, setGateNotice],
  );

  const loginWithGoogle = useCallback(
    async (gate: LoginGate = 'member') => {
      clearCleanLogout();
      clearSessionExpiredNotice();
      await authPersistenceReady;
      setLoginGate(gate);
      setGateNotice(null);
      setPendingGoogleLink(null);
      try {
        const cred = await signInWithPopup(auth, googleProvider);
        writeAccountSession(cred.user.uid);
      } catch (err) {
        const code =
          typeof err === 'object' && err !== null && 'code' in err
            ? String((err as { code?: unknown }).code ?? '')
            : '';
        if (code === 'auth/account-exists-with-different-credential') {
          const pendingCred = GoogleAuthProvider.credentialFromError(err as FirebaseError);
          const pendingEmail = normalizeEmail(
            String(
              (err as { customData?: { email?: unknown } }).customData?.email ?? '',
            ),
          );
          if (pendingCred && pendingEmail) {
            const existingMethods = await fetchSignInMethodsForEmail(auth, pendingEmail).catch(
              () => [] as string[],
            );
            setPendingGoogleLink({
              email: pendingEmail,
              credential: pendingCred,
              providerId: 'google.com',
              providerLabel: 'Google',
              existingMethods,
            });
          }
        }
        throw err;
      }
    },
    [setLoginGate, setGateNotice],
  );

  const loginWithFacebook = useCallback(
    async (gate: LoginGate = 'member') => {
      clearCleanLogout();
      clearSessionExpiredNotice();
      await authPersistenceReady;
      setLoginGate(gate);
      setGateNotice(null);
      setPendingGoogleLink(null);
      try {
        const cred = await signInWithPopup(auth, facebookProvider);
        writeAccountSession(cred.user.uid);
      } catch (err) {
        const code =
          typeof err === 'object' && err !== null && 'code' in err
            ? String((err as { code?: unknown }).code ?? '')
            : '';
        if (code === 'auth/account-exists-with-different-credential') {
          const pendingCred = FacebookAuthProvider.credentialFromError(err as FirebaseError);
          const pendingEmail = normalizeEmail(
            String(
              (err as { customData?: { email?: unknown } }).customData?.email ?? '',
            ),
          );
          if (pendingCred && pendingEmail) {
            const existingMethods = await fetchSignInMethodsForEmail(auth, pendingEmail).catch(
              () => [] as string[],
            );
            setPendingGoogleLink({
              email: pendingEmail,
              credential: pendingCred,
              providerId: 'facebook.com',
              providerLabel: 'Facebook',
              existingMethods,
            });
          }
        }
        throw err;
      }
    },
    [setLoginGate, setGateNotice],
  );

  const completePendingGoogleLink = useCallback(
    async (password: string) => {
      if (!pendingGoogleLink) {
        throw new Error('কোনো অপেক্ষমাণ অ্যাকাউন্ট সংযোগ পাওয়া যায়নি।');
      }
      await authPersistenceReady;
      const result = await signInWithEmailAndPassword(
        auth,
        pendingGoogleLink.email,
        password,
      );
      await linkWithCredential(result.user, pendingGoogleLink.credential);
      await result.user.reload();
      setPendingGoogleLink(null);
      bumpAuthUser();
    },
    [pendingGoogleLink, bumpAuthUser],
  );

  const completePendingGoogleLinkWithProvider = useCallback(
    async (method: 'google' | 'facebook') => {
      if (!pendingGoogleLink) {
        throw new Error('কোনো অপেক্ষমাণ অ্যাকাউন্ট সংযোগ পাওয়া যায়নি।');
      }
      await authPersistenceReady;
      const provider = method === 'google' ? googleProvider : facebookProvider;
      const methodLabel = method === 'google' ? 'Google' : 'Facebook';
      const result = await signInWithPopup(auth, provider);
      const signedInEmail = normalizeEmail(result.user.email || '');
      if (signedInEmail && signedInEmail !== pendingGoogleLink.email) {
        await signOut(auth).catch(() => {});
        throw new Error(
          `আপনি ভিন্ন ইমেইল (${signedInEmail}) বেছে নিয়েছেন। অ্যাকাউন্ট যুক্ত করতে ${pendingGoogleLink.email} ইমেইলের ${methodLabel} অ্যাকাউন্ট নির্বাচন করুন।`,
        );
      }
      await linkWithCredential(result.user, pendingGoogleLink.credential);
      await result.user.reload();
      setPendingGoogleLink(null);
      bumpAuthUser();
    },
    [pendingGoogleLink, bumpAuthUser],
  );

  const clearPendingGoogleLink = useCallback(() => {
    setPendingGoogleLink(null);
  }, []);

  const signupWithEmail = useCallback(
    async ({ name, phone, email, password, requestedRole }: SignupInput) => {
      await authPersistenceReady;
      setLoginGate('member');
      setGateNotice(null);
      const cleanName = name.trim();
      const cleanPhone = phone.trim();
      const cleanEmail = normalizeEmail(email);

      isManualRegisteringRef.current = true;
      draftRef.current = { name: cleanName, phone: cleanPhone, requestedRole };
      setSetupDraft({ name: cleanName, phone: cleanPhone, requestedRole });

      try {
        clearSessionExpiredNotice();
        const credential = await createUserWithEmailAndPassword(auth, cleanEmail, password);
        writeAccountSession(credential.user.uid);
        if (cleanName) {
          await updateProfile(credential.user, { displayName: cleanName }).catch(() => {});
        }
        await resolveMissingProfile(credential.user, cleanName, cleanPhone, requestedRole);
      } finally {
        isManualRegisteringRef.current = false;
      }
    },
    [resolveMissingProfile, setLoginGate, setGateNotice],
  );

  const signupAdminWithEmail = useCallback(
    async ({ name, email, password }: { name: string; email: string; password: string }) => {
      await authPersistenceReady;
      setLoginGate('committee');
      setGateNotice(null);
      setPendingGoogleLink(null);
      const cleanName = name.trim();
      const cleanEmail = normalizeEmail(email);

      isManualRegisteringRef.current = true;
      try {
        clearSessionExpiredNotice();
        const credential = await createUserWithEmailAndPassword(auth, cleanEmail, password);
        writeAccountSession(credential.user.uid);
        if (cleanName) {
          await updateProfile(credential.user, { displayName: cleanName }).catch(() => {});
        }
        await credential.user.reload().catch(() => {});
        setNeedsFirstSetup(false);
        setAuthReady(true);
        bumpAuthUser();
      } finally {
        isManualRegisteringRef.current = false;
      }
    },
    [setLoginGate, setGateNotice, bumpAuthUser],
  );

  const completeFirstSetup = useCallback(
    async (name: string, phone: string, chandaStartMonth?: string) => {
      const user = auth.currentUser;
      if (!user) {
        throw new Error('লগইন করা নেই।');
      }

      const cleanName = name.trim();
      const cleanPhone = phone.trim();
      const email = normalizeEmail(user.email || '');
      const cleanMobileNorm = normalizeMobile(cleanPhone);
      const startMonth =
        chandaStartMonth && /^\d{4}-\d{2}$/.test(chandaStartMonth)
          ? chandaStartMonth
          : getCurrentMonth();

      // Re-check bootstrap existence before writing
      const bootSnap = await getDoc(doc(db, 'system', 'bootstrap'));
      if (bootSnap.exists()) {
        setBootstrapState(bootSnap.data() as BootstrapState);
        setNeedsFirstSetup(false);
        await ensurePostBootstrapUserDoc(user, cleanName, cleanPhone);
        return;
      }

      try {
        const batch = writeBatch(db);
        batch.set(doc(db, 'system', 'bootstrap'), {
          initialized: true,
          presidentCount: 1,
          initializedAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        batch.set(doc(db, 'users', user.uid), {
          uid: user.uid,
          name: cleanName.slice(0, 100),
          email,
          phone: cleanPhone.slice(0, 30),
          bloodGroup: '',
          address: '',
          role: ClubRole.PRESIDENT,
          status: AccountStatus.APPROVED,
          hasPhoto: false,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        await batch.commit();

        // Create president's member record immediately after user doc exists
        // (separate transaction so Firestore rules isManager() sees the newly committed president doc)
        if (cleanMobileNorm.length >= 6) {
          const counterRef = doc(db, 'system', 'memberCounter');
          const memberRef = doc(collection(db, 'members'));
          await runTransaction(db, async (tx) => {
            const counterSnap = await tx.get(counterRef);
            const nextSeq = counterSnap.exists()
              ? Number((counterSnap.data() as { lastSeq?: number }).lastSeq || 0) + 1
              : 1;
            if (counterSnap.exists()) {
              tx.update(counterRef, { lastSeq: nextSeq, updatedAt: serverTimestamp() });
            } else {
              tx.set(counterRef, { lastSeq: nextSeq, updatedAt: serverTimestamp() });
            }
            tx.set(memberRef, {
              id: memberRef.id,
              memberNumber: formatMemberNumber(nextSeq, 'BGSC'),
              seqNumber: nextSeq,
              name: cleanName.slice(0, 100),
              mobile: cleanPhone.slice(0, 30),
              mobileNormalized: cleanMobileNorm.slice(0, 30),
              email: email.slice(0, 128),
              bloodGroup: 'unknown',
              address: '',
              dateOfBirth: '',
              joinedDate: getTodayIso(),
              chandaStartMonth: startMonth,
              role: ClubRole.PRESIDENT,
              status: 'active',
              hasPhoto: false,
              createdBy: user.uid,
              updatedBy: user.uid,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          }).catch((memberErr) => {
            console.warn('President member auto-create deferred to repair:', memberErr);
          });
        }

        setNeedsFirstSetup(false);
      } catch (error) {
        // Handle race where someone else completed first setup milliseconds earlier
        const checkAgain = await getDoc(doc(db, 'system', 'bootstrap')).catch(() => null);
        if (checkAgain && checkAgain.exists()) {
          setBootstrapState(checkAgain.data() as BootstrapState);
          setNeedsFirstSetup(false);
          await ensurePostBootstrapUserDoc(user, cleanName, cleanPhone);
          return;
        }
        handleFirestoreError(error, OperationType.WRITE, 'system/bootstrap');
      }
    },
    [ensurePostBootstrapUserDoc],
  );

  const resetPassword = useCallback(async (email: string) => {
    const cleanEmail = normalizeEmail(email);
    await sendPasswordResetEmail(auth, cleanEmail);
  }, []);

  const changePassword = useCallback(
    async (currentPassword: string, newPassword: string) => {
      const user = auth.currentUser;
      if (!user || !user.email) {
        throw new Error('লগইন করা নেই।');
      }
      if (newPassword.length < 8) {
        throw new Error('নতুন পাসওয়ার্ড কমপক্ষে ৮ অক্ষরের হতে হবে।');
      }
      const credential = EmailAuthProvider.credential(user.email, currentPassword);
      try {
        await reauthenticateWithCredential(user, credential);
        await updatePassword(user, newPassword);
      } catch (err) {
        throw new Error(getAuthErrorMessage(err));
      }
    },
    [],
  );

  const setAccountPassword = useCallback(
    async (newPassword: string) => {
      const user = auth.currentUser;
      if (!user || !user.email) {
        throw new Error('লগইন করা নেই।');
      }
      if (newPassword.length < 8) {
        throw new Error('নতুন পাসওয়ার্ড কমপক্ষে ৮ অক্ষরের হতে হবে।');
      }
      const emailCred = EmailAuthProvider.credential(user.email, newPassword);
      try {
        await linkWithCredential(user, emailCred);
      } catch (err) {
        const code =
          typeof err === 'object' && err !== null && 'code' in err
            ? String((err as { code?: unknown }).code ?? '')
            : '';
        if (code === 'auth/requires-recent-login') {
          try {
            await reauthenticateWithPopup(user, googleProvider);
            await linkWithCredential(user, emailCred);
          } catch (retryErr) {
            throw new Error(getAuthErrorMessage(retryErr));
          }
        } else {
          throw new Error(getAuthErrorMessage(err));
        }
      }
      await user.reload();
      bumpAuthUser();
    },
    [bumpAuthUser],
  );

  const linkGoogleAccount = useCallback(async () => {
    const user = auth.currentUser;
    if (!user || !user.email) {
      throw new Error('লগইন করা নেই।');
    }
    const accountEmail = normalizeEmail(user.email);
    try {
      const result = await linkWithPopup(user, googleProvider);
      const googleData = result.user.providerData.find((p) => p.providerId === 'google.com');
      const googleEmail = normalizeEmail(googleData?.email || '');
      if (googleEmail && googleEmail !== accountEmail) {
        await unlink(result.user, 'google.com').catch(() => {});
        await result.user.reload();
        bumpAuthUser();
        throw new Error(
          `আপনি ভিন্ন একটি Gmail (${googleEmail}) নির্বাচন করেছেন। অ্যাকাউন্টের সাথে শুধু ${accountEmail} যুক্ত করা যাবে। অন্য Gmail-এ যেতে "অন্য Gmail-এ অ্যাকাউন্ট স্থানান্তর" ব্যবহার করুন।`,
        );
      }
      await result.user.reload();
      bumpAuthUser();
    } catch (err) {
      if (err instanceof Error && !('code' in err)) {
        throw err;
      }
      const code =
        typeof err === 'object' && err !== null && 'code' in err
          ? String((err as { code?: unknown }).code ?? '')
          : '';
      if (code === 'auth/requires-recent-login') {
        throw new Error('নিরাপত্তার জন্য আগে পুনরায় লগইন করে তারপর Google যুক্ত করুন।');
      }
      throw new Error(getAuthErrorMessage(err));
    }
  }, [bumpAuthUser]);

  const relinkGoogleToCurrentEmail = useCallback(
    async (currentPassword?: string) => {
      const user = auth.currentUser;
      if (!user || !user.email) {
        throw new Error('লগইন করা নেই।');
      }
      const accountEmail = normalizeEmail(user.email);
      const hasPw = user.providerData.some((p) => p.providerId === 'password');
      if (hasPw && currentPassword) {
        try {
          await reauthenticateWithCredential(
            user,
            EmailAuthProvider.credential(accountEmail, currentPassword),
          );
        } catch (err) {
          throw new Error(getAuthErrorMessage(err));
        }
      } else if (!hasPw) {
        try {
          await reauthenticateWithPopup(user, googleProvider);
        } catch (err) {
          throw new Error(getAuthErrorMessage(err));
        }
      }
      try {
        await unlink(user, 'google.com');
        const result = await linkWithPopup(user, googleProvider);
        const googleData = result.user.providerData.find((p) => p.providerId === 'google.com');
        const googleEmail = normalizeEmail(googleData?.email || '');
        if (googleEmail && googleEmail !== accountEmail) {
          await unlink(result.user, 'google.com').catch(() => {});
          await result.user.reload();
          bumpAuthUser();
          throw new Error(
            `নতুন অ্যাকাউন্ট ইমেইল ${accountEmail}-এর সাথে মিলছে এমন Google অ্যাকাউন্ট বেছে নিন।`,
          );
        }
        await result.user.reload();
        bumpAuthUser();
      } catch (err) {
        if (err instanceof Error && !('code' in err)) throw err;
        throw new Error(getAuthErrorMessage(err));
      }
    },
    [bumpAuthUser],
  );

  const sendVerificationEmail = useCallback(async () => {
    const user = auth.currentUser;
    if (!user) throw new Error('লগইন করা নেই।');
    const isAdminRoute =
      typeof window !== 'undefined' && window.location.pathname.startsWith('/admin');
    try {
      await sendEmailVerification(user, {
        url: `${window.location.origin}${isAdminRoute ? '/admin' : '/profile'}`,
        handleCodeInApp: false,
      });
    } catch (err) {
      throw new Error(getAuthErrorMessage(err));
    }
  }, []);

  const reloadAuthUser = useCallback(async () => {
    const user = auth.currentUser;
    if (!user) return;
    await user.reload();
    await user.getIdToken(true).catch(() => {});
    bumpAuthUser();
  }, [bumpAuthUser]);

  const requestEmailTransfer = useCallback(
    async ({ newEmail, currentPassword, useGoogleReauth }: EmailTransferInput) => {
      const user = auth.currentUser;
      if (!user || !user.email) {
        throw new Error('লগইন করা নেই।');
      }
      const oldEmail = normalizeEmail(user.email);
      const cleanNewEmail = normalizeEmail(newEmail);

      if (!isValidEmail(cleanNewEmail)) {
        throw new Error('সঠিক একটি নতুন Gmail ঠিকানা লিখুন।');
      }
      if (cleanNewEmail === oldEmail) {
        throw new Error('নতুন ইমেইল ঠিকানাটি বর্তমান ইমেইলের চেয়ে আলাদা হতে হবে।');
      }

      // Block if already used in club directory (president view)
      if (allUsers.some((u) => u.uid !== user.uid && normalizeEmail(u.email) === cleanNewEmail)) {
        throw new Error(
          'এই ইমেইল ঠিকানাটি ইতিমধ্যেই ক্লাবের অন্য একটি অ্যাকাউন্টে যুক্ত আছে। দুটি অ্যাকাউন্ট একত্রে মেলানো যাবে না।',
        );
      }

      // Best-effort check via Firebase Auth (may return [] if Email Enumeration Protection is enabled)
      try {
        const methods = await fetchSignInMethodsForEmail(auth, cleanNewEmail);
        if (methods.length > 0) {
          throw new Error(
            'এই Gmail ঠিকানাটি ইতিমধ্যেই অন্য একটি অ্যাকাউন্টে যুক্ত আছে। দুটি অ্যাকাউন্ট একত্রে মেলানো যাবে না।',
          );
        }
      } catch (checkErr) {
        if (checkErr instanceof Error && !('code' in checkErr)) {
          throw checkErr;
        }
      }

      // Require recent authentication of current login
      try {
        if (useGoogleReauth) {
          await reauthenticateWithPopup(user, googleProvider);
        } else if (currentPassword) {
          await reauthenticateWithCredential(
            user,
            EmailAuthProvider.credential(oldEmail, currentPassword),
          );
        } else {
          throw new Error('নিরাপত্তার জন্য বর্তমান লগইন নিশ্চিত করুন।');
        }
      } catch (reauthErr) {
        if (reauthErr instanceof Error && !('code' in reauthErr)) throw reauthErr;
        throw new Error(getAuthErrorMessage(reauthErr));
      }

      // Trigger Firebase's official verifyBeforeUpdateEmail (keeps old email active until new Gmail confirms)
      try {
        await verifyBeforeUpdateEmail(user, cleanNewEmail, {
          url: `${window.location.origin}/profile`,
          handleCodeInApp: false,
        });
      } catch (err) {
        const code =
          typeof err === 'object' && err !== null && 'code' in err
            ? String((err as { code?: unknown }).code ?? '')
            : '';
        if (code === 'auth/email-already-in-use') {
          throw new Error(
            'এই Gmail ঠিকানাটি ইতিমধ্যেই অন্য একটি অ্যাকাউন্টে যুক্ত আছে। দুটি অ্যাকাউন্ট একত্রে মেলানো যাবে না।',
          );
        }
        throw new Error(getAuthErrorMessage(err));
      }

      // Record pending transfer state in Firestore (graceful if rules not yet deployed)
      try {
        await setDoc(doc(db, 'pendingEmailTransfers', user.uid), {
          uid: user.uid,
          oldEmail,
          newEmail: cleanNewEmail,
          userName: (profile?.name || user.displayName || '').slice(0, 100),
          status: 'pending',
          requestedAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } catch (storeErr) {
        console.warn('Could not save pending transfer status doc:', storeErr);
      }
    },
    [allUsers, profile?.name],
  );

  const cancelEmailTransfer = useCallback(async () => {
    const user = auth.currentUser;
    if (!user) return;
    try {
      await setDoc(
        doc(db, 'pendingEmailTransfers', user.uid),
        {
          status: 'cancelled',
          updatedAt: serverTimestamp(),
        },
        { merge: true },
      );
      setPendingTransfer(null);
    } catch (err) {
      throw new Error(
        err instanceof Error && err.message.includes('permission')
          ? 'স্থানান্তর বাতিল করার অনুমতি পাওয়া যায়নি।'
          : 'স্থানান্তর বাতিল করা যায়নি।',
      );
    }
  }, []);

  // Record non-sensitive display metadata for the current tab & Account Switcher.
  useEffect(() => {
    getTabSessionId();
    if (!firebaseUser) return;
    const displayName = (profile?.name || firebaseUser.displayName || firebaseUser.email || 'সদস্য').trim();
    const email = (firebaseUser.email || profile?.email || '').trim().toLowerCase();
    const roleLabel =
      profile?.role && isClubRole(profile.role)
        ? ROLE_META[profile.role]?.label || 'সদস্য'
        : undefined;
    rememberAccount({
      uid: firebaseUser.uid,
      email,
      name: displayName,
      roleLabel,
      clubName: clubProfile?.nameBn || undefined,
      lastUsedAt: Date.now(),
    });
  }, [firebaseUser, profile?.name, profile?.email, profile?.role, clubProfile?.nameBn]);

  const logout = useCallback(async () => {
    const currentUid = auth.currentUser?.uid || firebaseUser?.uid || null;
    await runPresenceOfflineBeforeLogout();
    markCleanLogout();
    clearSessionExpiredNotice();
    clearAccountSession(currentUid);
    setAuthSessionHint(null);
    if (currentUid) {
      removeSwrKey(`cm_swr_profile_v1_${currentUid}`);
    } else {
      removeSwrKeysByPrefix('cm_swr_profile_');
    }
    removeSwrKeysByPrefix('cm_swr_club_');
    removeSwrKeysByPrefix('cm_swr_members_');
    setGateNoticeState(null);
    setLoginGateState('member');
    setPendingGoogleLink(null);
    await signOut(auth);
  }, [firebaseUser?.uid]);

  const refreshUserBootstrap = useCallback(async () => {
    if (!firebaseUser) return;
    const snap = await getDoc(doc(db, 'system', 'bootstrap'));
    setBootstrapState(snap.exists() ? (snap.data() as BootstrapState) : null);
  }, [firebaseUser]);

  const pendingCount = useMemo(
    () => allUsers.filter((u) => u.status === AccountStatus.PENDING).length,
    [allUsers],
  );

  const loginProviders = useMemo<LoginProvidersInfo>(() => {
    if (!firebaseUser) {
      return {
        hasPassword: false,
        hasGoogle: false,
        googleEmail: '',
        hasFacebook: false,
        facebookEmail: '',
        emailVerified: false,
        lastSignInTime: null,
      };
    }
    // authVersion dependency ensures this recomputes right after reload/link/unlink
    void authVersion;
    const googleInfo = firebaseUser.providerData.find((p) => p.providerId === 'google.com');
    const facebookInfo = firebaseUser.providerData.find((p) => p.providerId === 'facebook.com');
    const hasPassword = firebaseUser.providerData.some((p) => p.providerId === 'password');
    return {
      hasPassword,
      hasGoogle: Boolean(googleInfo),
      googleEmail: googleInfo?.email || '',
      hasFacebook: Boolean(facebookInfo),
      facebookEmail: facebookInfo?.email || '',
      emailVerified: Boolean(firebaseUser.emailVerified),
      lastSignInTime: firebaseUser.metadata?.lastSignInTime || null,
    };
  }, [firebaseUser, authVersion]);

  const value = useMemo<AuthContextValue>(
    () => ({
      firebaseUser,
      profile,
      avatarUrl,
      clubProfile,
      clubLogoUrl,
      bootstrapState,
      pendingCount,
      allUsers,
      preApprovedList,
      pendingTransfer,
      transferLogs,
      authReady,
      needsFirstSetup,
      setupDraft,
      loginProviders,
      pendingGoogleLink,
      loginGate,
      gateNotice,
      clearGateNotice,
      setGateNotice,
      setLoginGate,
      loginWithEmail,
      loginWithGoogle,
      loginWithFacebook,
      completePendingGoogleLink,
      completePendingGoogleLinkWithProvider,
      clearPendingGoogleLink,
      signupWithEmail,
      signupAdminWithEmail,
      completeFirstSetup,
      resetPassword,
      changePassword,
      setAccountPassword,
      linkGoogleAccount,
      relinkGoogleToCurrentEmail,
      sendVerificationEmail,
      reloadAuthUser,
      requestEmailTransfer,
      cancelEmailTransfer,
      logout,
      refreshUserBootstrap,
    }),
    [
      firebaseUser,
      profile,
      avatarUrl,
      clubProfile,
      clubLogoUrl,
      bootstrapState,
      pendingCount,
      allUsers,
      preApprovedList,
      pendingTransfer,
      transferLogs,
      authReady,
      needsFirstSetup,
      setupDraft,
      loginProviders,
      pendingGoogleLink,
      loginGate,
      gateNotice,
      clearGateNotice,
      setGateNotice,
      setLoginGate,
      loginWithEmail,
      loginWithGoogle,
      loginWithFacebook,
      completePendingGoogleLink,
      completePendingGoogleLinkWithProvider,
      clearPendingGoogleLink,
      signupWithEmail,
      signupAdminWithEmail,
      completeFirstSetup,
      resetPassword,
      changePassword,
      setAccountPassword,
      linkGoogleAccount,
      relinkGoogleToCurrentEmail,
      sendVerificationEmail,
      reloadAuthUser,
      requestEmailTransfer,
      cancelEmailTransfer,
      logout,
      refreshUserBootstrap,
    ],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}
