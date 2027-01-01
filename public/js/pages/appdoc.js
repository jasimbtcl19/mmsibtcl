// Printable application PDF — same page/layout for the applicant and for BTCL staff
import { auth, db } from "../firebase/app.js";
import { $, SERVICES } from "../applicant/common.js";
import { doc, getDoc, getDocs, collection, query, where } from "../vendor/firebase.js?v=3";
import { qrBox, trackUrl } from "../shared/qr.js";

const params = new URLSearchParams(location.search);
const id = params.get("id");
await auth.authStateReady();
const user = auth.currentUser;
if (!user) { location.replace("/login.html"); }
let app = null;

function msg(t) { $("msg").textContent = t || ""; }
function set(idEl, v) { const n = $(idEl); if (n && v != null && String(v).trim() !== "") n.value = String(v).trim(); }
function mark(g, v) { document.querySelectorAll('.chk[data-g="' + g + '"]').forEach(function (el) { if (el.dataset.v === v) el.textContent = el.textContent.replace("☐", "☑"); }); }
function dstr(ts) { return ts && ts.toDate ? ts.toDate().toLocaleDateString("en-GB") : ""; }
function today() { const d = new Date(); const p = function (n) { return String(n).padStart(2, "0"); }; return p(d.getDate()) + "/" + p(d.getMonth() + 1) + "/" + d.getFullYear(); }

const SIZE = { A4: ["A4 portrait", "210mm"], Letter: ["letter portrait", "216mm"], Legal: ["legal portrait", "216mm"], A5: ["A5 portrait", "148mm"], A3: ["A3 portrait", "297mm"] };
function applyPaper(k) { const s = SIZE[k] || SIZE.A4; $("pageStyle").textContent = "@page { size: " + s[0] + "; margin: 8mm; }"; $("paperSheet").style.setProperty("--pw", s[1]); }
$("paper").value = (function () { try { return localStorage.getItem("appform_paper") || "A4"; } catch (e) { return "A4"; } })();
applyPaper($("paper").value);
$("paper").onchange = function () { applyPaper($("paper").value); try { localStorage.setItem("appform_paper", $("paper").value); } catch (e) {} };
$("print").onclick = function () { window.print(); };
if (window.opener) { $("backbtn").hidden = false; $("backbtn").onclick = function () { window.close(); }; }

const ORG = { government: "gov", "semi-government / autonomous": "semi", semigovernment: "semi", "semi": "semi", military: "mil", private: "pri", others: "oth" };
const STATION = { "ship station": "ship", "coast station": "coast", "maritime aircraft": "air", "aton": "aton", "associated craft": "craft", "handheld vhf": "vhf", "mob": "mob", "epirb-ais": "epirb", "ais-sart": "sart" };
const PURPOSE = { commercial: "com", government: "gov", "safety / rescue": "sar", fishing: "fish", other: "oth" };
const CONTACT = { intl: "intl", local1: "local1", local2: "local2" };

async function boot() {
  if (!id) { msg("No application ID given. Open this page from an application (…/appdoc.html?id=APP-ID)."); return; }
  let snap;
  try { snap = await getDoc(doc(db, "applications", id)); }
  catch (e) { msg("Not allowed to read this application (" + (e.code || e.message) + ")."); return; }
  if (!snap.exists()) { msg("Application " + id + " was not found."); return; }
  app = Object.assign({ id: snap.id }, snap.data());
  document.title = "MMSI_Application_" + (app.referenceNo || app.id);
  $("meta").textContent = "Application ID: " + (app.referenceNo || app.id) + "   ·   Service: " + (SERVICES[app.serviceType] || app.serviceType || "-") +
    "   ·   Status: " + (app.status || "-") + (app.submittedAt ? "   ·   Submitted: " + dstr(app.submittedAt) : "") + (app.mmsiNumber ? "   ·   MMSI: " + app.mmsiNumber : "");

  await qrBox($("qr-slot"), trackUrl(app.referenceNo || app.id), "Scan to track application " + (app.referenceNo || ""), 82);
  // Part A — organisation
  set("a1", app.orgName); set("a3", app.addr); set("a4", app.contactName); set("a5", app.designation);
  set("a6", app.phone); set("a7", app.mobile || app.phone); set("a8", app.email);
  mark("orgtype", ORG[String(app.orgType || "").toLowerCase()] || "");
  // Part B — vessel / station
  set("b1", app.vesselName); mark("station", STATION[String(app.stationType || "").toLowerCase()] || "");
  set("b3", app.subclass); set("b4", app.callSign); set("b5", app.imo); set("b6", app.grt);
  mark("contact", CONTACT[app.serviceType] || ""); set("contactType", app.serviceType === "intl" ? "International" : app.serviceType === "local1" ? "Domestic-1" : app.serviceType === "local2" ? "Domestic-2" : "");
  mark("psa", String(app.psa || "").toLowerCase().indexOf("yes") === 0 || String(app.psa || "").toLowerCase() === "হ্যাঁ" ? "yes" : (app.psa ? "no" : ""));
  set("b9", app.terminalInfo);
  const ic = String(app.imnCount || "");
  if (["0", "1", "2", "3", "4"].includes(ic)) mark("imn", ic); else if (ic === "other") { mark("imn", "x"); set("b10", "অন্যান্য"); }
  (app.purpose || []).forEach(function (p) { mark("purpose", PURPOSE[String(p).toLowerCase()] || ""); });
  // Part C — office use
  set("c1", app.mmsiNumber);
  if (app.mmsiNumber) {
    const al = await getDoc(doc(db, "mmsiAllocations", app.mmsiNumber)).catch(function () { return null; });
    if (al && al.exists()) set("c2", dstr(al.data().allocatedAt));
  }
  // Part D — attached documents (tick the slots the applicant uploaded)
  try {
    const snapDocs = await getDocs(query(collection(db, "documents"), where("refId", "==", app.id)));
    snapDocs.forEach(function (d) {
      const slot = String(d.data().slot || "");
      const inp = document.querySelector('input.att[data-n="' + slot + '"]');
      if (inp) inp.value = "✓ " + (d.data().name || "Submitted").slice(0, 40);
    });
    Object.keys(app.docRemarks || {}).forEach(function (sl) {
      if (!app.docRemarks[sl]) return;
      const inputs = document.querySelectorAll('input.att[data-n="' + sl + '"]');
      if (inputs[1]) inputs[1].value = app.docRemarks[sl];
    });
  } catch (e) { /* documents not readable — leave blank for manual tick */ }
  // Part E — declaration + applicant
  set("d1", app.declName || app.contactName); $("d2").textContent = app.orgName || "";
  set("d3", app.declName || app.contactName); set("d4", app.declDesig || app.designation); set("d5", app.declDate || today());
  // Signature (only the owner may read their saved signature; staff PDF keeps the blank signature box for manual signing)
  if (user.uid === app.ownerUid) {
    try {
      const sig = await getDoc(doc(db, "signatures", user.uid));
      if (sig.exists() && sig.data().data) { const img = $("sigimg"); img.src = sig.data().data; img.hidden = false; $("sigempty").hidden = true; }
    } catch (e) {}
  }
  // Everything is read-only on the PDF page
  document.querySelectorAll(".paper input").forEach(function (n) { n.readOnly = true; n.tabIndex = -1; });
  document.querySelectorAll(".paper .chk").forEach(function (n) { n.style.pointerEvents = "none"; n.style.cursor = "default"; });
  msg("");
}

boot().catch(function (e) { msg("Could not load (" + (e.code || e.message) + ")."); });
