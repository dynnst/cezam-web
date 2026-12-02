import { initializeApp } from 'firebase/app';
import { getAI, GoogleAIBackend } from 'firebase/ai';
import { initializeAppCheck, ReCaptchaEnterpriseProvider } from 'firebase/app-check';
import { getAuth, GoogleAuthProvider } from 'firebase/auth';
import { getFirestore } from 'firebase/firestore';

export const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY || 'AIzaSyA3L99ghipyl8CNHlMXbcSigEebRU8foTM',
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN || 'cezam-web.firebaseapp.com',
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID || 'cezam-web',
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET || 'cezam-web.firebasestorage.app',
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID || '719409305041',
  appId: import.meta.env.VITE_FIREBASE_APP_ID || '1:719409305041:web:8d907f0111bdb10fe73cf0',
};

export const firebaseApp = initializeApp(firebaseConfig);
export const firebaseAuth = getAuth(firebaseApp);
export const firestoreDb = getFirestore(firebaseApp);
export const googleAuthProvider = new GoogleAuthProvider();
googleAuthProvider.setCustomParameters({ prompt: 'select_account' });

export const AI_MODEL_NAME = import.meta.env.VITE_FIREBASE_AI_MODEL || 'gemini-3.5-flash-lite';
export const AI_FALLBACK_MODELS = Array.from(
  new Set([AI_MODEL_NAME, 'gemini-3.5-flash-lite', 'gemini-3.8-flash'])
);
export const firebaseAi = getAI(firebaseApp, { backend: new GoogleAIBackend() });

const appCheckSiteKey = import.meta.env.VITE_FIREBASE_APPCHECK_SITE_KEY;
if (typeof window !== 'undefined' && appCheckSiteKey) {
  if (import.meta.env.VITE_FIREBASE_APPCHECK_DEBUG_TOKEN === 'true') {
    (self as unknown as { FIREBASE_APPCHECK_DEBUG_TOKEN?: boolean }).FIREBASE_APPCHECK_DEBUG_TOKEN =
      true;
  }
  initializeAppCheck(firebaseApp, {
    provider: new ReCaptchaEnterpriseProvider(appCheckSiteKey),
    isTokenAutoRefreshEnabled: true,
  });
}
