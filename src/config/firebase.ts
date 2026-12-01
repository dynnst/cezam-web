import { initializeApp } from 'firebase/app';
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
