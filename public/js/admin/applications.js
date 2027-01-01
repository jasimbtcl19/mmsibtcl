// Staff review. Firestore rules enforce who may do each step.
import { auth, db, getProfile } from "../firebase/app.js";
import { $, button, showDocuments, SERVICES, FEES, vatOf, totalOf } from "../applicant/common.js";
import { notify } from "../shared/notify.js";
import { collection, doc, getDoc, addDoc, getDocs, query, where, writeBatch, serverTimestamp } from "../vendor/firebase.js?v=3";

const STATUSES = ["Submitted", "Under Review", "Information Required", "Resubmitted", "Approved", "Rejected", "Completed"];
let items = [];
let user = null;
let isAdmin = false;

function allocationForm(a) {
  const input = document.createElement("input");
  input.placeholder = "405XXXXXX";
  input.maxLength = 9;
  input.setAttribute("aria-label", "MMSI number");
  $("actions").appendChild(input);
  button($("actions"), "Allocate MMSI", async function () {
    const number = input.value.trim();
    if (!/^405[0-9]{6}$/.test(number)) { $("msg").textContent = "Enter 9 digits starting with 405."; return; }
    if (!confirm("Allocate " + number + " to " + a.vesselName + "? This cannot be undone here.")) return;
    try {
      const ref = doc(db, "applications", a.id);
      const batch = writeBatch(db);
      batch.set(doc(db, "mmsiAllocations", number), { ownerUid: a.ownerUid, applicationId: a.id, vesselId: a.vesselId, vesselName: a.vesselName, allocatedBy: user.uid, allocatedAt: serverTimestamp() });
      batch.update(ref, { status: "Completed", mmsiNumber: number, updatedAt: serverTimestamp() });
      batch.set(doc(collection(ref, "history")), { status: "Completed", actorUid: user.uid, actorName: user.displayName || user.email || "", at: serverTimestamp() });
      batch.set(doc(collection(db, "auditLogs")), { actorUid: user.uid, action: "APPLICATION_MMSI_ALLOCATED", targetId: a.id, at: serverTimestamp() });
      await batch.commit();
      await notify(db, a.ownerUid, "MMSI allocated", "MMSI " + number + " has been allocated to " + (a.vesselName || "your vessel") + ".", "/application.html?id=" + a.id, a.id);
      $("msg").textContent = "MMSI " + number + " allocated.";
      await load();
      await open(items.find(function (x) { return x.id === a.id; }));
    } catch (error) {
      $("msg").textContent = "Not allocated. The number may already be used (" + error.code + ").";
    }
  });
}

async function demandNoteAction(a) {
  const ref = doc(db, "demandNotes", a.id);
  const snap = await getDoc(ref);
  if (snap.exists()) {
    line($("actions"), "p", "Demand Note " + snap.data().dnNo + ": " + snap.data().status);
    if (snap.data().status === "Paid" && isAdmin && a.serviceType !== "inmarsat") allocationForm(a);
    return;
  }
  const f = FEES[a.serviceType];
  if (!f) { line($("actions"), "p", "No fee is defined for this service yet."); return; }
  if (!isAdmin) { line($("actions"), "p", "An Admin can now issue the Demand Note."); return; }
  if (totalOf(f) === 0) {
    line($("actions"), "p", "This service is FREE — no Demand Note is needed.");
    button($("actions"), "Mark Completed (FREE)", async function () {
      if (!confirm("Mark " + a.referenceNo + " as Completed?")) return;
      try {
        const batch = writeBatch(db);
        batch.update(doc(db, "applications", a.id), { status: "Completed", updatedAt: serverTimestamp() });
        batch.set(doc(collection(doc(db, "applications", a.id), "history")), { status: "Completed", actorUid: user.uid, actorName: user.displayName || user.email || "", at: serverTimestamp() });
        batch.set(doc(collection(db, "auditLogs")), { actorUid: user.uid, action: "APPLICATION_Completed", targetId: a.id, at: serverTimestamp() });
        await batch.commit();
        await notify(db, a.ownerUid, "Application completed", "Your application " + a.referenceNo + " has been completed.", "/application.html?id=" + a.id, a.id);
        await load();
        await open(items.find(function (x) { return x.id === a.id; }));
      } catch (error) { $("msg").textContent = "Not completed (" + error.code + ")."; }
    });
    return;
  }
  const money = function (n) { return n.toLocaleString("en-US"); };
  line($("actions"), "p", "Application fee " + money(f.application) + " + Allocation fee " + money(f.allocation) + " + VAT 15% " + money(vatOf(f)) + " + Security deposit " + money(f.deposit) + " (no VAT) = " + money(totalOf(f)) + " Taka");
  button($("actions"), "Issue Demand Note (" + money(totalOf(f)) + " Taka)", async function () {
    if (!confirm("Issue the Demand Note? Payment is due in 30 days (sample rule).")) return;
    try {
      const batch = writeBatch(db);
      batch.set(ref, {
        ownerUid: a.ownerUid, applicationId: a.id, dnNo: "DN-" + a.referenceNo.slice(4), serviceType: a.serviceType,
        orgName: a.orgName, vesselName: a.vesselName, amount: totalOf(f), status: "Awaiting Payment",
        issuedAt: serverTimestamp(), dueAt: new Date(Date.now() + 30 * 86400000)
      });
      batch.set(doc(collection(db, "auditLogs")), { actorUid: user.uid, action: "APPLICATION_DN_ISSUED", targetId: a.id, at: serverTimestamp() });
      await batch.commit();
      await notify(db, a.ownerUid, "Demand Note issued", "Demand Note DN-" + String(a.referenceNo || "").slice(4) + " was issued for " + totalOf(f) + " BDT. Please pay it before the due date.", "/applicant/demand-notes.html", a.id);
      await open(a);
    } catch (error) {
      $("msg").textContent = "Could not issue (" + error.code + ").";
    }
  });
}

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
    batch.set(doc(collection(ref, "history")), { status: status, actorUid: user.uid, actorName: user.displayName || user.email || "", at: serverTimestamp() });
    batch.set(doc(collection(db, "auditLogs")), { actorUid: user.uid, action: "APPLICATION_" + status, targetId: a.id, at: serverTimestamp() });
    await batch.commit();
    await notify(db, a.ownerUid, "Application status", "Your application " + a.referenceNo + " is now " + status + (msg ? ": " + msg : "."), "/application.html?id=" + a.id, a.id);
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
  [["Service", SERVICES[a.serviceType]], ["Organisation", a.orgName + " (" + a.orgType + ")"],
   ["Organization address", a.addr || "-"], ["Contact person", (a.contactName || "-") + (a.designation ? " (" + a.designation + ")" : "")],
   ["Phone / Mobile", (a.phone || "-") + " / " + (a.mobile || "-")], ["E-mail", a.email || "-"],
   ["Vessel", a.vesselName], ["Station type", a.stationType || "-"], ["Sub-class / GRT", (a.subclass || "-") + " / " + (a.grt || "-")],
   ["Call sign / IMO", (a.callSign || "-") + " / " + (a.imo || "-")], ["PSA activation", a.psa || "-"], ["IMN count", a.imnCount || "-"],
   ["Purpose of use", (a.purpose || []).join(", ") || "-"], ["Terminal / MES serial", a.terminalInfo || "-"],
   ["Declaration", a.decl ? "Accepted by " + (a.declName || "-") + " (" + (a.declDesig || "-") + ") on " + (a.declDate || "-") : "Not accepted"],
   ["Remarks", a.notes || "-"], ["Last message", a.reviewNote || "-"], ["MMSI", a.mmsiNumber || "-"]]
    .forEach(function (f) { line($("info"), "p", f[0] + ": " + f[1]); });
  // Applicant's remarks on documents (e.g. "Not applicable")
  Object.keys(a.docRemarks || {}).forEach(function (sl) {
    if (a.docRemarks[sl]) line($("info"), "p", "Document SL " + sl + " remark: " + a.docRemarks[sl]);
  });
  $("actions").textContent = "";
  const next = a.status === "Submitted" || a.status === "Resubmitted" ? ["Under Review"]
    : a.status === "Under Review" ? ["Information Required", "Approved", "Rejected"] : [];
  if (a.ownerUid === user.uid) line($("actions"), "p", "You cannot review your own application.");
  else next.forEach(function (s) { button($("actions"), s === "Under Review" ? "Start review" : s, function () { move(a, s); }); });
  if (a.status === "Approved") await demandNoteAction(a);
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
  isAdmin = token.claims.role === "superadmin" || profile.role === "admin";
  $("filter").onchange = $("search").oninput = draw;
  try {
    await load();
    $("panel").hidden = false;
    $("msg").textContent = "";
  } catch (error) {
    $("msg").textContent = "Could not load. Check the Firestore rules.";
  }
}
