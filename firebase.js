// Configuration Firebase - À REMPLACER avec vos propres clés
const firebaseConfig = {
    apiKey: "AIzaSyDg3xN8Hx_C_VFSmUNSb187hpaZVJZdJ8A",
    authDomain: "uccos-eab26.firebaseapp.com",
    projectId: "uccos-eab26",
    storageBucket: "uccos-eab26.firebasestorage.app",
    messagingSenderId: "130441189932",
    appId:"1:130441189932:web:20288f60f266daf9d84f89"
};

// Import Firebase via CDN
import { initializeApp } from 'https://www.gstatic.com/firebasejs/10.7.1/firebase-app.js';
import { getAuth, GoogleAuthProvider, signInWithPopup, signOut, onAuthStateChanged } from 'https://www.gstatic.com/firebasejs/10.7.1/firebase-auth.js';
import { getFirestore, collection, doc, getDoc, setDoc, updateDoc, query, where, onSnapshot, getDocs, addDoc, serverTimestamp, Timestamp } from 'https://www.gstatic.com/firebasejs/10.7.1/firebase-firestore.js';

// Initialisation Firebase
const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);
const googleProvider = new GoogleAuthProvider();

// Export pour utilisation dans autres fichiers
export { 
    auth, 
    db, 
    googleProvider, 
    Timestamp, 
    collection, 
    doc, 
    getDoc, 
    setDoc, 
    updateDoc, 
    query, 
    where, 
    onSnapshot, 
    getDocs, 
    addDoc, 
    serverTimestamp,
    signInWithPopup,
    signOut,
    onAuthStateChanged
};
