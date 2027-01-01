// Printable application PDF — same page/layout for the applicant and for BTCL staff
import { auth, db } from "../firebase/app.js";
import { $, SERVICES } from "../applicant/common.js";
import { doc, getDoc, getDocs, collection, query, where, setDoc, deleteDoc, serverTimestamp } from "../vendor/firebase.js?v=3";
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
function applyPaper(k) { const s = SIZE[k] || SIZE.A4; $("pageStyle").textContent = "@page { size: " + s[0] + "; margin: 5mm; }"; $("paperSheet").style.setProperty("--pw", s[1]); }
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

boot().then(function () {
  try { const saved = localStorage.getItem("appdoc_sig"); if (saved && $("sigimg").hidden) applySig(saved); } catch (e) {}
}).catch(function (e) { msg("Could not load (" + (e.code || e.message) + ")."); });

// ---------- Applicant signature input (draw or upload) ----------
function applySig(data) {
  const img = $("sigimg"), empty = $("sigempty");
  if (!img) return;
  if (data) { img.src = data; img.hidden = false; empty.hidden = true; }
  else { img.hidden = true; img.removeAttribute("src"); empty.hidden = false; }
}
async function saveSig(data) {
  applySig(data);
  try { localStorage.setItem("appdoc_sig", data); } catch (e) {}
  if (app && user && user.uid === app.ownerUid) {
    try {
      await setDoc(doc(db, "signatures", user.uid), { data: data, contentType: "image/png", updatedAt: serverTimestamp() });
      $("sigmsg").textContent = "\u09B8\u09CD\u09AC\u09BE\u0995\u09CD\u09B7\u09B0 \u09B8\u0982\u09B0\u0995\u09CD\u09B7\u09BF\u09A4 \u09B9\u09AF\u09BC\u09C7\u099B\u09C7 \u0993 \u09AB\u09B0\u09CD\u09AE\u09C7 \u09AC\u09B8\u09C7\u099B\u09C7\u0964";
    } catch (e) { $("sigmsg").textContent = "\u09AB\u09B0\u09CD\u09AE\u09C7 \u09AC\u09B8\u09C7\u099B\u09C7 (\u09B8\u0982\u09B0\u0995\u09CD\u09B7\u09A3 \u09B9\u09AF\u09BC\u09A8\u09BF: " + (e.code || e.message) + ")\u0964"; }
  } else {
    $("sigmsg").textContent = "\u09B8\u09CD\u09AC\u09BE\u0995\u09CD\u09B7\u09B0 \u09AB\u09B0\u09CD\u09AE\u09C7 \u09AC\u09B8\u09C7\u099B\u09C7\u0964";
  }
}
(function initSigPad() {
  const pad = $("sigpad"); if (!pad) return;
  const ctx = pad.getContext("2d");
  ctx.lineWidth = 2.6; ctx.lineCap = "round"; ctx.strokeStyle = "#111"; ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, pad.width, pad.height);
  let drawing = false, dirty = false;
  function pos(e) { const r = pad.getBoundingClientRect(); return { x: (e.clientX - r.left) * pad.width / r.width, y: (e.clientY - r.top) * pad.height / r.height }; }
  pad.addEventListener("pointerdown", function (e) { drawing = true; dirty = true; const p = pos(e); ctx.beginPath(); ctx.moveTo(p.x, p.y); pad.setPointerCapture(e.pointerId); });
  pad.addEventListener("pointermove", function (e) { if (!drawing) return; const p = pos(e); ctx.lineTo(p.x, p.y); ctx.stroke(); });
  pad.addEventListener("pointerup", function () { drawing = false; });
  $("sigclear").onclick = function () { ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, pad.width, pad.height); dirty = false; };
  $("siguse").onclick = function () {
    if (!dirty) { $("sigmsg").textContent = "\u09AC\u0995\u09CD\u09B8\u09C7 \u09B8\u0987 \u0995\u09B0\u09C1\u09A8 \u0986\u0997\u09C7\u0964"; return; }
    const out = document.createElement("canvas"); out.width = 320; out.height = Math.round(320 * pad.height / pad.width);
    const o = out.getContext("2d"); o.fillStyle = "#fff"; o.fillRect(0, 0, out.width, out.height); o.drawImage(pad, 0, 0, out.width, out.height);
    saveSig(out.toDataURL("image/png"));
  };
  $("sigfile").onchange = function () {
    const f = this.files[0]; if (!f) return;
    if (!["image/png", "image/jpeg"].includes(f.type)) { $("sigmsg").textContent = "PNG \u09AC\u09BE JPG \u099B\u09AC\u09BF \u09AC\u09CD\u09AF\u09AC\u09B9\u09BE\u09B0 \u0995\u09B0\u09C1\u09A8\u0964"; return; }
    if (f.size > 100 * 1024) { $("sigmsg").textContent = "\u099B\u09AC\u09BF \u0985\u09A8\u09C7\u0995 \u09AC\u09A1\u09BC (" + Math.round(f.size / 1024) + " KB)\u0964 \u09B8\u09B0\u09CD\u09AC\u09CB\u099A\u09CD\u099A 100 KB\u0964"; return; }
    const r = new FileReader(); r.onload = function () { saveSig(r.result); }; r.readAsDataURL(f);
  };
  $("sigremove").onclick = async function () {
    applySig(null);
    try { localStorage.removeItem("appdoc_sig"); } catch (e) {}
    if (app && user && user.uid === app.ownerUid) { try { await deleteDoc(doc(db, "signatures", user.uid)); $("sigmsg").textContent = "\u09B8\u0982\u09B0\u0995\u09CD\u09B7\u09BF\u09A4 \u09B8\u09CD\u09AC\u09BE\u0995\u09CD\u09B7\u09B0 \u09AE\u09C1\u099B\u09C7 \u09AB\u09C7\u09B2\u09BE \u09B9\u09AF\u09BC\u09C7\u099B\u09C7\u0964 Still in the print form until removed again."; } catch (e) {} }
  };
})();
