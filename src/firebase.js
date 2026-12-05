import { initializeApp } from "firebase/app";
import { getFirestore } from "firebase/firestore";

const firebaseConfig = {
  apiKey: "AIzaSyBd8N4JpjDbMNo_dabL0dgzLgKvbEnL4hk",
  authDomain: "snaplet-6957b.firebaseapp.com",
  projectId: "snaplet-6957b",
  storageBucket: "snaplet-6957b.firebasestorage.app",
  messagingSenderId: "881822016159",
  appId: "1:881822016159:web:b737604358b0ab6770b8aa",
};

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app);
