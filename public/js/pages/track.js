// Track Application: search the signed-in user's own applications by reference number
import { auth, db } from "../firebase/app.js";
import { collection, getDocs, query, where, doc, getDoc } from "../vendor/firebase.js?v=3";
import { buildTimeline, renderTimeline } from "../shared/timeline.js";

const $ = function (id) { return document.getElementById(id); };
const LABELS = {
  intl: "International Communication (MMSI & AA)", local1: "Local Communication-1 (MMSI)", local2: "Local Communication-2 (MMSI)",
  inmarsat: "Inmarsat Number Allocation", ownership: "Vessel Ownership Change", namechange: "Vessel Name Change",
  imn: "Additional IMN Allotment", otherinfo: "Other Relevant Information Change",
  mmsideact: "MMSI Deactivation", termdeact: "Terminal/IMN Deactivation"
};
function when(ts) { return ts && ts.toDate ? ts.toDate().toLocaleString("en-GB") : "-"; }

await auth.authStateReady();

$("track-form").onsubmit = async function (event) {
  event.preventDefault();
  const msg = $("msg");
  const box = $("result");
  box.hidden = true;
  box.textContent = "";
  if (!auth.currentUser) {
    msg.textContent = "Please log in first to track your application. ";
    const link = document.createElement("a");
    link.href = "login.html";
    link.textContent = "Go to Login";
    msg.appendChild(link);
    return;
  }
  const code = $("ref").value.trim().toUpperCase();
  msg.textContent = "Searching…";
  try {
    // Only the user's own applications are readable (enforced by Firestore rules)
    const snap = await getDocs(query(collection(db, "applications"), where("ownerUid", "==", auth.currentUser.uid)));
    const app = snap.docs.map(function (d) { return Object.assign({ id: d.id }, d.data()); })
      .find(function (a) { return (a.referenceNo || "").toUpperCase() === code; });
    if (!app) { msg.textContent = "No application with this reference number was found in your account."; return; }
    msg.textContent = "";
    box.hidden = false;
    const add = function (tag, text) { const n = document.createElement(tag); n.textContent = text; box.appendChild(n); return n; };
    add("h2", "Application " + app.referenceNo);
    [["Service", LABELS[app.serviceType] || app.serviceType], ["Vessel", app.vesselName || "-"],
     ["Organisation", app.orgName || "-"], ["Current status", app.status],
     ["Submitted", when(app.submittedAt)], ["Last update", when(app.updatedAt)],
     ["MMSI number", app.mmsiNumber || "Not allocated yet"]]
      .forEach(function (r) { add("p", r[0] + ": " + r[1]); });
    if (app.reviewNote) add("p", "Message from BTCL: " + app.reviewNote);
    const hist = await getDocs(collection(doc(db, "applications", app.id), "history"));
    const history = hist.docs.map(function (d) { return d.data(); });
    const dnSnap = await getDoc(doc(db, "demandNotes", app.id)).catch(function () { return null; });
    const dn = dnSnap && dnSnap.exists() ? dnSnap.data() : null;
    let alloc = null;
    if (app.mmsiNumber) {
      const al = await getDoc(doc(db, "mmsiAllocations", app.mmsiNumber)).catch(function () { return null; });
      if (al && al.exists()) alloc = al.data();
    }
    add("h3", "Application progress");
    const tl = document.createElement("div");
    box.appendChild(tl);
    renderTimeline(tl, buildTimeline(app, dn, alloc, history));
    const open = add("a", "Open application");
    open.href = "application.html?id=" + app.id;
    open.className = "apply";
  } catch (error) {
    msg.textContent = "Could not search (" + (error.code || error.message) + ").";
  }
};

// Prefill and auto-search when the page is opened from a QR code (?ref=APP-2027-XXXX)
const qref = new URLSearchParams(location.search).get("ref");
if (qref) {
  const input = $("ref");
  if (input) {
    input.value = qref;
    if (auth.currentUser && $("track-form")) $("track-form").dispatchEvent(new Event("submit", { cancelable: true, bubbles: true }));
  }
}
