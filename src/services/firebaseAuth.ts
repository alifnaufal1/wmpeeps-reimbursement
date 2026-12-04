import { initializeApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  User,
} from 'firebase/auth';
import defaultFirebaseConfig from '../../firebase-applet-config.json';

function envOrFallback(envVal: unknown, fallback: string): string {
  const trimmed = typeof envVal === 'string' ? envVal.trim() : '';
  return trimmed || fallback;
}

export const ACTIVE_FIREBASE_CONFIG = {
  apiKey: envOrFallback(
    import.meta.env.VITE_FIREBASE_API_KEY,
    defaultFirebaseConfig.apiKey
  ),
  authDomain: envOrFallback(
    import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
    defaultFirebaseConfig.authDomain
  ),
  projectId: envOrFallback(
    import.meta.env.VITE_FIREBASE_PROJECT_ID,
    defaultFirebaseConfig.projectId
  ),
  storageBucket: envOrFallback(
    import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,
    defaultFirebaseConfig.storageBucket
  ),
  messagingSenderId: envOrFallback(
    import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
    defaultFirebaseConfig.messagingSenderId
  ),
  appId: envOrFallback(
    import.meta.env.VITE_FIREBASE_APP_ID,
    defaultFirebaseConfig.appId
  ),
};

const app = initializeApp(ACTIVE_FIREBASE_CONFIG);
const auth = getAuth(app);

// Hanya autentikasi identitas dasar (email & profil) — tidak meminta scope sensitif Sheets/Drive
// sehingga seluruh karyawan dapat login tanpa verifikasi Workspace yang memblokir akun Gmail.
const provider = new GoogleAuthProvider();
provider.setCustomParameters({
  prompt: 'select_account',
});

export const initAuth = (
  onAuthSuccess?: (user: User) => void,
  onAuthFailure?: () => void
) => {
  return onAuthStateChanged(auth, (user: User | null) => {
    if (user) {
      onAuthSuccess?.(user);
    } else {
      onAuthFailure?.();
    }
  });
};

export const googleSignIn = async (): Promise<User> => {
  const result = await signInWithPopup(auth, provider);
  return result.user;
};

export const getVerifiedIdToken = async (
  forceRefresh = false
): Promise<string> => {
  const currentUser = auth.currentUser;
  if (!currentUser) {
    throw new Error('Sesi Google tidak ditemukan. Silakan masuk kembali.');
  }
  return currentUser.getIdToken(forceRefresh);
};

export const logout = async (): Promise<void> => {
  await auth.signOut();
};
