// Import the functions you need from the SDKs you need
import { initializeApp } from "firebase/app";
// Your web app's Firebase configuration.
// Note: Firebase *client* config values (apiKey, appId, etc.) are safe to
// ship in client code — they identify your project, they don't authorize
// anything by themselves. Access is controlled by your Firestore/Database
// security rules, not by keeping this object secret.
const firebaseConfig = {
  apiKey: "AIzaSyDlgRv0lNzbFviDvjzTud4uDXVxpMQsEt0",
  authDomain: "gilead-serverless.firebaseapp.com",
  projectId: "gilead-serverless",
  storageBucket: "gilead-serverless.firebasestorage.app",
  messagingSenderId: "485185107766",
  appId: "1:485185107766:web:4faa8c881b6ee627c86597",
  measurementId: "G-7QDPHN1R6N"
};

// Initialize Firebase
const app = initializeApp(firebaseConfig);

import {
  getAuth,
  initializeAuth,
  indexedDBLocalPersistence,
  browserLocalPersistence,
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  signOut,
  onAuthStateChanged,
  type User,
} from "firebase/auth";

import { Capacitor } from "@capacitor/core";
import { API_BASE_URL } from "./config";

const auth = Capacitor.isNativePlatform()
  ? initializeAuth(app, {
      persistence: [indexedDBLocalPersistence, browserLocalPersistence],
    })
  : getAuth(app);

export const createUser = (email: string, password: string) => {
  return createUserWithEmailAndPassword(auth, email, password);
};

export const signInUser = (email: string, password: string) => {
  return signInWithEmailAndPassword(auth, email, password);
};

export const signOutUser = () => {
  return signOut(auth);
};

// The worker stays signed in on this phone (saved in IndexedDB) until they tap Log out.
// The first callback reports the saved session (or null) once Firebase has read it back.
export const onAuthChange = (callback: (user: User | null) => void) => onAuthStateChanged(auth, callback);

// Ask the backend (which holds the Firestore admin connection) whether this
// signed-in user already has a profile document.
export async function checkUserOnBackend() {
  const currentUser = auth.currentUser;
  if (!currentUser) {
    console.error('No logged in user found on client!');
    return null;
  }

  const token = await currentUser.getIdToken();
  const response = await fetch(`${API_BASE_URL}/api/check_user`, {
    method: 'GET',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${token}`,
    },
  });

  // 404 is a normal answer ("no profile yet"); anything else that isn't 200 is a real failure
  if (!response.ok && response.status !== 404) {
    throw new Error(`check_user failed with status ${response.status}`);
  }
  return response.json();
}

// Upload user data to Firestore
import { setDoc, doc, getFirestore } from "firebase/firestore";

const db = getFirestore(app);

export const uploadUserData = async (uid: string, data: any) => {
  try {
    await setDoc(doc(db, "users", uid), data);
    console.log("Document written with ID: ", uid);
  } catch (e) {
    console.error("Error adding document: ", e);
  }
}

import {
  getDatabase,
  ref,
  onValue,
  onDisconnect,
  set,
  serverTimestamp,
  goOffline,
  goOnline,
} from "firebase/database";

const rt_db = getDatabase(app);

// ---- Presence: user_Status/{uid} = { state: "online" | "offline", last_changed } ----
// Shown in the admin portal as "Online now" / "Last seen …".
// - online while the app is open and connected
// - offline (stamped by the Firebase server) as soon as the connection drops: app sent to the
//   background or closed, phone loses signal, or the worker logs out
let presenceUid: string | null = null;
let stopConnectedListener: (() => void) | null = null;

const statusRef = (uid: string) => ref(rt_db, `user_Status/${uid}`);
const offline = () => ({ state: "offline", last_changed: serverTimestamp() });

// Safe to call repeatedly; only one tracker runs per signed-in worker.
export function startPresence(uid: string) {
  if (presenceUid === uid) return;
  stopConnectedListener?.();
  presenceUid = uid;
  // fires on every (re)connect, so the worker is marked online again after a drop
  stopConnectedListener = onValue(ref(rt_db, ".info/connected"), async (snapshot) => {
    if (snapshot.val() !== true || presenceUid !== uid) return;
    try {
      // register the server-side "offline" fallback first, then go online
      await onDisconnect(statusRef(uid)).set(offline());
      await set(statusRef(uid), { state: "online", last_changed: serverTimestamp() });
    } catch (e) {
      console.error("Error updating presence:", e);
    }
  });
}

// Before signing out: mark offline now (while still signed in, so the rules allow the write).
export async function stopPresence() {
  const uid = presenceUid;
  stopConnectedListener?.();
  stopConnectedListener = null;
  presenceUid = null;
  if (!uid) return;
  const timeout = new Promise((resolve) => setTimeout(resolve, 3000)); // no signal: don't hang sign-out
  await Promise.race([
    Promise.all([onDisconnect(statusRef(uid)).cancel(), set(statusRef(uid), offline())]).catch((e) =>
      console.error("Error marking offline:", e),
    ),
    timeout,
  ]);
}

// App sent to the background / brought back. Dropping the connection makes the server
// run the onDisconnect above, so "last seen" is when they actually left the app.
export const pausePresence = () => goOffline(rt_db);
export const resumePresence = () => goOnline(rt_db);

// Withdraw an application, or drop out of an assigned shift (up to 24h before it starts)
export async function withdrawFromShift(shiftId: string) {
  const currentUser = auth.currentUser;
  if (!currentUser) throw new Error('You must be signed in.');
  const response = await fetch(`${API_BASE_URL}/api/withdraw_shift`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${await currentUser.getIdToken()}` },
    body: JSON.stringify({ shiftId }),
  });
  const body = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(body.error ?? 'Could not withdraw from this shift');
  return body;
}

// Apply to (claim) a shift
export async function applyToShift(shiftId: string) {
  const currentUser = auth.currentUser;
  if (!currentUser) throw new Error('You must be signed in to book a shift.');

  const token = await currentUser.getIdToken();
  const response = await fetch(`${API_BASE_URL}/api/apply_shift`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${token}`,
    },
    body: JSON.stringify({ shiftId}),
  });

  if (!response.ok) {
    const body = await response.json().catch(() => ({}));
    throw new Error(body.error ?? 'Failed to book shift');
  }

  return response.json();
}
