// Super Admin user management (free plan version). Firestore rules enforce permission.
import { auth, db, firebaseConfig } from "../firebase/app.js";
import { initializeApp } from "https://www.gstatic.com/firebasejs/13.2.0/firebase-app.js";
import { initializeAppCheck, ReCaptchaV3Provider } from "https://www.gstatic.com/firebasejs/13.2.0/firebase-app-check.js";
import { getAuth, setPersistence, inMemoryPersistence, createUserWithEmailAndPassword, deleteUser, signOut, sendPasswordResetEmail } from "https://www.gstatic.com/firebasejs/13.2.0/firebase-auth.js";
import { collection, doc, getDocs, writeBatch, serverTimestamp } from "https://www.gstatic.com/firebasejs/13.2.0/firebase-firestore.js";

const $ = function (id) { return document.getElementById(id); };
const msg = $("msg");
let users = [];

// A second connection, so creating a user does not sign you out
const creatorApp = initializeApp(firebaseConfig, "creator");
if (firebaseConfig.appCheckSiteKey) initializeAppCheck(creatorApp, { provider: new ReCaptchaV3Provider(firebaseConfig.appCheckSiteKey), isTokenAutoRefreshEnabled: true });
const creator = getAuth(creatorApp);

function addAudit(batch, action, targetId) {
  batch.set(doc(collection(db, "auditLogs")), {
    actorUid: auth.currentUser.uid, action: action, targetId: targetId, at: serverTimestamp()
  });
}

function dateText(value) {
  return value ? value.toDate().toLocaleDateString("en-GB") : "-";
}

function cell(row, text) {
  const td = document.createElement("td");
  td.textContent = text;
  row.appendChild(td);
  return td;
}

function button(parent, text, action) {
  const b = document.createElement("button");
  b.type = "button";
  b.textContent = text;
  b.onclick = async function () {
    b.disabled = true;
    try { await action(); } catch (error) { msg.textContent = "Action failed (" + error.code + ")."; }
    b.disabled = false;
  };
  parent.appendChild(b);
}

async function change(user, values, action) {
  const batch = writeBatch(db);
  batch.update(doc(db, "users", user.id), values);
  addAudit(batch, action, user.id);
  await batch.commit();
  msg.textContent = "Updated " + user.email + ".";
  await loadUsers();
}

function draw() {
  const word = $("search").value.trim().toLowerCase();
  const role = $("filter").value;
  $("rows").textContent = "";
  users.filter(function (u) {
    return (!role || u.role === role) && ((u.name || "") + " " + u.email).toLowerCase().includes(word);
  }).forEach(function (u) {
    const row = document.createElement("tr");
    [u.id, u.name || "-", u.email, u.role, u.status, dateText(u.createdAt), dateText(u.lastLoginAt)].forEach(function (t) { cell(row, t); });
    const actions = cell(row, "");
    if (u.role !== "superadmin") {
      const select = document.createElement("select");
      ["applicant", "officer", "admin", "revenue"].forEach(function (r) { select.add(new Option(r, r, false, r === u.role)); });
      select.setAttribute("aria-label", "Role for " + u.email);
      select.onchange = async function () {
        if (!confirm("Change role of " + u.email + " to " + select.value + "?")) { select.value = u.role; return; }
        try { await change(u, { role: select.value }, "CHANGE_ROLE_" + select.value.toUpperCase()); }
        catch (error) { msg.textContent = "Could not change the role."; select.value = u.role; }
      };
      actions.appendChild(select);
      const next = u.status === "active" ? "inactive" : "active";
      button(actions, next === "active" ? "Activate" : "Deactivate", async function () {
        if (confirm("Set " + u.email + " to " + next + "?")) await change(u, { status: next }, "SET_STATUS_" + next.toUpperCase());
      });
      button(actions, "Reset password", async function () {
        await sendPasswordResetEmail(auth, u.email);
        msg.textContent = "Reset email sent to " + u.email + ".";
      });
    }
    $("rows").appendChild(row);
  });
}

async function loadUsers() {
  const snap = await getDocs(collection(db, "users"));
  users = snap.docs.map(function (d) { return Object.assign({ id: d.id }, d.data()); });
  draw();
}

$("create").onsubmit = async function (event) {
  event.preventDefault();
  const submit = event.target.querySelector("button");
  submit.disabled = true;
  msg.textContent = "Creating user…";
  const email = $("email").value.trim().toLowerCase();
  let created = null;
  let saved = false;
  try {
    await setPersistence(creator, inMemoryPersistence);
    created = (await createUserWithEmailAndPassword(creator, email, $("password").value)).user;
    const batch = writeBatch(db);
    batch.set(doc(db, "users", created.uid), {
      email: email, name: $("name").value.trim(), photoURL: "", organisationName: "",
      role: $("role").value, status: "active", createdAt: serverTimestamp(), createdBy: auth.currentUser.uid
    });
    addAudit(batch, "CREATE_USER", created.uid);
    await batch.commit();
    saved = true;
    event.target.reset();
    await sendPasswordResetEmail(auth, email);
    msg.textContent = "User created. A password reset email was sent to " + email + ".";
    await loadUsers();
  } catch (error) {
    if (created && !saved) await deleteUser(created).catch(function () {});
    if (error.code === "auth/email-already-in-use") msg.textContent = "This email already has an account. Change its role in the list.";
    else if (saved) msg.textContent = "User created, but a later step failed. Refresh the page.";
    else msg.textContent = "User was not created (" + error.code + ").";
  }
  await signOut(creator).catch(function () {});
  submit.disabled = false;
};

$("search").oninput = draw;
$("filter").onchange = draw;

await auth.authStateReady();
const me = auth.currentUser;
const token = me ? await me.getIdTokenResult(true) : null;
if (!token || token.claims.role !== "superadmin") {
  location.replace("/dashboard.html");
} else {
  try {
    await loadUsers();
    $("panel").hidden = false;
    msg.textContent = "";
  } catch (error) {
    msg.textContent = "Could not load users. Check the Firestore rules.";
  }
}
