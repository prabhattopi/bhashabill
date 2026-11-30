import { initializeApp, getApps, getApp, type FirebaseApp } from 'firebase/app';
import {
  initializeAppCheck,
  ReCaptchaV3Provider,
  type AppCheck,
} from 'firebase/app-check';
import {
  initializeFirestore,
  getFirestore,
  persistentLocalCache,
  persistentMultipleTabManager,
  type Firestore,
} from 'firebase/firestore';
import { getAuth, signInAnonymously, type Auth } from 'firebase/auth';
import {
  getRemoteConfig,
  fetchAndActivate,
  getBoolean,
  type RemoteConfig,
} from 'firebase/remote-config';

const firebaseConfig = {
  apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
  authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN,
  projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
  storageBucket: process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID,
  appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID,
};

export function isFirebaseConfigured(): boolean {
  return Boolean(firebaseConfig.apiKey && firebaseConfig.projectId && firebaseConfig.appId);
}

let appInstance: FirebaseApp | null = null;
let firestoreInstance: Firestore | null = null;
let authInstance: Auth | null = null;
let appCheckInstance: AppCheck | null = null;
let remoteConfigInstance: RemoteConfig | null = null;

export function getFirebaseApp(): FirebaseApp {
  if (!appInstance) {
    appInstance = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);
  }
  return appInstance;
}

export function initClientAppCheck(): AppCheck | null {
  if (typeof window === 'undefined' || !isFirebaseConfigured()) return null;
  if (appCheckInstance) return appCheckInstance;

  const debugToken = process.env.NEXT_PUBLIC_FIREBASE_APPCHECK_DEBUG_TOKEN;
  if (debugToken) {
    (self as unknown as { FIREBASE_APPCHECK_DEBUG_TOKEN?: string | boolean }).FIREBASE_APPCHECK_DEBUG_TOKEN =
      debugToken;
  }

  const siteKey =
    process.env.NEXT_PUBLIC_RECAPTCHA_SITE_KEY || '6LeIxAcTAAAAAJcZVRqyHh71UMIEGNQ_MXjiZKhI';

  try {
    appCheckInstance = initializeAppCheck(getFirebaseApp(), {
      provider: new ReCaptchaV3Provider(siteKey),
      isTokenAutoRefreshEnabled: true,
    });
  } catch (err) {
    console.warn('[BhashaBill] App Check already initialized or skipped:', err);
  }

  return appCheckInstance;
}

export function getOfflineFirestore(): Firestore {
  if (firestoreInstance) return firestoreInstance;
  const app = getFirebaseApp();

  if (typeof window === 'undefined') {
    firestoreInstance = getFirestore(app);
    return firestoreInstance;
  }

 try {
    firestoreInstance = initializeFirestore(app, {
      localCache: persistentLocalCache({
        tabManager: persistentMultipleTabManager(),
      }),
      experimentalAutoDetectLongPolling: true,
    });
  } catch {
    firestoreInstance = getFirestore(app);
  }
  return firestoreInstance;
}

export async function ensureAnonymousUser(): Promise<string | null> {
  if (typeof window === 'undefined' || !isFirebaseConfigured()) return null;
  if (!authInstance) {
    authInstance = getAuth(getFirebaseApp());
  }
  if (authInstance.currentUser) {
    return authInstance.currentUser.uid;
  }
  try {
    const cred = await signInAnonymously(authInstance);
    return cred.user.uid;
  } catch (err) {
    console.warn('[BhashaBill] Offline or Auth pending:', err);
    return null;
  }
}

export async function getHybridRemoteFlag(): Promise<boolean> {
  if (typeof window === 'undefined' || !isFirebaseConfigured()) return true;
  if (typeof navigator !== 'undefined' && !navigator.onLine) return true;

  try {
    if (!remoteConfigInstance) {
      remoteConfigInstance = getRemoteConfig(getFirebaseApp());
      remoteConfigInstance.settings.minimumFetchIntervalMillis = 60_000;
      remoteConfigInstance.settings.fetchTimeoutMillis = 3_000;
      remoteConfigInstance.defaultConfig = { prefer_on_device: true };
    }
    await Promise.race([
      fetchAndActivate(remoteConfigInstance),
      new Promise((_, reject) => setTimeout(() => reject(new Error('RC timeout')), 2_500)),
    ]);
    return getBoolean(remoteConfigInstance, 'prefer_on_device');
  } catch {
    return true;
  }
}