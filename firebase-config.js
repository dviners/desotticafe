import { initializeApp } from "https://www.gstatic.com/firebasejs/9.6.1/firebase-app.js";
import { getFirestore, collection, addDoc, getDocs, onSnapshot, updateDoc, doc, deleteDoc, getDoc, setDoc, query, where, orderBy, limit, arrayUnion } from "https://www.gstatic.com/firebasejs/9.6.1/firebase-firestore.js";
import { getStorage, ref, uploadBytes, getDownloadURL } from "https://www.gstatic.com/firebasejs/9.6.1/firebase-storage.js";

const firebaseConfig = {
    // BURAYA KENDİ FIREBASE AYARLARINIZI YAPIŞTIRIN
    apiKey: "AIzaSy...",
    authDomain: "proje-id.firebaseapp.com",
    projectId: "proje-id",
    storageBucket: "proje-id.appspot.com",
    messagingSenderId: "...",
    appId: "..."
};

const app = initializeApp(firebaseConfig);
const db = getFirestore(app);
const storage = getStorage(app);

export { db, storage, collection, addDoc, getDocs, onSnapshot, updateDoc, doc, deleteDoc, ref, uploadBytes, getDownloadURL, arrayUnion, getDoc, setDoc, query, where, orderBy, limit };