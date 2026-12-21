import {
  GoogleAuthProvider,
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  reload,
  sendEmailVerification,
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

export class EmailVerificationRequiredError extends Error {
  email: string;
  justSent: boolean;

  constructor(email: string, justSent: boolean) {
    super(
      justSent
        ? `Verification email sent to ${email}. Please click the link in your inbox before signing in.`
        : `Your email (${email}) is not verified yet. Please check your inbox or resend the verification email.`,
    );
    this.name = 'EmailVerificationRequiredError';
    this.email = email;
    this.justSent = justSent;
  }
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
      const isGoogle = fbUser.providerData.some((p) => p.providerId === 'google.com');
      // Enforce email ownership verification for email/password accounts
      if (!isGoogle && !fbUser.emailVerified) {
        callback(null);
        return;
      }
      callback({
        uid: fbUser.uid,
        email: fbUser.email || '',
        displayName: fbUser.displayName || fbUser.email?.split('@')[0] || 'Advocate',
        provider: isGoogle ? 'firebase-google' : 'firebase-email',
      });
    } else {
      callback(getStoredLocalUser());
    }
  });
}

function getActionCodeSettings() {
  if (typeof window === 'undefined') return undefined;
  return {
    url: `${window.location.origin}/signin`,
    handleCodeInApp: false,
  };
}

export async function loginWithEmail(
  email: string,
  password: string,
): Promise<ChamberAuthUser> {
  const auth = getFirebaseAuth();
  if (!auth) {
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
  await reload(cred.user);

  if (!cred.user.emailVerified) {
    throw new EmailVerificationRequiredError(cred.user.email || email.trim(), false);
  }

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

  // Send mandatory verification email to confirm email ownership before granting access
  await sendEmailVerification(cred.user, getActionCodeSettings());
  throw new EmailVerificationRequiredError(cred.user.email || email.trim(), true);
}

export async function resendVerificationEmail(): Promise<void> {
  const auth = getFirebaseAuth();
  if (!auth || !auth.currentUser) {
    throw new Error('Please sign in with your email and password first to resend the verification email.');
  }
  await sendEmailVerification(auth.currentUser, getActionCodeSettings());
}

export async function checkEmailVerifiedAndContinue(): Promise<ChamberAuthUser | null> {
  const auth = getFirebaseAuth();
  if (!auth || !auth.currentUser) return null;
  await reload(auth.currentUser);
  if (!auth.currentUser.emailVerified) return null;

  return {
    uid: auth.currentUser.uid,
    email: auth.currentUser.email || '',
    displayName:
      auth.currentUser.displayName || auth.currentUser.email?.split('@')[0] || 'Advocate',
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
  provider.setCustomParameters({ prompt: 'select_account' });
  try {
    const cred = await signInWithPopup(auth, provider);
    return {
      uid: cred.user.uid,
      email: cred.user.email || '',
      displayName: cred.user.displayName || 'Advocate',
      provider: 'firebase-google',
    };
  } catch (err) {
    const code = (err as { code?: string })?.code;
    if (code === 'auth/unauthorized-domain') {
      const host = typeof window !== 'undefined' ? window.location.hostname : 'this domain';
      throw new Error(
        `Domain "${host}" is not authorized in Firebase Auth. Add "${host}" under Firebase Console → Authentication → Settings → Authorized domains.`,
      );
    }
    throw err;
  }
}

export async function sendChamberPasswordReset(email: string): Promise<void> {
  const auth = getFirebaseAuth();
  if (!auth) {
    throw new Error('Password reset emails require Firebase Auth configuration in .env.');
  }
  await sendPasswordResetEmail(auth, email.trim(), getActionCodeSettings());
}

export async function signOutChamber(): Promise<void> {
  clearLocalOfflineUser();
  const auth = getFirebaseAuth();
  if (auth && isFirebaseConfigured()) {
    await signOut(auth);
  }
}
