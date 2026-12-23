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
import {
  EmailAuthProvider,
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  reauthenticateWithCredential,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updatePassword,
  updateProfile,
  type User,
} from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  increment,
  limit,
  onSnapshot,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  writeBatch,
} from 'firebase/firestore';
import { auth, db, googleProvider, handleFirestoreError } from '../lib/firebase';
import { normalizeEmail } from '../lib/errors';
import { formatMemberNumber, getTodayIso, normalizeMobile } from '../lib/members';
import { getCurrentMonth } from '../lib/finance';
import {
  AccountStatus,
  type BootstrapState,
  type ClubProfile,
  ClubRole,
  OFFICIAL_CLUB_NAME_BN,
  OFFICIAL_CLUB_NAME_EN,
  OperationType,
  type PreApprovedInvite,
  type UserProfile,
} from '../types/club';

interface SignupInput {
  name: string;
  phone: string;
  email: string;
  password: string;
}

interface PendingSetupDraft {
  name: string;
  phone: string;
}

interface AuthContextValue {
  firebaseUser: User | null;
  profile: UserProfile | null;
  avatarUrl: string | null;
  clubProfile: ClubProfile | null;
  clubLogoUrl: string | null;
  bootstrapState: BootstrapState | null;
  pendingCount: number;
  allUsers: UserProfile[];
  preApprovedList: PreApprovedInvite[];
  authReady: boolean;
  needsFirstSetup: boolean;
  setupDraft: PendingSetupDraft;
  loginWithEmail: (email: string, password: string) => Promise<void>;
  loginWithGoogle: () => Promise<void>;
  signupWithEmail: (input: SignupInput) => Promise<void>;
  completeFirstSetup: (name: string, phone: string, chandaStartMonth?: string) => Promise<void>;
  resetPassword: (email: string) => Promise<void>;
  changePassword: (currentPassword: string, newPassword: string) => Promise<void>;
  logout: () => Promise<void>;
  refreshUserBootstrap: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export const DEFAULT_CLUB_PROFILE: ClubProfile = {
  nameEn: OFFICIAL_CLUB_NAME_EN,
  nameBn: OFFICIAL_CLUB_NAME_BN,
  address: '',
  foundedDate: '',
  about: '',
  hasLogo: false,
  updatedBy: '',
};

export function AuthProvider({ children }: { children: ReactNode }) {
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [avatarUrl, setAvatarUrl] = useState<string | null>(null);
  const [clubProfile, setClubProfile] = useState<ClubProfile | null>(null);
  const [clubLogoUrl, setClubLogoUrl] = useState<string | null>(null);
  const [bootstrapState, setBootstrapState] = useState<BootstrapState | null>(null);
  const [allUsers, setAllUsers] = useState<UserProfile[]>([]);
  const [preApprovedList, setPreApprovedList] = useState<PreApprovedInvite[]>([]);
  const [authReady, setAuthReady] = useState(false);
  const [needsFirstSetup, setNeedsFirstSetup] = useState(false);
  const [setupDraft, setSetupDraft] = useState<PendingSetupDraft>({ name: '', phone: '' });

  const isManualRegisteringRef = useRef(false);
  const draftRef = useRef<PendingSetupDraft>({ name: '', phone: '' });
  const resolvingUidRef = useRef<string | null>(null);

  const clearClubAndAdminState = useCallback(() => {
    setClubProfile(null);
    setClubLogoUrl(null);
    setAllUsers([]);
    setPreApprovedList([]);
  }, []);

  const ensurePostBootstrapUserDoc = useCallback(
    async (user: User, preferredName?: string, preferredPhone?: string) => {
      const uid = user.uid;
      const email = normalizeEmail(user.email || '');
      const fallbackName = (preferredName || user.displayName || email.split('@')[0] || 'সদস্য').trim();
      const phone = (preferredPhone || '').trim();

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
          status: AccountStatus.PENDING,
          hasPhoto: false,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } catch (error) {
        handleFirestoreError(error, OperationType.CREATE, userPath);
      }
    },
    [],
  );

  const resolveMissingProfile = useCallback(
    async (user: User, preferredName?: string, preferredPhone?: string) => {
      if (resolvingUidRef.current === user.uid) return;
      resolvingUidRef.current = user.uid;
      try {
        const bootSnap = await getDoc(doc(db, 'system', 'bootstrap'));
        if (!bootSnap.exists()) {
          const draft = {
            name: (preferredName || user.displayName || '').trim(),
            phone: (preferredPhone || '').trim(),
          };
          draftRef.current = draft;
          setSetupDraft(draft);
          setBootstrapState(null);
          setNeedsFirstSetup(true);
          setAuthReady(true);
          return;
        }

        setBootstrapState(bootSnap.data() as BootstrapState);
        setNeedsFirstSetup(false);
        await ensurePostBootstrapUserDoc(user, preferredName, preferredPhone);
      } catch (error) {
        console.error('Bootstrap resolution failed:', error);
        setAuthReady(true);
      } finally {
        resolvingUidRef.current = null;
      }
    },
    [ensurePostBootstrapUserDoc],
  );

  // Subscribe to Firebase auth state
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (user) => {
      setFirebaseUser(user);
      if (!user) {
        setProfile(null);
        setAvatarUrl(null);
        setBootstrapState(null);
        setNeedsFirstSetup(false);
        setSetupDraft({ name: '', phone: '' });
        draftRef.current = { name: '', phone: '' };
        clearClubAndAdminState();
        setAuthReady(true);
      } else {
        setAuthReady(false);
      }
    });
    return unsub;
  }, [clearClubAndAdminState]);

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
          setNeedsFirstSetup(false);
          setAuthReady(true);
        } else {
          setProfile(null);
          if (!isManualRegisteringRef.current) {
            void resolveMissingProfile(firebaseUser, draftRef.current.name, draftRef.current.phone);
          }
        }
      },
      (error) => {
        handleFirestoreError(error, OperationType.GET, userPath);
      },
    );

    return unsub;
  }, [firebaseUser, resolveMissingProfile]);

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

    const clubPath = 'club/profile';
    const unsubClub = onSnapshot(
      doc(db, 'club', 'profile'),
      (snap) => {
        if (snap.exists()) {
          setClubProfile(snap.data() as ClubProfile);
        } else {
          setClubProfile(DEFAULT_CLUB_PROFILE);
        }
      },
      (error) => {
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

    const logoPath = 'clubAssets/logo';
    const unsubLogo = onSnapshot(
      doc(db, 'clubAssets', 'logo'),
      (snap) => {
        if (snap.exists()) {
          const data = snap.data() as { dataUrl?: string };
          setClubLogoUrl(data.dataUrl || null);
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

  // President-only live listeners: bootstrap count, users list, pre-approved list
  useEffect(() => {
    if (!firebaseUser || !isPresident) {
      setAllUsers([]);
      setPreApprovedList([]);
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

    return () => {
      unsubBoot();
      unsubUsers();
      unsubInvites();
    };
  }, [firebaseUser, isPresident]);

  const loginWithEmail = useCallback(async (email: string, password: string) => {
    await signInWithEmailAndPassword(auth, normalizeEmail(email), password);
  }, []);

  const loginWithGoogle = useCallback(async () => {
    await signInWithPopup(auth, googleProvider);
  }, []);

  const signupWithEmail = useCallback(
    async ({ name, phone, email, password }: SignupInput) => {
      const cleanName = name.trim();
      const cleanPhone = phone.trim();
      const cleanEmail = normalizeEmail(email);

      isManualRegisteringRef.current = true;
      draftRef.current = { name: cleanName, phone: cleanPhone };
      setSetupDraft({ name: cleanName, phone: cleanPhone });

      try {
        const credential = await createUserWithEmailAndPassword(auth, cleanEmail, password);
        if (cleanName) {
          await updateProfile(credential.user, { displayName: cleanName }).catch(() => {});
        }
        await resolveMissingProfile(credential.user, cleanName, cleanPhone);
      } finally {
        isManualRegisteringRef.current = false;
      }
    },
    [resolveMissingProfile],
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
              memberNumber: formatMemberNumber(nextSeq),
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

  const changePassword = useCallback(async (currentPassword: string, newPassword: string) => {
    const user = auth.currentUser;
    if (!user || !user.email) {
      throw new Error('লগইন করা নেই।');
    }
    const credential = EmailAuthProvider.credential(user.email, currentPassword);
    await reauthenticateWithCredential(user, credential);
    await updatePassword(user, newPassword);
  }, []);

  const logout = useCallback(async () => {
    await signOut(auth);
  }, []);

  const refreshUserBootstrap = useCallback(async () => {
    if (!firebaseUser) return;
    const snap = await getDoc(doc(db, 'system', 'bootstrap'));
    setBootstrapState(snap.exists() ? (snap.data() as BootstrapState) : null);
  }, [firebaseUser]);

  const pendingCount = useMemo(
    () => allUsers.filter((u) => u.status === AccountStatus.PENDING).length,
    [allUsers],
  );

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
      authReady,
      needsFirstSetup,
      setupDraft,
      loginWithEmail,
      loginWithGoogle,
      signupWithEmail,
      completeFirstSetup,
      resetPassword,
      changePassword,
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
      authReady,
      needsFirstSetup,
      setupDraft,
      loginWithEmail,
      loginWithGoogle,
      signupWithEmail,
      completeFirstSetup,
      resetPassword,
      changePassword,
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
