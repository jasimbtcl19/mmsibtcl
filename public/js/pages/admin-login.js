// Admin Portal login — only officer / admin / revenue / superadmin accounts can enter here.
import { auth, db } from "../firebase/app.js";
import { signInWithEmailAndPassword, signOut, setPersistence, browserLocalPersistence } from "../vendor/firebase.js?v=3";
import { doc, getDoc } from "../vendor/firebase.js?v=3";

const STAFF = ["officer", "admin", "revenue", "superadmin"];
const msg = document.getElementById("a-msg");
const btn = document.getElementById("a-btn");
function say(t) { msg.textContent = t; }

try { await setPersistence(auth, browserLocalPersistence); } catch (e) {}

document.getElementById("admin-form").addEventListener("submit", async function (e) {
  e.preventDefault();
  const email = document.getElementById("a-email").value.trim();
  const pass = document.getElementById("a-pass").value;
  btn.disabled = true; say("Signing in\u2026");
  try {
    const cred = await signInWithEmailAndPassword(auth, email, pass);
    const token = await cred.user.getIdTokenResult(true);
    let role = token.claims.role || "";
    if (!role) { try { const p = await getDoc(doc(db, "users", cred.user.uid)); if (p.exists()) role = p.data().role || ""; } catch (e2) {} }
    if (STAFF.indexOf(role) === -1) {
      await signOut(auth);
      say("This account does not have admin access (role: " + (role || "none") + "). Use the normal login for applicants.");
      btn.disabled = false;
      return;
    }
    say("Welcome. Opening the " + role + " dashboard\u2026");
    location.replace("dashboard.html");
  } catch (err) {
    const code = err && err.code ? err.code : "";
    if (code === "auth/invalid-credential" || code === "auth/wrong-password" || code === "auth/user-not-found") say("Wrong e-mail or password.");
    else if (code === "auth/too-many-requests") say("Too many attempts. Please wait a few minutes and try again.");
    else say("Could not sign in (" + (code || (err && err.message) || "error") + ").");
    btn.disabled = false;
  }
});
