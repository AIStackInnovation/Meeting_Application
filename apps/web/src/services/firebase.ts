// ============================================================
// AVI Meet — Firebase Service
// ============================================================

import { initializeApp } from 'firebase/app';
import { getAuth } from 'firebase/auth';
import { getFirestore } from 'firebase/firestore';

const firebaseConfig = {
  apiKey: "AIzaSyBiYFvwZxQ0r4vcxNRMRbQzle4c0TxE-hA",
  authDomain: "video-call-5419e.firebaseapp.com",
  projectId: "video-call-5419e",
  storageBucket: "video-call-5419e.firebasestorage.app",
  messagingSenderId: "336612899039",
  appId: "1:336612899039:web:04f618b95344799511d16a"
};

// Initialize Firebase
const app = initializeApp(firebaseConfig);

// Initialize Services
export const auth = getAuth(app);
export const db = getFirestore(app);
export default app;
