import { getApps, initializeApp } from 'firebase/app';
import {
  browserSessionPersistence,
  createUserWithEmailAndPassword,
  FacebookAuthProvider,
  getAuth,
  GoogleAuthProvider,
  inMemoryPersistence,
  setPersistence,
  signOut,
  updateProfile,
} from 'firebase/auth';
import {
  doc,
  getDocFromServer,
  getFirestore,
  initializeFirestore,
  memoryLocalCache,
  serverTimestamp,
  setDoc,
  type Firestore,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';
import { type FirestoreErrorInfo, OperationType } from '../types/club';

const app = initializeApp(firebaseConfig);
const dbId =
  firebaseConfig.firestoreDatabaseId &&
  firebaseConfig.firestoreDatabaseId !== '(default)'
    ? firebaseConfig.firestoreDatabaseId
    : undefined;

function createFirestoreInstance(): Firestore {
  try {
    // Memory cache per tab prevents cross-account IndexedDB collisions when
    // different accounts are signed in across separate browser tabs.
    return initializeFirestore(
      app,
      {
        localCache: memoryLocalCache(),
      },
      dbId,
    );
  } catch {
    return dbId ? getFirestore(app, dbId) : getFirestore(app);
  }
}

export const db = createFirestoreInstance();
export const auth = getAuth(app);
// Session persistence isolates each browser tab's Firebase Auth session inside sessionStorage
// so logging in/out in one tab never logs out or overwrites another tab.
export const authPersistenceReady = setPersistence(auth, browserSessionPersistence).catch(
  (error) => {
    console.warn('Session persistence setup failed:', error);
  },
);
export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });
export const facebookProvider = new FacebookAuthProvider();
facebookProvider.setCustomParameters({ display: 'popup' });

/**
 * Creates a real Firebase Auth account using an isolated in-memory secondary app
 * so the president's primary session is NEVER switched or interrupted.
 * Writes only the minimal pending users/{uid} profile as the new user, then signs out immediately.
 */
export async function createSecondaryInvitedAuthUser(params: {
  email: string;
  tempPassword: string;
  name: string;
  phone?: string;
}): Promise<{ uid: string; email: string }> {
  const secondaryName = 'invite-account-creator';
  const existing = getApps().find((a) => a.name === secondaryName);
  const secondaryApp = existing ?? initializeApp(firebaseConfig, secondaryName);
  const secondaryAuth = getAuth(secondaryApp);
  const secondaryDb =
    firebaseConfig.firestoreDatabaseId &&
    firebaseConfig.firestoreDatabaseId !== '(default)'
      ? getFirestore(secondaryApp, firebaseConfig.firestoreDatabaseId)
      : getFirestore(secondaryApp);

  await setPersistence(secondaryAuth, inMemoryPersistence);
  const cleanEmail = params.email.trim().toLowerCase();
  const cleanName = (params.name || cleanEmail.split('@')[0] || 'সদস্য').trim().slice(0, 100);
  const cleanPhone = (params.phone || '').trim().slice(0, 30);

  try {
    const cred = await createUserWithEmailAndPassword(
      secondaryAuth,
      cleanEmail,
      params.tempPassword,
    );
    await updateProfile(cred.user, { displayName: cleanName }).catch(() => {});
    await setDoc(doc(secondaryDb, 'users', cred.user.uid), {
      uid: cred.user.uid,
      name: cleanName,
      email: cleanEmail,
      phone: cleanPhone,
      bloodGroup: '',
      address: '',
      role: '',
      status: 'pending',
      hasPhoto: false,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return { uid: cred.user.uid, email: cleanEmail };
  } finally {
    await signOut(secondaryAuth).catch(() => {});
  }
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null,
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

let connectionChecked = false;

export async function testConnection(): Promise<void> {
  if (connectionChecked) return;
  connectionChecked = true;
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}

if (typeof window !== 'undefined') {
  window.setTimeout(() => {
    void testConnection();
  }, 2000);
}
