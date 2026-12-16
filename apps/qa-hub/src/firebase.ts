import { getApps, initializeApp } from 'firebase/app'
import { connectAuthEmulator, getAuth } from 'firebase/auth'
import { connectFirestoreEmulator, getFirestore } from 'firebase/firestore'

const useEmulator = import.meta.env.VITE_USE_EMULATOR === '1'
const app = getApps().find(candidate => candidate.name === 'qa-hub') ?? initializeApp({
  projectId: useEmulator ? 'demo-qa-portfolio' : 'qa-portfolio-c0ccb',
  apiKey: 'AIzaSyART22i4Vt_-nFKCfYLM_kZiCAw1UovpS4',
  authDomain: 'qa-portfolio-c0ccb.firebaseapp.com',
  storageBucket: 'qa-portfolio-c0ccb.firebasestorage.app',
  messagingSenderId: '527041204309',
  appId: '1:527041204309:web:2ee97eccbfa5b32c2404dc',
}, 'qa-hub')

export const auth = getAuth(app)
export const db = getFirestore(app)

if (useEmulator) {
  connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true })
  connectFirestoreEmulator(db, '127.0.0.1', 8080)
}
