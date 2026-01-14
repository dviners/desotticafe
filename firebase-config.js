import { initializeApp } from "https://www.gstatic.com/firebasejs/9.6.1/firebase-app.js";
import { getFirestore, collection, addDoc, getDocs, onSnapshot, updateDoc, doc, deleteDoc, getDoc, setDoc, query, where, orderBy, limit, arrayUnion } from "https://www.gstatic.com/firebasejs/9.6.1/firebase-firestore.js";
import { getStorage, ref, uploadBytes, getDownloadURL } from "https://www.gstatic.com/firebasejs/9.6.1/firebase-storage.js";

// Sizin projenize (desotticofe) ait bağlantı bilgileri:
const firebaseConfig = {
  apiKey: "AIzaSyCWJbrUpcTW2DcRbOvZv2T_jhBojrHyJ9c",
  authDomain: "desotticofe.firebaseapp.com",
  projectId: "desotticofe",
  storageBucket: "desotticofe.firebasestorage.app",
  messagingSenderId: "28042257870",
  appId: "1:28042257870:web:b98944548d6b738bb2f79f79f"
};

// Uygulamayı Başlat
const app = initializeApp(firebaseConfig);
const db = getFirestore(app);
const storage = getStorage(app);

// Veritabanı ve fonksiyonları dışa aktar
export { db, storage, collection, addDoc, getDocs, onSnapshot, updateDoc, doc, deleteDoc, ref, uploadBytes, getDownloadURL, arrayUnion, getDoc, setDoc, query, where, orderBy, limit };
