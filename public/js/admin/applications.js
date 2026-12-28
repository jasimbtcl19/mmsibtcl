// Staff review. Firestore rules enforce who may do each step.
import { auth, db, getProfile } from "../firebase/app.js";
import { $, button, showDocuments, SERVICES } from "../applicant/common.js";
import { collection, doc, addDoc, getDocs, query, where, writeBatch, serverTimestamp } from "https://www.gstatic.com/firebasejs/13.2.0/firebase-firestore.js";

const STATUSES = ["Submitted", "Under Review", "Information Required", "Resubmitted", "Approved", "Rejected"];
let items = [];
let user = null;

function line(parent, tag, text) {
  const el = document.createElement(tag);
  el.textContent = text;
  parent.appendChild(el);
}

async function showRemarks(id) {
  const snap = await getDocs(query(collection(db, "internalRemarks"), where("applicationId", "==", id)));
  $("remarks").textContent = "";
  snap.forEach(function (d) { line($("remarks"), "li", d.data().authorEmail + ": " + d.data().text); });
}

async function move(a, status) {
  const note = $("note").value.trim();
  if ((status === "Information Required" || status === "Rejected") && !note) { $("msg").textContent = "Write a message to the applicant first."; return; }
  if (!confirm("Change " + a.referenceNo + " to " + status + "?")) return;
  try {
    const ref = doc(db, "applications", a.id);
    const batch = writeBatch(db);
    batch.update(ref, { status: status, reviewNote: note, updatedAt: serverTimestamp() });
    batch.set(doc(collection(ref, "history")), { status: status, actorUid: user.uid, at: serverTimestamp() });
    batch.set(doc(collection(db, "auditLogs")), { actorUid: user.uid, action: "APPLICATION_" + status, targetId: a.id, at: serverTimestamp() });
    await batch.commit();
    $("msg").textContent = a.referenceNo + " is now " + status + ".";
    await load();
    await open(items.find(function (x) { return x.id === a.id; }));
  } catch (error) {
    $("msg").textContent = "Not allowed or failed (" + error.code + ").";
  }
}

async function open(a) {
  $("detail").hidden = false;
  $("title").textContent = a.referenceNo + " - " + a.status;
  $("note").value = "";
  $("info").textContent = "";
  [["Service", SERVICES[a.serviceType]], ["Organisation", a.orgName + " (" + a.orgType + ")"], ["Vessel", a.vesselName], ["Remarks", a.notes || "-"], ["Last message", a.reviewNote || "-"]]
    .forEach(function (f) { line($("info"), "p", f[0] + ": " + f[1]); });
  $("actions").textContent = "";
  const next = a.status === "Submitted" || a.status === "Resubmitted" ? ["Under Review"]
    : a.status === "Under Review" ? ["Information Required", "Approved", "Rejected"] : [];
  if (a.ownerUid === user.uid) line($("actions"), "p", "You cannot review your own application.");
  else next.forEach(function (s) { button($("actions"), s === "Under Review" ? "Start review" : s, function () { move(a, s); }); });
  $("add-remark").onclick = async function () {
    const text = $("remark").value.trim();
    if (!text) return;
    await addDoc(collection(db, "internalRemarks"), { applicationId: a.id, authorUid: user.uid, authorEmail: user.email, text: text, createdAt: serverTimestamp() });
    $("remark").value = "";
    await showRemarks(a.id);
  };
  await showDocuments(a.ownerUid, a.id, true);
  await showRemarks(a.id);
}

function draw() {
  const word = $("search").value.trim().toLowerCase();
  $("rows").textContent = "";
  items.filter(function (a) {
    return (!$("filter").value || a.status === $("filter").value) && (a.referenceNo + " " + a.orgName + " " + a.vesselName).toLowerCase().includes(word);
  }).forEach(function (a) {
    const row = $("rows").insertRow();
    [a.referenceNo, a.orgName, a.vesselName, a.status].forEach(function (t) { row.insertCell().textContent = t; });
    button(row.insertCell(), "Open", function () { open(a); });
  });
}

async function load() {
  const snap = await getDocs(query(collection(db, "applications"), where("status", "in", STATUSES)));
  items = snap.docs.map(function (d) { return Object.assign({ id: d.id }, d.data()); })
    .sort(function (a, b) { return b.updatedAt.seconds - a.updatedAt.seconds; });
  draw();
}

await auth.authStateReady();
user = auth.currentUser;
const token = user ? await user.getIdTokenResult(true) : null;
const profile = user ? await getProfile(user.uid) : null;
const staff = token && (token.claims.role === "superadmin" || (profile && profile.status === "active" && ["admin", "officer"].includes(profile.role)));
if (!staff) {
  location.replace("/dashboard.html");
} else {
  $("filter").onchange = $("search").oninput = draw;
  try {
    await load();
    $("panel").hidden = false;
    $("msg").textContent = "";
  } catch (error) {
    $("msg").textContent = "Could not load. Check the Firestore rules.";
  }
}
