import { qrBox } from "../shared/qr.js";
import { auth, ensureProfile } from "../firebase/app.js";
import { GoogleAuthProvider, signInWithPopup, signInWithEmailAndPassword, createUserWithEmailAndPassword,
  updateProfile, sendEmailVerification, sendPasswordResetEmail, setPersistence,
  browserLocalPersistence, browserSessionPersistence } from "../vendor/firebase.js?v=3";

const $ = function (id) { return document.getElementById(id); };
const msg = $("msg");

const errors = {
  "app/inactive": "This account is inactive. Contact BTCL.",
  "auth/invalid-credential": "Wrong email or password.",
  "auth/email-already-in-use": "This email already has an account. Log in instead.",
  "auth/weak-password": "Choose a stronger password.",
  "auth/too-many-requests": "Too many attempts. Wait a while and try again.",
  "auth/popup-closed-by-user": "Google sign-in was closed.",
  "auth/popup-blocked": "Allow pop-ups for this site, then try again.",
  "auth/unauthorized-domain": "This website address is not authorised in Firebase.",
  "auth/user-disabled": "This account is disabled. Contact BTCL.",
  "auth/network-request-failed": "No connection. Check your internet.",
  "permission-denied": "Profile was not saved. Check the Firestore rules."
};

// Runs one action with loading and error messages
async function run(action) {
  const buttons = document.querySelectorAll("main button");
  buttons.forEach(function (b) { b.disabled = true; });
  msg.textContent = "Please wait…";
  try {
    await action();
  } catch (error) {
    console.error(error);
    msg.textContent = errors[error.code] || "Something went wrong (" + error.code + ").";
  }
  buttons.forEach(function (b) { b.disabled = false; });
}

function show(name) {
  ["login", "register"].forEach(function (n) {
    $(n + "-form").hidden = n !== name;
    $("tab-" + n).setAttribute("aria-pressed", n === name);
  });
  msg.textContent = "";
}
$("tab-login").onclick = function () { show("login"); };
$("tab-register").onclick = function () { show("register"); };
if (location.hash === "#register") show("register");

document.querySelectorAll(".show-pw").forEach(function (box) {
  box.onchange = function () {
    box.closest("form").querySelectorAll('input[autocomplete$="password"]').forEach(function (input) {
      input.type = box.checked ? "text" : "password";
    });
  };
});

function applyRemember() {
  // Always keep the login in the browser (local persistence), so pages opened in a new tab
  // from the dashboard / admin panel (details, review, PDF) stay signed in.
  const box = $("remember");
  if (box) box.checked = true;
  return setPersistence(auth, browserLocalPersistence);
}

async function finish(user, organisationName) {
  await ensureProfile(user, organisationName);
  // Organization accounts stay on the status page until admin approval + email verification
  try {
    const { getProfile } = await import("../firebase/app.js");
    const gate = await import("../shared/org.js");
    const profile = await getProfile(user.uid);
    if (profile && profile.status === "pending") { location.href = "/pending.html"; return; }
    if (profile && !(await gate.orgAllowsAccess(user.uid, profile))) { location.href = "/pending.html"; return; }
  } catch (error) { /* legacy accounts go straight to the dashboard */ }
  location.href = "dashboard.html";
}

$("login-form").onsubmit = function (event) {
  event.preventDefault();
  run(async function () {
    await applyRemember();
    const result = await signInWithEmailAndPassword(auth, $("email").value, $("password").value);
    await finish(result.user);
  });
};

$("register-form").onsubmit = function (event) {
  event.preventDefault();
  if ($("pw").value !== $("pw2").value) { msg.textContent = "The two passwords do not match."; return; }
  run(async function () {
    await applyRemember();
    const org = $("org").value.trim();
    const result = await createUserWithEmailAndPassword(auth, $("reg-email").value, $("pw").value);
    await updateProfile(result.user, { displayName: org });
    await sendEmailVerification(result.user);
    await finish(result.user, org);
  });
};

$("google").onclick = function () {
  run(async function () {
    const result = await signInWithPopup(auth, new GoogleAuthProvider());
    await finish(result.user);
  });
};

$("forgot").onclick = function () {
  if (!$("email").value) { msg.textContent = "Type your email first."; return; }
  run(async function () {
    await sendPasswordResetEmail(auth, $("email").value);
    msg.textContent = "If an account exists, a reset email has been sent. Check spam too.";
  });
};

$("remember").onchange = applyRemember;
applyRemember();
auth.authStateReady().then(function () {
  if (auth.currentUser) location.href = "dashboard.html";
});

// QR login: a phone scanning the code opens the same login page there
(function () {
  const slot = document.getElementById("qr-slot");
  if (!slot) return;
  try { qrBox(slot, location.origin + "/login.html", "Scan with your phone camera — opens the login page on your phone", 132); } catch (e) {}
})();
