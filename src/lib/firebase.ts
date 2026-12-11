import { initializeApp, getApps, getApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider } from 'firebase/auth';
import { initializeFirestore, getFirestore } from 'firebase/firestore';
import { getStorage } from 'firebase/storage';
import { initializeAppCheck, ReCaptchaV3Provider, getToken as getAppCheckToken, type AppCheck } from 'firebase/app-check';
import firebaseConfigData from '../../firebase-applet-config.json';

const firebaseConfig = {
  apiKey: firebaseConfigData.apiKey,
  authDomain: firebaseConfigData.authDomain,
  projectId: firebaseConfigData.projectId,
  storageBucket: firebaseConfigData.storageBucket,
  messagingSenderId: firebaseConfigData.messagingSenderId,
  appId: firebaseConfigData.appId,
  measurementId: firebaseConfigData.measurementId,
};

const app = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);

export const auth = getAuth(app);
export const googleProvider = new GoogleAuthProvider();
export const storage = getStorage(app);

// Initialize Firestore with long-polling to prevent WebChannel connection drops in containerized / preview iframes
const firestoreDbId = firebaseConfigData.firestoreDatabaseId || undefined;

export const db = (() => {
  try {
    return initializeFirestore(
      app,
      {
        experimentalForceLongPolling: true,
      },
      firestoreDbId
    );
  } catch {
    return firestoreDbId ? getFirestore(app, firestoreDbId) : getFirestore(app);
  }
})();

export interface AppCheckStatus {
  mode: 'enforced_or_monitoring' | 'staged_unconfigured' | 'ssr_skipped' | 'init_error';
  siteKeyConfigured: boolean;
  debugTokenEnabled: boolean;
  error?: string;
}

const getAppCheckEnv = (): { siteKey: string; debugToken: string; isDev: boolean } => {
  const viteEnv =
    typeof import.meta !== 'undefined' && (import.meta as unknown as { env?: Record<string, unknown> }).env
      ? (import.meta as unknown as { env: Record<string, unknown> }).env
      : {};
  const configSiteKey = (firebaseConfigData as { recaptchaSiteKey?: string }).recaptchaSiteKey || '';
  const siteKey = String(viteEnv.VITE_FIREBASE_APPCHECK_SITE_KEY || configSiteKey || '').trim();
  const debugToken = String(viteEnv.VITE_FIREBASE_APPCHECK_DEBUG_TOKEN || '').trim();
  const isDev = Boolean(viteEnv.DEV);
  return { siteKey, debugToken, isDev };
};

let appCheckInstance: AppCheck | null = null;
let appCheckStatus: AppCheckStatus = {
  mode: 'ssr_skipped',
  siteKeyConfigured: false,
  debugTokenEnabled: false,
};

if (typeof window !== 'undefined') {
  const { siteKey, debugToken, isDev } = getAppCheckEnv();
  if (!siteKey) {
    // Staged rollout: safe no-op until owner sets VITE_FIREBASE_APPCHECK_SITE_KEY
    appCheckStatus = {
      mode: 'staged_unconfigured',
      siteKeyConfigured: false,
      debugTokenEnabled: false,
    };
  } else {
    try {
      const host = window.location.hostname;
      const isLocalHost =
        isDev || host === 'localhost' || host === '127.0.0.1' || host.endsWith('.local');
      let debugTokenEnabled = false;
      if (isLocalHost && debugToken) {
        (self as unknown as { FIREBASE_APPCHECK_DEBUG_TOKEN?: string | boolean }).FIREBASE_APPCHECK_DEBUG_TOKEN =
          debugToken === 'true' ? true : debugToken;
        debugTokenEnabled = true;
      }

      appCheckInstance = initializeAppCheck(app, {
        provider: new ReCaptchaV3Provider(siteKey),
        isTokenAutoRefreshEnabled: true,
      });

      appCheckStatus = {
        mode: 'enforced_or_monitoring',
        siteKeyConfigured: true,
        debugTokenEnabled,
      };
    } catch (error) {
      appCheckStatus = {
        mode: 'init_error',
        siteKeyConfigured: true,
        debugTokenEnabled: false,
        error: error instanceof Error ? error.message : String(error),
      };
    }
  }
}

export const appCheck = appCheckInstance;
export const getAppCheckStatus = (): AppCheckStatus => ({ ...appCheckStatus });

/**
 * Safely retrieves the current Firebase App Check token when App Check is initialized.
 * Returns null without throwing when App Check is in staged unconfigured mode or SSR.
 */
export const getAppCheckTokenSafe = async (): Promise<string | null> => {
  if (!appCheckInstance || typeof window === 'undefined') return null;
  try {
    const tokenRes = await getAppCheckToken(appCheckInstance, false);
    return tokenRes?.token || null;
  } catch {
    return null;
  }
};

export default app;


