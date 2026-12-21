import {
  GoogleAuthProvider,
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
} from 'firebase/auth';
import { getFirebaseAuth, isFirebaseConfigured } from './config';

export interface ChamberAuthUser {
  uid: string;
  email: string;
  displayName: string;
  provider: 'firebase-email' | 'firebase-google' | 'local-offline';
}

const LOCAL_SESSION_KEY = 'vakildesk_local_auth_user_v1';

export function getStoredLocalUser(): ChamberAuthUser | null {
  try {
    const raw = localStorage.getItem(LOCAL_SESSION_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as ChamberAuthUser;
  } catch {
    return null;
  }
}

export function saveLocalOfflineUser(user: ChamberAuthUser): void {
  try {
    localStorage.setItem(LOCAL_SESSION_KEY, JSON.stringify(user));
  } catch {
    // ignore storage quota errors
  }
}

export function clearLocalOfflineUser(): void {
  try {
    localStorage.removeItem(LOCAL_SESSION_KEY);
  } catch {
    // ignore
  }
}

export function subscribeChamberAuth(
  callback: (user: ChamberAuthUser | null) => void,
): () => void {
  const auth = getFirebaseAuth();
  if (!auth) {
    callback(getStoredLocalUser());
    return () => {};
  }

  return onAuthStateChanged(auth, (fbUser) => {
    if (fbUser) {
      callback({
        uid: fbUser.uid,
        email: fbUser.email || '',
        displayName: fbUser.displayName || fbUser.email?.split('@')[0] || 'Advocate',
        provider:
          fbUser.providerData[0]?.providerId === 'google.com'
            ? 'firebase-google'
            : 'firebase-email',
      });
    } else {
      callback(getStoredLocalUser());
    }
  });
}

export async function loginWithEmail(
  email: string,
  password: string,
): Promise<ChamberAuthUser> {
  const auth = getFirebaseAuth();
  if (!auth) {
    // Clean local offline chamber account fallback when Firebase .env is not configured yet
    const user: ChamberAuthUser = {
      uid: `local_${email.trim().toLowerCase().replace(/[^a-z0-9]/g, '_')}`,
      email: email.trim(),
      displayName: email.trim().split('@')[0] || 'Advocate',
      provider: 'local-offline',
    };
    saveLocalOfflineUser(user);
    return user;
  }

  const cred = await signInWithEmailAndPassword(auth, email.trim(), password);
  return {
    uid: cred.user.uid,
    email: cred.user.email || email.trim(),
    displayName: cred.user.displayName || email.trim().split('@')[0],
    provider: 'firebase-email',
  };
}

export async function registerWithEmail(
  fullName: string,
  email: string,
  password: string,
): Promise<ChamberAuthUser> {
  const auth = getFirebaseAuth();
  if (!auth) {
    const user: ChamberAuthUser = {
      uid: `local_${email.trim().toLowerCase().replace(/[^a-z0-9]/g, '_')}`,
      email: email.trim(),
      displayName: fullName.trim() || email.trim().split('@')[0],
      provider: 'local-offline',
    };
    saveLocalOfflineUser(user);
    return user;
  }

  const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
  if (fullName.trim()) {
    await updateProfile(cred.user, { displayName: fullName.trim() });
  }
  return {
    uid: cred.user.uid,
    email: cred.user.email || email.trim(),
    displayName: fullName.trim() || cred.user.displayName || 'Advocate',
    provider: 'firebase-email',
  };
}

export async function loginWithGoogle(): Promise<ChamberAuthUser> {
  const auth = getFirebaseAuth();
  if (!auth) {
    throw new Error(
      'Firebase credentials are not configured in .env yet. Sign in with Email or Live Demo locally, or add VITE_FIREBASE_* keys to enable Google Sign-In.',
    );
  }
  const provider = new GoogleAuthProvider();
  const cred = await signInWithPopup(auth, provider);
  return {
    uid: cred.user.uid,
    email: cred.user.email || '',
    displayName: cred.user.displayName || 'Advocate',
    provider: 'firebase-google',
  };
}

export async function sendChamberPasswordReset(email: string): Promise<void> {
  const auth = getFirebaseAuth();
  if (!auth) {
    throw new Error('Password reset emails require Firebase Auth configuration in .env.');
  }
  await sendPasswordResetEmail(auth, email.trim());
}

export async function signOutChamber(): Promise<void> {
  clearLocalOfflineUser();
  const auth = getFirebaseAuth();
  if (auth && isFirebaseConfigured()) {
    await signOut(auth);
  }
}
