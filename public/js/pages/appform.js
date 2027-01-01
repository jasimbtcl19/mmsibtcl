// Appendix-1 MMSI Application Form: prefill from profile/application, paper size, print-to-PDF, signature
import { auth, db, getProfile } from "../firebase/app.js";
import { $ } from "../applicant/common.js";
import { getMyOrg } from "../shared/org.js";
import { collection, doc, getDoc, getDocs, query, where, setDoc, deleteDoc, serverTimestamp } from "../vendor/firebase.js?v=3";

const params = new URLSearchParams(location.search);
await auth.authStateReady();
const user = auth.currentUser;
let org = null, profile = null, apps = [], curApp = null;

function setMsg(t) { $("msg").textContent = t || ""; }
function val(id, v) { if (v != null && String(v).trim() !== "") $(id).value = String(v).trim(); }
function today() { const d = new Date(); const p = function (n) { return String(n).padStart(2, "0"); }; return p(d.getDate()) + "/" + p(d.getMonth() + 1) + "/" + d.getFullYear(); }

// ---------- checkbox options (☐ / ☑) ----------
const state = {};
document.querySelectorAll(".chk").forEach(function (el) {
  el.addEventListener("click", function () {
    const g = el.dataset.g, v = el.dataset.v, multi = el.dataset.multi === "1";
    const list = state[g] = new Set(state[g] || []);
    if (list.has(v)) list.delete(v);
    else { if (!multi) list.clear(); list.add(v); }
    drawChks(g);
  });
});
function drawChks(g) {
  if (g) document.querySelectorAll('.chk[data-g="' + g + '"]').forEach(function (el) { el.textContent = (state[g] && state[g].has(el.dataset.v)) ? el.textContent.replace("☐", "☑") : el.textContent.replace("☑", "☐"); });
}
function setChk(g, v) { if (!v) return; state[g] = new Set([v]); drawChks(g); }

// ---------- paper size + print ----------
const SIZES = { A4: ["A4 portrait", "210mm"], Letter: ["letter portrait", "216mm"], Legal: ["legal portrait", "216mm"], A5: ["A5 portrait", "148mm"], A3: ["A3 portrait", "297mm"] };
function applyPaper(key) {
  const s = SIZES[key] || SIZES.A4;
  $("pageStyle").textContent = "@page { size: " + s[0] + "; margin: 5mm; }";
  $("paperSheet").style.setProperty("--pw", s[1]);
  try { localStorage.setItem("appform_paper", key); } catch (e) {}
}
$("paper").value = (function () { try { return localStorage.getItem("appform_paper") || "A4"; } catch (e) { return "A4"; } })();
applyPaper($("paper").value);
$("paper").onchange = function () { applyPaper($("paper").value); };
$("print").onclick = function () {
  const name = (curApp && (curApp.referenceNo || curApp.id)) || $("a1").value || "applicant";
  const old = document.title;
  document.title = "MMSI_Application_Form_" + String(name).replace(/[^\w\-]+/g, "_");
  window.print();
  setTimeout(function () { document.title = old; }, 800);
};

// ---------- fill from an application / profile ----------
function setIMN(mesIds) {
  const n = (mesIds || []).length;
  if (n >= 0 && n <= 4) setChk("imn", String(n));
  if (n > 4) { setChk("imn", "x"); val("b10", String(n)); }
}
function fillFrom(app) {
  curApp = app || null;
  const a = (app && app.auto) || {};
  if (app) {
    val("a1", app.orgName || a.orgName || (org && org.name));
    val("a3", a.address || (org && org.address));
    val("a4", a.contactName || (org && org.contactName) || (profile && profile.contactName));
    val("a5", a.contactDesignation || (org && org.contactDesignation));
    val("a6", a.phone || (org && org.phone) || (profile && profile.phone));
    val("a7", a.phone || (org && org.phone) || (profile && profile.phone));
    val("a8", a.contactEmail || a.email || (org && (org.contactEmail || org.email)) || (profile && profile.email));
    const t = String(app.orgType || (profile && profile.applicantType) || "").toLowerCase();
    if (t.includes("gov")) setChk("orgtype", "gov");
    else if (t.includes("semi") || t.includes("autonom")) setChk("orgtype", "semi");
    else if (t.includes("mil")) setChk("orgtype", "mil");
    else if (t.includes("priv")) setChk("orgtype", "pri");
    else if (t.includes("other")) setChk("orgtype", "oth");
    val("b1", app.vesselName || a.vesselName);
    val("b4", a.callSign);
    val("b5", a.imo);
    const mes = a.mesIds || [];
    if (mes.length) val("b9", mes.join(", ")); else val("b9", app.terminalInfo);
    if (app.serviceType === "intl") setChk("contact", "intl");
    else if (app.serviceType === "local1") setChk("contact", "local1");
    else if (app.serviceType === "local2") setChk("contact", "local2");
    if (mes.length) setIMN(mes);
  } else {
    // profile-only prefill
    if (org) {
      val("a1", org.name); val("a3", org.address); val("a4", org.contactName); val("a5", org.contactDesignation);
      val("a6", org.phone); val("a7", org.phone); val("a8", org.contactEmail || org.email);
    } else if (profile) { val("a1", profile.organisationName); val("a4", profile.contactName); val("a6", profile.phone); }
  }
  val("d1", $("a4").value); val("d3", $("a4").value); val("d4", $("a5").value);
  if (!$("d5").value) val("d5", today());
  $("d2").textContent = $("a1").value || "";
}
$("a1").addEventListener("input", function () { $("d2").textContent = $("a1").value; });
$("a4").addEventListener("input", function () { if (!$("d1").value || $("d1").value === $("d3").value) { val("d1", $("a4").value); val("d3", $("a4").value); } });

// ---------- signature (upload or draw), saved for logged-in users ----------
let sigData = null;
function showSig(data) {
  sigData = data || null;
  const img = $("sigimg"), prev = $("sigprev"), empty = $("sigempty");
  if (sigData) { img.src = sigData; img.hidden = false; prev.src = sigData; prev.hidden = false; empty.hidden = true; }
  else { img.hidden = true; img.removeAttribute("src"); prev.hidden = true; prev.removeAttribute("src"); empty.hidden = false; }
}
async function saveSig(data) {
  showSig(data);
  try { localStorage.setItem("appform_sig", data); } catch (e) {}
  if (user) {
    try {
      await setDoc(doc(db, "signatures", user.uid), { data: data, contentType: "image/png", updatedAt: serverTimestamp() });
      $("sigmsg").textContent = "স্বাক্ষর সংরক্ষিত হয়েছে।";
    } catch (e) { $("sigmsg").textContent = "Sign saved locally only (" + (e.code || e.message) + ")."; }
  }
}
$("sigfile").onchange = function () {
  const f = this.files[0]; if (!f) return;
  if (!["image/png", "image/jpeg"].includes(f.type)) { $("sigmsg").textContent = "PNG বা JPG ছবি ব্যবহার করুন।"; return; }
  if (f.size > 100 * 1024) { $("sigmsg").textContent = "ছবি অনেক বড় (" + Math.round(f.size / 1024) + " KB)। সর্বোচ্চ ১০০ KB।"; return; }
  const r = new FileReader();
  r.onload = function () { saveSig(r.result); };
  r.readAsDataURL(f);
};
// pad
const pad = $("sigpad"), ctx = pad.getContext("2d");
ctx.lineWidth = 2.4; ctx.lineCap = "round"; ctx.strokeStyle = "#111"; ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, pad.width, pad.height);
let drawing = false, dirty = false;
function pos(e) { const r = pad.getBoundingClientRect(); return { x: (e.clientX - r.left) * pad.width / r.width, y: (e.clientY - r.top) * pad.height / r.height }; }
pad.addEventListener("pointerdown", function (e) { drawing = true; dirty = true; const p = pos(e); ctx.beginPath(); ctx.moveTo(p.x, p.y); pad.setPointerCapture(e.pointerId); });
pad.addEventListener("pointermove", function (e) { if (!drawing) return; const p = pos(e); ctx.lineTo(p.x, p.y); ctx.stroke(); });
pad.addEventListener("pointerup", function () { drawing = false; });
$("sigclear").onclick = function () { ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, pad.width, pad.height); dirty = false; };
$("siguse").onclick = function () {
  if (!dirty) { $("sigmsg").textContent = "বক্সে সই করুন আগে।"; return; }
  const out = document.createElement("canvas"); out.width = 300; out.height = Math.round(300 * pad.height / pad.width);
  const o = out.getContext("2d"); o.fillStyle = "#fff"; o.fillRect(0, 0, out.width, out.height); o.drawImage(pad, 0, 0, out.width, out.height);
  saveSig(out.toDataURL("image/png"));
};
$("sigremove").onclick = async function () {
  showSig(null);
  try { localStorage.removeItem("appform_sig"); } catch (e) {}
  if (user) { try { await deleteDoc(doc(db, "signatures", user.uid)); $("sigmsg").textContent = "সংরক্ষিত স্বাক্ষর মুছে ফেলা হয়েছে।"; } catch (e) { $("sigmsg").textContent = "Could not remove (" + (e.code || e.message) + ")."; } }
};

// ---------- boot ----------
const lsSig = function () { try { return localStorage.getItem("appform_sig"); } catch (e) { return null; } };
if (lsSig()) showSig(lsSig());
if (user) {
  profile = await getProfile(user.uid).catch(function () { return null; });
  org = await getMyOrg(user.uid, profile).catch(function () { return null; });
  try {
    const snap = await getDocs(query(collection(db, "applications"), where("ownerUid", "==", user.uid)));
    apps = snap.docs.map(function (d) { return Object.assign({ id: d.id }, d.data()); })
      .sort(function (a, b) { return ((b.createdAt && b.createdAt.seconds) || 0) - ((a.createdAt && a.createdAt.seconds) || 0); });
  } catch (e) { apps = []; }
  $("appselwrap").hidden = !apps.length;
  apps.slice(0, 40).forEach(function (a) {
    const o = new Option((a.referenceNo || a.id.slice(0, 8)) + " — " + (a.vesselName || "-") + " — " + (a.status || ""), a.id);
    $("appsel").add(o);
  });
  const want = params.get("id") || (apps[0] && apps[0].id) || "";
  if (want) $("appsel").value = want;
  $("appsel").onchange = function () { fillFrom(apps.find(function (x) { return x.id === $("appsel").value; })); };
  fillFrom(apps.find(function (x) { return x.id === $("appsel").value; }) || null);
  try { const sig = await getDoc(doc(db, "signatures", user.uid)); if (sig.exists() && sig.data().data) showSig(sig.data().data); } catch (e) {}
  setMsg("");
} else {
  fillFrom(null);
  setMsg("লগইন করলে আপনার সংরক্ষিত তথ্য স্বয়ংক্রিয়ভাবে পূরণ হবে (এবং স্বাক্ষর অ্যাকাউন্টে জমা থাকবে)। এখন খালি ফর্ম পূরণ করে PDF ডাউনলোড করতে পারেন।");
}
