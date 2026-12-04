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

function mapFirebaseAuthError(err: unknown): Error {
  const code =
    typeof err === 'object' && err !== null && 'code' in err
      ? String((err as { code?: unknown }).code || '')
      : '';

  if (code === 'auth/unauthorized-domain') {
    const host =
      typeof window !== 'undefined' ? window.location.hostname : '';
    if (host && host !== 'localhost') {
      return new Error(
        `Domain "${host}" belum terdaftar di Firebase Authorized Domains. Untuk development lokal, buka http://localhost:3000.`
      );
    }
    return new Error(
      'Domain aplikasi ini belum terdaftar di Firebase Console → Authentication → Settings → Authorized domains.'
    );
  }
  if (code === 'auth/popup-blocked') {
    return new Error(
      'Pop-up login Google diblokir oleh browser. Izinkan pop-up untuk situs ini lalu coba lagi.'
    );
  }
  if (
    code === 'auth/popup-closed-by-user' ||
    code === 'auth/cancelled-popup-request'
  ) {
    return new Error('Jendela login Google ditutup sebelum selesai.');
  }
  if (code === 'auth/network-request-failed') {
    return new Error(
      'Koneksi jaringan ke layanan login Google gagal. Periksa koneksi internet Anda lalu coba lagi.'
    );
  }
  if (err instanceof Error) return err;
  return new Error('Gagal masuk dengan Google. Silakan coba lagi.');
}

export const googleSignIn = async (): Promise<User> => {
  try {
    const result = await signInWithPopup(auth, provider);
    return result.user;
  } catch (err) {
    throw mapFirebaseAuthError(err);
  }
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
