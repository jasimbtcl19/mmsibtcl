// Super Admin user management (free plan version). Firestore rules enforce permission.
import { auth, db, firebaseConfig } from "../firebase/app.js";
import { initializeApp } from "../vendor/firebase.js?v=3";
import { initializeAppCheck, ReCaptchaV3Provider } from "../vendor/firebase.js?v=3";
import { getAuth, setPersistence, inMemoryPersistence, createUserWithEmailAndPassword, deleteUser, signOut, sendPasswordResetEmail } from "../vendor/firebase.js?v=3";
import { collection, doc, getDocs, writeBatch, serverTimestamp } from "../vendor/firebase.js?v=3";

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

function cell(row, text, label) {
  const td = document.createElement("td");
  td.textContent = text;
  if (label) td.dataset.label = label;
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

let page = 0;
const PER = 20;
const T = function (s) { return (window.mmsiLang && window.mmsiLang.T) ? window.mmsiLang.T(s) : s; };

function draw() {
  const word = $("search").value.trim().toLowerCase();
  const role = $("filter").value;
  $("rows").textContent = "";
  const list = users.filter(function (u) {
    return (!role || u.role === role) && ((u.name || "") + " " + u.email).toLowerCase().includes(word);
  });
  const pages = Math.max(1, Math.ceil(list.length / PER));
  if (page >= pages) page = pages - 1;
  const slice = list.slice(page * PER, page * PER + PER);
  if (!slice.length) {
    const row = document.createElement("tr");
    const td = cell(row, "No users found.");
    td.colSpan = 8; $("rows").appendChild(row);
  }
  slice.forEach(function (u) {
    const row = document.createElement("tr");
    const idCell = cell(row, String(u.id).slice(0, 10) + "\u2026", "User ID"); idCell.title = u.id;
    cell(row, u.name || "-", "Name");
    cell(row, u.email, "Email");
    cell(row, u.role, "Role");
    cell(row, u.status, "Status");
    cell(row, dateText(u.createdAt), "Registered");
    cell(row, dateText(u.lastLoginAt), "Last login");
    const actions = cell(row, "", "Actions"); actions.className = "row-actions";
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
  renderPager(list.length, pages);
}
function renderPager(total, pages) {
  const box = $("pager"); if (!box) return;
  box.textContent = "";
  const info = document.createElement("span");
  info.textContent = T("Page") + " " + (page + 1) + " " + T("of") + " " + pages + " \u00B7 " + total + " " + T("user(s)");
  const prev = document.createElement("button"); prev.type = "button"; prev.textContent = "\u2190 " + T("Previous"); prev.disabled = page === 0;
  prev.onclick = function () { page--; draw(); };
  const next = document.createElement("button"); next.type = "button"; next.textContent = T("Next") + " \u2192"; next.disabled = page >= pages - 1;
  next.onclick = function () { page++; draw(); };
  box.appendChild(prev); box.appendChild(info); box.appendChild(next);
}
$("search").addEventListener("input", function () { page = 0; });
$("filter").addEventListener("change", function () { page = 0; });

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
