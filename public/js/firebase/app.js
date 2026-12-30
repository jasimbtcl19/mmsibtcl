// Starts Firebase. Your settings stay in firebase-config.js.
import { initializeApp } from "https://www.gstatic.com/firebasejs/13.2.0/firebase-app.js";
import { getAuth } from "https://www.gstatic.com/firebasejs/13.2.0/firebase-auth.js";
import { getFirestore, doc, getDoc, setDoc, updateDoc, serverTimestamp } from "https://www.gstatic.com/firebasejs/13.2.0/firebase-firestore.js";
import { initializeAppCheck, ReCaptchaV3Provider } from "https://www.gstatic.com/firebasejs/13.2.0/firebase-app-check.js";
import { firebaseConfig } from "./firebase-config.js";

// Local testing helper: prints a debug token in the browser console
if (location.hostname === "localhost" || location.hostname === "127.0.0.1") self.FIREBASE_APPCHECK_DEBUG_TOKEN = true;

const app = initializeApp(firebaseConfig);

// App Check: turns on when a reCAPTCHA v3 site key is added in firebase-config.js
if (firebaseConfig.appCheckSiteKey) {
  initializeAppCheck(app, { provider: new ReCaptchaV3Provider(firebaseConfig.appCheckSiteKey), isTokenAutoRefreshEnabled: true });
}
export const auth = getAuth(app);
export const db = getFirestore(app);
export { firebaseConfig };

export async function getProfile(uid) {
  const snap = await getDoc(doc(db, "users", uid));
  return snap.exists() ? snap.data() : null;
}

// Creates the profile on first login, otherwise records the login time
export async function ensureProfile(user, organisationName) {
  const ref = doc(db, "users", user.uid);
  const snap = await getDoc(ref);
  if (snap.exists()) {
    if (snap.data().status === "inactive") {
      await auth.signOut();
      throw Object.assign(new Error("Account inactive"), { code: "app/inactive" });
    }
    await updateDoc(ref, { lastLoginAt: serverTimestamp() });
    return;
  }
  await setDoc(ref, {
    email: user.email,
    name: user.displayName || "",
    photoURL: user.photoURL || "",
    organisationName: (organisationName || user.displayName || "").slice(0, 200),
    role: "applicant",
    status: "active",
    createdAt: serverTimestamp(),
    lastLoginAt: serverTimestamp()
  });
}
