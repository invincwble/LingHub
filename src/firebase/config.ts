import { initializeApp } from 'firebase/app';
import { getAuth } from 'firebase/auth';
import { getFirestore } from 'firebase/firestore';

const firebaseConfig = {
  apiKey: 'AIzaSyCyO9gjNzE5Sj9vMzA_vXmpjTOvVeQS8oA',
  authDomain: 'linghub-e5220.firebaseapp.com',
  projectId: 'linghub-e5220',
  storageBucket: 'linghub-e5220.firebasestorage.app',
  messagingSenderId: '106360651627',
  appId: '1:106360651627:web:9b2cde8179f83b425c562e',
};

export const firebaseApp = initializeApp(firebaseConfig);
export const auth = getAuth(firebaseApp);
export const db = getFirestore(firebaseApp);
