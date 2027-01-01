// Officer dashboard: queues, assignment, workload, internal remarks, progress timeline
import { auth, db, getProfile } from "../firebase/app.js";
import { $, button, showDocuments, SERVICES } from "../applicant/common.js";
import { collection, doc, getDocs, getDoc, addDoc, query, where, writeBatch, serverTimestamp } from "../vendor/firebase.js?v=3";
import { buildTimeline, renderTimeline, statusLabel } from "../shared/timeline.js";
import { notify } from "../shared/notify.js";

const STATUSES = ["Submitted", "Under Review", "Information Required", "Resubmitted", "Approved", "Rejected", "Completed"];
const QUEUES = [["verify", "Awaiting Verification"], ["review", "Under Review"], ["returned", "Returned for Correction"],
  ["dnpending", "Demand Note Pending"], ["awaitingpay", "Payment Pending"], ["verifypay", "Payment Verification"],
  ["completed", "Completed"], ["rejected", "Rejected"]];
let items = [], dns = {}, officers = [], user = null, role = "", note = "";

await auth.authStateReady();
user = auth.currentUser;
if (!user) location.replace("/login.html");
const token = user ? await user.getIdTokenResult(true) : null;
const profile = user ? await getProfile(user.uid) : null;
role = (token && token.claims.role) || (profile && profile.role) || "";
if (!user || !["officer", "admin", "superadmin"].includes(role) || (profile && profile.status !== "active" && role !== "superadmin")) {
  location.replace("/dashboard.html");
}

function queueOf(a) {
  const dn = dns[a.id];
  if (a.status === "Submitted" || a.status === "Resubmitted") return "verify";
  if (a.status === "Under Review") return "review";
  if (a.status === "Information Required") return "returned";
  if (a.status === "Approved") return !dn ? "dnpending" : (dn.status === "Paid" ? "verifypay" : "awaitingpay");
  if (a.status === "Completed") return "completed";
  if (a.status === "Rejected") return "rejected";
  return "other";
}
function date(ts) { return ts && ts.toDate ? ts.toDate().toLocaleDateString("en-GB") : "-"; }
function add(parent, tag, text) { const n = document.createElement(tag); n.textContent = text; parent.appendChild(n); return n; }

async function load() {
  const snap = await getDocs(query(collection(db, "applications"), where("status", "in", STATUSES)));
  items = snap.docs.map(function (d) { return Object.assign({ id: d.id }, d.data()); })
    .sort(function (a, b) { return ((b.updatedAt && b.updatedAt.seconds) || 0) - ((a.updatedAt && a.updatedAt.seconds) || 0); });
  const dnSnap = await getDocs(collection(db, "demandNotes"));
  dns = {};
  dnSnap.forEach(function (d) { dns[d.id] = d.data(); });
  try {
    const off = await getDocs(query(collection(db, "users"), where("role", "in", ["officer", "admin"])));
    officers = off.docs.map(function (d) { return Object.assign({ uid: d.id }, d.data()); });
  } catch (error) { officers = []; }
  $("panel").hidden = false;
  $("msg").textContent = "";
  drawTiles();
  draw();
  drawWorkload();
}

function drawTiles() {
  const tiles = $("tiles");
  tiles.textContent = "";
  QUEUES.forEach(function (q) {
    const count = items.filter(function (a) { return queueOf(a) === q[0]; }).length;
    const b = document.createElement("button");
    b.type = "button";
    b.className = "svc tile";
    b.appendChild(Object.assign(document.createElement("b"), { textContent: q[1] }));
    b.appendChild(Object.assign(document.createElement("span"), { textContent: String(count), className: "total" }));
    b.onclick = function () { $("filter").value = q[0]; draw(); };
    tiles.appendChild(b);
  });
}

function draw() {
  const word = $("search").value.trim().toLowerCase();
  const fq = $("filter").value;
  const mine = $("mine").checked;
  $("rows").textContent = "";
  items.filter(function (a) {
    const text = [a.referenceNo, a.orgName, a.vesselName].join(" ").toLowerCase();
    return (!word || text.includes(word)) && (!fq || queueOf(a) === fq) && (!mine || a.assignedTo === user.uid);
  }).forEach(function (a) {
    const row = $("rows").insertRow();
    [a.referenceNo || "-", a.orgName || "-", a.vesselName || "-", SERVICES[a.serviceType] || a.serviceType || "-",
     statusLabel(a.status), a.assignedToName || "Unassigned", date(a.updatedAt)]
      .forEach(function (t) { row.insertCell().textContent = t; });
    const oc = row.insertCell();
    button(oc, "Open", function () { open(a); });
    const rv = document.createElement("button"); rv.type = "button"; rv.textContent = "Review \u2197"; rv.title = "Open in a new tab"; rv.style.marginLeft = "6px";
    rv.onclick = function () { window.open("/admin/applications.html?open=" + encodeURIComponent(a.id), "_blank", "noopener"); };
    oc.appendChild(rv);
  });
}

function drawWorkload() {
  const box = $("workload-rows");
  box.textContent = "";
  const counts = {};
  items.forEach(function (a) {
    if (!a.assignedTo) return;
    const name = a.assignedToName || a.assignedTo;
    counts[name] = (counts[name] || 0) + 1;
  });
  const names = Object.keys(counts).sort(function (x, y) { return counts[y] - counts[x]; });
  if (!names.length) { add(box, "p", "No application is assigned yet."); return; }
  const t = document.createElement("table");
  t.className = "tariff";
  const hr = t.insertRow();
  ["Officer", "Assigned applications"].forEach(function (h) { const th = document.createElement("th"); th.textContent = h; hr.appendChild(th); });
  names.forEach(function (n) { const r = t.insertRow(); r.insertCell().textContent = n; r.insertCell().textContent = String(counts[n]); });
  box.appendChild(t);
}

async function open(a) {
  $("detail").hidden = false;
  $("title").textContent = a.referenceNo + " - " + statusLabel(a.status);
  $("note").value = "";
  const info = $("info");
  info.textContent = "";
  [["Service", SERVICES[a.serviceType] || a.serviceType], ["Organisation", (a.orgName || "-") + " (" + (a.orgType || "-") + ")"],
   ["Vessel", a.vesselName || "-"], ["Terminal / IMN", a.terminalInfo || "-"], ["Applicant remarks", a.notes || "-"],
   ["Last message", a.reviewNote || "-"], ["MMSI", a.mmsiNumber || "-"], ["Assigned to", a.assignedToName || "Unassigned"]]
    .forEach(function (f) { add(info, "p", f[0] + ": " + f[1]); });
  Object.keys(a.docRemarks || {}).forEach(function (sl) {
    if (a.docRemarks[sl]) add(info, "p", "Document SL " + sl + " remark: " + a.docRemarks[sl]);
  });

  const next = a.status === "Submitted" || a.status === "Resubmitted" ? ["Under Review"]
    : a.status === "Under Review" ? ["Information Required", "Approved", "Rejected"] : [];
  $("actions").textContent = "";
  if (a.ownerUid === user.uid) add($("actions"), "p", "You cannot review your own application.");
  else next.forEach(function (s) {
    button($("actions"), s === "Under Review" ? "Start review" : (s === "Information Required" ? "Return for correction" : s), function () { move(a, s); });
  });

  // Assignment controls
  $("assign-now").textContent = a.assignedTo ? "Currently assigned to: " + (a.assignedToName || a.assignedTo) : "Not assigned.";
  const sel = $("assign-select");
  sel.textContent = "";
  sel.add(new Option("— Unassigned —", ""));
  officers.forEach(function (o) { sel.add(new Option(o.name || o.email || o.uid, o.uid, false, o.uid === a.assignedTo)); });
  $("assign-btn").onclick = async function () {
    const uid = sel.value;
    const off = officers.find(function (o) { return o.uid === uid; }) || null;
    await assign(a, off);
  };
  $("release-btn").onclick = function () { assign(a, null); };

  await showDocuments(a.ownerUid, a.id, true);
  await showRemarks(a.id);
  const hist = await getDocs(collection(doc(db, "applications", a.id), "history"));
  const history = hist.docs.map(function (d) { return d.data(); });
  const dnSnap = await getDoc(doc(db, "demandNotes", a.id)).catch(function () { return null; });
  const dn = dnSnap && dnSnap.exists() ? dnSnap.data() : null;
  let alloc = null;
  if (a.mmsiNumber) {
    const al = await getDoc(doc(db, "mmsiAllocations", a.mmsiNumber)).catch(function () { return null; });
    if (al && al.exists()) alloc = al.data();
  }
  renderTimeline($("history"), buildTimeline(a, dn, alloc, history));
}

async function assign(a, off) {
  $("msg").textContent = off ? "Assigning to " + (off.name || off.email) + "…" : "Releasing assignment…";
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, "applications", a.id), {
      assignedTo: off ? off.uid : "", assignedToName: off ? (off.name || off.email || off.uid) : "",
      assignedAt: serverTimestamp(), assignedBy: user.uid, updatedAt: serverTimestamp()
    });
    batch.set(doc(collection(db, "auditLogs")), { actorUid: user.uid, action: off ? "APPLICATION_ASSIGNED" : "APPLICATION_RELEASED", targetId: a.id, at: serverTimestamp() });
    await batch.commit();
    $("msg").textContent = off ? "Assigned to " + (off.name || off.email) + "." : "Assignment released.";
    await load();
    await open(items.find(function (x) { return x.id === a.id; }));
  } catch (error) {
    $("msg").textContent = "Could not assign (" + error.code + ").";
  }
}

async function move(a, status) {
  const msg = $("note").value.trim();
  if ((status === "Information Required" || status === "Rejected") && !msg) { $("msg").textContent = "Write a message to the applicant first."; return; }
  if (!confirm("Change " + a.referenceNo + " to " + status + "?")) return;
  try {
    const ref = doc(db, "applications", a.id);
    const batch = writeBatch(db);
    batch.update(ref, { status: status, reviewNote: msg, updatedAt: serverTimestamp() });
    batch.set(doc(collection(ref, "history")), { status: status, actorUid: user.uid, actorName: user.displayName || user.email || "", at: serverTimestamp() });
    batch.set(doc(collection(db, "auditLogs")), { actorUid: user.uid, action: "APPLICATION_" + status, targetId: a.id, at: serverTimestamp() });
    await batch.commit();
    await notify(db, a.ownerUid, "Application status", "Your application " + a.referenceNo + " is now " + statusLabel(status) + (msg ? ": " + msg : "."), "/application.html?id=" + a.id, a.id);
    $("msg").textContent = a.referenceNo + " is now " + statusLabel(status) + ".";
    await load();
    await open(items.find(function (x) { return x.id === a.id; }));
  } catch (error) {
    $("msg").textContent = "Not allowed or failed (" + error.code + ").";
  }
}

async function showRemarks(id) {
  const box = $("remarks");
  box.textContent = "";
  const snap = await getDocs(query(collection(db, "internalRemarks"), where("applicationId", "==", id)));
  snap.forEach(function (d) { const li = document.createElement("li"); li.textContent = (d.data().authorEmail || "") + ": " + (d.data().text || ""); box.appendChild(li); });
}

$("add-remark").onclick = async function () {
  const t = $("remark").value.trim();
  if (!t) return;
  const id = $("title").textContent;
  const app = items.find(function (x) { return x.referenceNo && id.startsWith(x.referenceNo); });
  if (!app) { $("msg").textContent = "Open an application first."; return; }
  await addDoc(collection(db, "internalRemarks"), { applicationId: app.id, authorUid: user.uid, authorEmail: user.email, text: t, createdAt: serverTimestamp() });
  $("remark").value = "";
  await showRemarks(app.id);
};
$("filter").innerHTML = '<option value="">All queues</option>' + QUEUES.map(function (q) { return '<option value="' + q[0] + '">' + q[1] + "</option>"; }).join("");
$("filter").onchange = draw;
$("search").oninput = draw;
$("mine").onchange = draw;

try { await load(); } catch (error) { $("msg").textContent = "Could not load (" + (error.code || error.message) + ")."; }
