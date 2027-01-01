// Admin: vessel registration and verification (separate from organization and application approval)
import { auth, db, getProfile } from "../firebase/app.js";
import { $ } from "../applicant/common.js";
import { notify } from "../shared/notify.js";
import { collection, doc, getDocs, updateDoc, addDoc, setDoc, serverTimestamp } from "../vendor/firebase.js?v=3";

let user = null, rows = [], filter = "All";
const FILTERS = ["All", "Pending Verification", "Under Review", "Verified", "Information Required", "Rejected"];

function el(tag, text, cls) { const n = document.createElement(tag); if (text != null) n.textContent = text; if (cls) n.className = cls; return n; }
function msg(text, ok) { const m = $("msg"); m.textContent = text; m.className = "msg" + (ok ? " ok" : ""); }
function dtext(ts) { return ts && ts.toDate ? ts.toDate().toLocaleString() : "-"; }

await auth.authStateReady();
user = auth.currentUser;
if (!user) { location.replace("/login.html"); await new Promise(function () {}); }
const token = await user.getIdTokenResult(true);
const profile = await getProfile(user.uid).catch(function () { return null; });
const role = (token && token.claims.role) || (profile && profile.role) || "";
if (!["admin", "superadmin"].includes(role)) { location.replace("/dashboard.html"); await new Promise(function () {}); }

async function load() {
  const snap = await getDocs(collection(db, "vessels"));
  rows = snap.docs.map(function (d) { return Object.assign({ id: d.id }, d.data()); })
    .sort(function (a, b) { return ((b.createdAt && b.createdAt.seconds) || 0) - ((a.createdAt && a.createdAt.seconds) || 0); });
  $("panel").hidden = false; msg("");
  drawTabs(); draw();
}

function drawTabs() {
  const box = $("tabs"); box.textContent = "";
  FILTERS.forEach(function (f) {
    const n = f === "All" ? rows.length : rows.filter(function (r) { return r.status === f; }).length;
    const b = el("button", f + " (" + n + ")"); b.type = "button";
    if (f === filter) b.className = "primary";
    b.onclick = function () { filter = f; drawTabs(); draw(); };
    box.appendChild(b);
  });
}

function draw() {
  const tb = $("rows"); tb.textContent = "";
  const q = $("q").value.trim().toLowerCase();
  const list = rows.filter(function (v) {
    if (filter !== "All" && v.status !== filter) return false;
    if (!q) return true;
    return [v.vesselName, v.imo, v.callSign, v.orgName, (v.mesIds || []).join(" "), v.registrationNo].some(function (x) { return String(x || "").toLowerCase().includes(q); });
  });
  if (!list.length) { const tr = el("tr"); const td = el("td", "No vessels in this filter."); td.colSpan = 7; tr.appendChild(td); tb.appendChild(tr); return; }
  list.forEach(function (v) {
    const tr = el("tr");
    [v.vesselName, v.imo || "-", v.callSign || "-", v.orgName || "-", (v.mesIds || []).join(", ") || "-", v.status].forEach(function (x) { tr.appendChild(el("td", x)); });
    const act = el("td"); const b = el("button", "View ↗"); b.type = "button"; b.title = "Open in a new tab"; b.onclick = function () { window.open(location.pathname + "?open=" + encodeURIComponent(v.id), "_blank", "noopener"); };
    act.appendChild(b); tr.appendChild(act); tb.appendChild(tr);
  });
}

async function openVessel(id) {
  const v = rows.find(function (x) { return x.id === id; }); if (!v) return;
  const box = $("detail"); box.hidden = false; box.textContent = "";
  const back = el("button", "← Back to Review Vessels"); back.type = "button";
  back.onclick = function () { if (window.opener) window.close(); else location.href = "/admin/vessels.html"; };
  box.appendChild(back);
  box.appendChild(el("h2", v.vesselName));
  box.appendChild(el("p", "Vessel ID: " + v.id + (v.orgId ? " · Organization ID: " + v.orgId : ""), "small"));
  const tbl = el("table", null, "tariff svc-admin"); const tb = el("tbody");
  [["Vessel Name", v.vesselName], ["Organization / Company", v.orgName || "-"], ["IMO Number", v.imo || "-"], ["Call Sign", v.callSign || "-"],
   ["Registration number", v.registrationNo || "-"], ["Vessel type", v.vesselType || "-"], ["Flag", v.flag || "-"],
   ["Inmarsat-C serials (MES ID)", (v.mesIds || []).join(", ") || "-"], ["Status", v.status], ["Submitted", dtext(v.createdAt)],
   ["Customer remarks", v.remarks || "-"], ["Internal remarks", v.internalRemarks || "-"]]
    .forEach(function (r) { const tr = el("tr"); tr.appendChild(el("th", r[0])); tr.appendChild(el("td", r[1] || "-")); tb.appendChild(tr); });
  tbl.appendChild(tb); box.appendChild(tbl);

  const noteL = el("label", "Remarks for the customer (required to request information or reject)");
  const note = el("textarea"); note.rows = 2; note.maxLength = 500;
  noteL.appendChild(note); box.appendChild(noteL);
  const intL = el("label", "Internal verification remarks (not shown to the customer)");
  const intR = el("textarea"); intR.rows = 2; intR.maxLength = 500; intR.value = v.internalRemarks || "";
  intL.appendChild(intR); box.appendChild(intL);

  const act = el("div", null, "actions");
  const mk = function (text, cls, action) { const b = el("button", text, cls); b.type = "button"; b.onclick = action; act.appendChild(b); };
  mk("Start review", "", function () { decide(v, "Under Review", "", intR.value.trim(), "Vessel review started"); });
  mk("Verify vessel", "primary", function () { decide(v, "Verified", "", intR.value.trim(), "Vessel verified"); });
  mk("Request information", "", function () { decide(v, "Information Required", note.value.trim(), intR.value.trim(), "Additional information requested"); });
  mk("Reject", "", function () { decide(v, "Rejected", note.value.trim(), intR.value.trim(), "Vessel registration rejected"); });
  mk("Save internal remark", "", async function () {
    try { await updateDoc(doc(db, "vessels", v.id), { internalRemarks: intR.value.trim(), updatedAt: serverTimestamp() }); msg("Internal remark saved.", true); await load(); }
    catch (e) { msg("Could not save (" + e.code + ")."); }
  });
  box.appendChild(act);

  box.appendChild(el("h3", "Verification history"));
  const hl = el("ul", null, "small");
  const snap = await getDocs(collection(db, "vessels", v.id, "history")).catch(function () { return null; });
  const list = snap ? snap.docs.map(function (d) { return d.data(); }).sort(function (a, b) { return ((b.at && b.at.seconds) || 0) - ((a.at && a.at.seconds) || 0); }) : [];
  if (!list.length) hl.appendChild(el("li", "No entries yet."));
  list.forEach(function (h) { hl.appendChild(el("li", (h.status || "-") + " — " + (h.note || "") + " (" + (h.actorName || "") + ", " + dtext(h.at) + ")")); });
  box.appendChild(hl);
  box.scrollIntoView();
}

async function decide(v, status, remark, internalRemark, noteText) {
  if ((status === "Information Required" || status === "Rejected") && !remark) { msg("Write a remark for the customer first."); return; }
  try {
    await updateDoc(doc(db, "vessels", v.id), { status: status, remarks: remark || "", internalRemarks: internalRemark || "", updatedAt: serverTimestamp() });
    await setDoc(doc(collection(db, "vessels", v.id, "history")), { status: status, note: noteText + (remark ? " — " + remark : ""), actorUid: user.uid, actorName: (profile && profile.name) || user.email || "", at: serverTimestamp() });
    await addDoc(collection(db, "auditLogs"), { actorUid: user.uid, action: "VESSEL_" + status.toUpperCase().replace(/[^A-Z]+/g, "_"), targetId: v.id, at: serverTimestamp() }).catch(function () {});
    const text = status === "Verified" ? "Your vessel " + v.vesselName + " has been verified."
      : status === "Rejected" ? "Your vessel " + v.vesselName + " registration was rejected. Remark: " + remark
      : status === "Information Required" ? "More information is needed for vessel " + v.vesselName + ". Remark: " + remark
      : "Vessel " + v.vesselName + " is under review.";
    await notify(db, v.ownerUid, "Vessel registration: " + status, text, "/applicant/vessels.html", v.id);
    msg("Status set to " + status + ".", true);
    await load(); await openVessel(v.id);
  } catch (e) { msg("Could not update (" + (e.code || e.message) + ")."); }
}

let t = null;
$("q").oninput = function () { clearTimeout(t); t = setTimeout(draw, 200); };

try {
  await load();
  const openQ = new URLSearchParams(location.search).get("open");
  if (openQ) { await openVessel(openQ); $("detail").scrollIntoView(); }
} catch (e) { msg("Could not load (" + (e.code || e.message) + ")."); }
