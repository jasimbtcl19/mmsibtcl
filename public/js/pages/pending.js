// Registration status page: pending approval / email verification / resubmit
import { auth, db, getProfile } from "../firebase/app.js";
import { $ } from "../applicant/common.js";
import { ORG_STATUS, getMyOrg } from "../shared/org.js";
import { notify } from "../shared/notify.js";
import { sendEmailVerification, signOut } from "../vendor/firebase.js?v=3";
import { collection, doc, getDocs, updateDoc, setDoc, serverTimestamp } from "../vendor/firebase.js?v=3";

const STATUS_TEXT = {};
STATUS_TEXT[ORG_STATUS.PENDING] = "Pending Admin Approval — BTCL admin will review your organization and documents.";
STATUS_TEXT[ORG_STATUS.APPROVED_EMAIL] = "Approved by BTCL. Email verification is pending — open the verification link sent to your email.";
STATUS_TEXT[ORG_STATUS.VERIFIED] = "Verified - Account Active. You can use the dashboard now.";
STATUS_TEXT[ORG_STATUS.INFO] = "Additional information required — please update your registration and resubmit.";
STATUS_TEXT[ORG_STATUS.REJECTED] = "Registration rejected — see the remarks below.";

await auth.authStateReady();
const user = auth.currentUser;
if (!user) { location.replace("/login.html"); await new Promise(function () {}); }
const profile = user ? await getProfile(user.uid).catch(function () { return null; }) : null;
const org = user ? await getMyOrg(user.uid, profile).catch(function () { return null; }) : null;
if (!org) { location.replace("/dashboard.html"); await new Promise(function () {}); }

function msg(text, ok) { $("msg").textContent = text; $("msg").className = "msg" + (ok ? " ok" : ""); }
function btn(parent, text, cls, action) { const b = document.createElement("button"); b.type = "button"; if (cls) b.className = cls; b.textContent = text; b.onclick = action; parent.appendChild(b); parent.appendChild(document.createTextNode(" ")); return b; }

async function addHistory(status, note) {
  try {
    await setDoc(doc(collection(db, "organizations", org.id, "history")), { status: status, note: note, actorUid: user.uid, actorName: user.displayName || user.email || "", at: serverTimestamp() });
  } catch (e) {}
}

async function activate() {
  try {
    await user.getIdToken(true);
    await updateDoc(doc(db, "organizations", org.id), { status: ORG_STATUS.VERIFIED, updatedAt: serverTimestamp() });
    await addHistory(ORG_STATUS.VERIFIED, "Email verified — account activated");
    await notify(db, user.uid, "Email verified", "Your email address is verified and your organization account is active.", "/dashboard.html", org.id);
    location.replace("/dashboard.html");
  } catch (e) { msg("Could not activate: " + (e.code || e.message), false); }
}

function draw() {
  $("panel").hidden = false;
  $("org-name").textContent = org.name || "Organization";
  $("org-id").textContent = "Organization ID: " + org.id;
  const st = document.createElement("strong");
  st.textContent = org.status || "-";
  st.style.color = org.status === ORG_STATUS.VERIFIED ? "#0a7d32" : (org.status === ORG_STATUS.REJECTED ? "#b3261e" : "#8a5a00");
  const holder = $("org-status"); holder.textContent = ""; holder.appendChild(st);
  $("remarks").textContent = org.remarks ? "Remarks from BTCL: " + org.remarks : "";
  const act = $("actions"); act.textContent = "";

  if (org.status === ORG_STATUS.VERIFIED) {
    btn(act, "Go to dashboard", "primary", function () { location.href = "/dashboard.html"; });
  } else if (org.status === ORG_STATUS.APPROVED_EMAIL) {
    if (!user.emailVerified) {
      act.appendChild(document.createTextNode("Verification email: "));
      btn(act, "Send verification email", "", async function () {
        try { await sendEmailVerification(user); msg("Verification email sent to " + user.email + ". Check the inbox and spam folder.", true); }
        catch (e) { msg("Could not send the email (" + (e.code || e.message) + ").", false); }
      });
      btn(act, "I have verified — activate account", "primary", async function () { await user.reload(); if (auth.currentUser.emailVerified) await activate(); else msg("Email is not verified yet. Open the link in the email first.", false); });
    } else {
      btn(act, "Activate my account", "primary", activate);
    }
  } else if (org.status === ORG_STATUS.PENDING) {
    act.appendChild(document.createTextNode("Waiting for BTCL admin approval. You can update your information meanwhile: "));
    btn(act, "Update registration", "", function () { location.href = "/register-organization.html?update=1"; });
  } else {
    btn(act, "Update and resubmit", "primary", function () { location.href = "/register-organization.html?update=1"; });
  }
  btn(act, "Logout", "", async function () { await signOut(auth); location.href = "/login.html"; });
  msg(STATUS_TEXT[org.status] || "", true);
}

(async function () {
  try {
    const snap = await getDocs(collection(db, "organizations", org.id, "history"));
    const list = snap.docs.map(function (d) { return d.data(); }).sort(function (a, b) { return ((b.at && b.at.seconds) || 0) - ((a.at && a.at.seconds) || 0); });
    const ul = $("history"); ul.textContent = "";
    if (!list.length) ul.appendChild(Object.assign(document.createElement("li"), { textContent: "No entries yet." }));
    list.forEach(function (h) {
      const li = document.createElement("li");
      const when = h.at && h.at.toDate ? h.at.toDate().toLocaleString() : "";
      li.textContent = (h.status || "-") + " — " + (h.note || "") + " (" + when + ")";
      ul.appendChild(li);
    });
  } catch (e) { $("history").textContent = "Could not load history."; }
  // Auto: approved + not verified -> send the Firebase verification email once this page opens
  if (org.status === ORG_STATUS.APPROVED_EMAIL && !user.emailVerified) {
    sendEmailVerification(user).then(function () { msg("Verification email sent to " + user.email + ". Open the link, then press 'I have verified'.", true); }).catch(function () {});
  }
  // Auto: approved + already verified -> activate straight away
  if (org.status === ORG_STATUS.APPROVED_EMAIL && user.emailVerified) { await activate(); return; }
  draw();
})();
