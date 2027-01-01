// Admin: organization registrations review (approve / reject / request information)
import { auth, db, getProfile } from "../firebase/app.js";
import { $ } from "../applicant/common.js";
import { ORG_STATUS, loadOrgDocuments } from "../shared/org.js";
import { notify } from "../shared/notify.js";
import { collection, doc, getDocs, query, where, updateDoc, addDoc, setDoc, serverTimestamp } from "../vendor/firebase.js?v=3";

let user = null, rows = [], filter = "All", openId = null;
const FILTERS = ["All", "Pending Admin Approval", "Approved - Email Verification Pending", "Verified - Account Active", "Additional Information Required", "Rejected"];

function el(tag, text, cls) { const n = document.createElement(tag); if (text != null) n.textContent = text; if (cls) n.className = cls; return n; }
function msg(text, ok) { const m = $("msg"); m.textContent = text; m.className = "msg" + (ok ? " ok" : ""); }
function dtext(ts) { return ts && ts.toDate ? ts.toDate().toLocaleString() : "-"; }

await auth.authStateReady();
user = auth.currentUser;
if (!user) { location.replace("/login.html"); await new Promise(function () {}); }
const token = user ? await user.getIdTokenResult(true) : null;
const profile = user ? await getProfile(user.uid).catch(function () { return null; }) : null;
const role = (token && token.claims.role) || (profile && profile.role) || "";
if (!["admin", "superadmin"].includes(role)) { location.replace("/dashboard.html"); await new Promise(function () {}); }

async function loadRequests() {
  const box = $("req-list"); if (!box) return;
  box.textContent = "";
  const snap = await getDocs(query(collection(db, "orgUpdateRequests"), where("status", "==", "Pending Admin Approval"))).catch(function () { return null; });
  const list = snap ? snap.docs.map(function (d) { return Object.assign({ id: d.id }, d.data()); }) : [];
  if (!list.length) { box.appendChild(el("p", "No pending profile update requests.", "small")); return; }
  list.forEach(function (r) {
    const o = rows.find(function (x) { return x.id === r.orgId; }) || {};
    const card = el("div", null, "box"); card.style.margin = "8px 0";
    card.appendChild(el("b", (o.name || r.orgId) + " (" + r.orgId + ")"));
    const ul = el("ul", null, "small");
    Object.keys(r.changes || {}).forEach(function (k) { ul.appendChild(el("li", k + ": " + (o[k] || "-") + " → " + r.changes[k])); });
    card.appendChild(ul);
    card.appendChild(el("p", "Submitted " + dtext(r.createdAt), "small"));
    const act = el("div", null, "actions");
    const ap = el("button", "Approve change", "primary"); ap.type = "button";
    ap.onclick = async function () {
      try {
        await updateDoc(doc(db, "orgUpdateRequests", r.id), { status: "Approved", remarks: "", updatedAt: serverTimestamp(), decidedBy: user.uid, decidedAt: serverTimestamp() });
        await updateDoc(doc(db, "organizations", r.orgId), Object.assign({}, r.changes, { updatedAt: serverTimestamp() }));
        await setDoc(doc(collection(db, "organizations", r.orgId, "history")), { status: o.status || "Verified - Account Active", note: "Profile update approved: " + Object.keys(r.changes || {}).join(", "), actorUid: user.uid, actorName: profile && profile.name || user.email || "", at: serverTimestamp() });
        await addDoc(collection(db, "auditLogs"), { actorUid: user.uid, action: "ORGANIZATION_UPDATE_APPROVED", targetId: r.orgId, at: serverTimestamp() }).catch(function () {});
        await notify(db, r.ownerUid, "Organization profile updated", "Your requested profile changes were approved and are now in use.", "/applicant/organization.html", r.orgId);
        msg("Profile change approved.", true); await load();
      } catch (e) { msg("Could not approve (" + (e.code || e.message) + ")."); }
    };
    const rj = el("button", "Reject change"); rj.type = "button";
    rj.onclick = async function () {
      const reason = prompt("Reason / remark for the customer (shown to them):");
      if (reason === null) return;
      if (!reason.trim()) { msg("A remark is required to reject."); return; }
      try {
        await updateDoc(doc(db, "orgUpdateRequests", r.id), { status: "Rejected", remarks: reason.trim(), updatedAt: serverTimestamp(), decidedBy: user.uid, decidedAt: serverTimestamp() });
        await addDoc(collection(db, "auditLogs"), { actorUid: user.uid, action: "ORGANIZATION_UPDATE_REJECTED", targetId: r.orgId, at: serverTimestamp() }).catch(function () {});
        await notify(db, r.ownerUid, "Organization profile change rejected", "Your profile change request was rejected. Remark: " + reason.trim(), "/applicant/organization.html", r.orgId);
        msg("Profile change rejected.", true); await load();
      } catch (e) { msg("Could not reject (" + (e.code || e.message) + ")."); }
    };
    act.appendChild(ap); act.appendChild(rj); card.appendChild(act);
    box.appendChild(card);
  });
}

async function load() {
  const snap = await getDocs(collection(db, "organizations"));
  rows = snap.docs.map(function (d) { return Object.assign({ id: d.id }, d.data()); })
    .sort(function (a, b) { return ((b.createdAt && b.createdAt.seconds) || 0) - ((a.createdAt && a.createdAt.seconds) || 0); });
  $("panel").hidden = false; msg("");
  drawTabs(); draw();
  await loadRequests();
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
  const list = rows.filter(function (r) {
    if (filter !== "All" && r.status !== filter) return false;
    if (!q) return true;
    return [r.id, r.name, r.email, r.contactEmail, r.contactName, r.phone].some(function (v) { return String(v || "").toLowerCase().includes(q); });
  });
  if (!list.length) { const tr = el("tr"); const td = el("td", "No organization registrations in this filter."); td.colSpan = 6; tr.appendChild(td); tb.appendChild(tr); return; }
  list.forEach(function (o) {
    const tr = el("tr");
    [o.id, o.name, o.email, o.contactName].forEach(function (v) { tr.appendChild(el("td", v || "-")); });
    const st = el("td", o.status || "-");
    tr.appendChild(st);
    const act = el("td");
    const v = el("button", "View ↗"); v.type = "button"; v.title = "Open in a new tab"; v.onclick = function () { window.open(location.pathname + "?open=" + encodeURIComponent(o.id), "_blank", "noopener"); };
    act.appendChild(v); tr.appendChild(act);
    tb.appendChild(tr);
  });
}

async function history(orgId) {
  const snap = await getDocs(collection(db, "organizations", orgId, "history"));
  return snap.docs.map(function (d) { return d.data(); }).sort(function (a, b) { return ((b.at && b.at.seconds) || 0) - ((a.at && a.at.seconds) || 0); });
}

async function openOrg(id) {
  const o = rows.find(function (r) { return r.id === id; });
  if (!o) return;
  openId = id;
  const box = $("detail"); box.hidden = false; box.textContent = "";
  const back = el("button", "← Back to Review Organizations"); back.type = "button";
  back.onclick = function () { if (window.opener) window.close(); else location.href = "/admin/organizations.html"; };
  box.appendChild(back);
  box.appendChild(el("h2", o.name + ""));
  box.appendChild(el("p", "Organization ID: " + o.id + " · Owner UID: " + o.ownerUid, "small"));
  const tbl = el("table", null, "tariff svc-admin");
  const tb = el("tbody");
  [["Organization Name", o.name], ["Organization Email", o.email], ["Contact Email", o.contactEmail], ["Contact Person", o.contactName],
   ["Designation", o.contactDesignation], ["Mobile", o.phone], ["Address", o.address], ["TIN", o.tin || "-"], ["BIN", o.bin || "-"],
   ["Status", o.status], ["Submitted", dtext(o.createdAt)], ["Customer remarks", o.remarks || "-"], ["Internal remarks", o.internalRemarks || "-"]]
    .forEach(function (r) { const tr = el("tr"); tr.appendChild(el("th", r[0])); tr.appendChild(el("td", r[1] || "-")); tb.appendChild(tr); });
  tbl.appendChild(tb); box.appendChild(tbl);

  box.appendChild(el("h3", "Uploaded documents"));
  const docs = await loadOrgDocuments(o.id).catch(function () { return []; });
  const ul = el("ul", null, "small");
  if (!docs.length) ul.appendChild(el("li", "No documents uploaded."));
  docs.forEach(function (d) {
    const li = el("li", d.kind + ": " + d.name + " (" + Math.round((d.size || 0) / 1024) + " KB) ");
    const pv = el("button", "Preview"); pv.type = "button";
    pv.onclick = async function () { const blob = await (await fetch(d.data)).blob(); window.open(URL.createObjectURL(blob), "_blank"); };
    const a = el("a", "Download"); a.href = d.data; a.download = d.name; a.style.marginLeft = "6px";
    li.appendChild(pv); li.appendChild(a); ul.appendChild(li);
  });
  box.appendChild(ul);

  const noteLabel = el("label", "Remarks for the customer (required to request information or reject)");
  const note = el("textarea"); note.rows = 2; note.maxLength = 500; note.id = "ad-remark";
  noteLabel.appendChild(note); box.appendChild(noteLabel);
  const intLabel = el("label", "Internal verification remarks (not shown to the customer)");
  const internal = el("textarea"); internal.rows = 2; internal.maxLength = 500; internal.id = "ad-internal"; internal.value = o.internalRemarks || "";
  intLabel.appendChild(internal); box.appendChild(intLabel);

  const act = el("div", null, "actions");
  const can = role === "admin" || role === "superadmin";
  if (can) {
    const mk = function (text, cls, action) { const b = el("button", text, cls); b.type = "button"; b.onclick = action; act.appendChild(b); return b; };
    mk("Approve", "primary", function () { decide(o, ORG_STATUS.APPROVED_EMAIL, note.value.trim(), internal.value.trim(), "Organization approved — email verification pending"); });
    mk("Request additional information", "", function () { decide(o, ORG_STATUS.INFO, note.value.trim(), internal.value.trim(), "Additional information requested"); });
    mk("Reject", "", function () { decide(o, ORG_STATUS.REJECTED, note.value.trim(), internal.value.trim(), "Organization registration rejected"); });
    mk("Save internal remark", "", async function () {
      try { await updateDoc(doc(db, "organizations", o.id), { internalRemarks: internal.value.trim(), updatedAt: serverTimestamp() }); msg("Internal remark saved.", true); await load(); }
      catch (e) { msg("Could not save (" + e.code + ")."); }
    });
  }
  box.appendChild(act);

  box.appendChild(el("h3", "Verification history"));
  const hl = el("ul", null, "small");
  (await history(o.id)).forEach(function (h) { hl.appendChild(el("li", (h.status || "-") + " — " + (h.note || "") + " (" + (h.actorName || "") + ", " + dtext(h.at) + ")")); });
  box.appendChild(hl);
  box.scrollIntoView();
}

async function decide(o, status, remark, internalRemark, noteText) {
  if ((status === ORG_STATUS.INFO || status === ORG_STATUS.REJECTED) && !remark) { msg("Write a remark for the customer first."); return; }
  try {
    await updateDoc(doc(db, "organizations", o.id), {
      status: status, remarks: remark || "", internalRemarks: internalRemark || "",
      updatedAt: serverTimestamp(),
      approvedAt: status === ORG_STATUS.APPROVED_EMAIL ? serverTimestamp() : (o.approvedAt || null),
      approvedBy: status === ORG_STATUS.APPROVED_EMAIL ? user.uid : (o.approvedBy || "")
    });
    if (status === ORG_STATUS.APPROVED_EMAIL) await updateDoc(doc(db, "users", o.ownerUid), { status: "active" }).catch(function () {});
    await setDoc(doc(collection(db, "organizations", o.id, "history")), { status: status, note: noteText + (remark ? " — " + remark : ""), actorUid: user.uid, actorName: profile && profile.name || user.email || "", at: serverTimestamp() });
    await addDoc(collection(db, "auditLogs"), { actorUid: user.uid, action: "ORGANIZATION_" + (status === ORG_STATUS.APPROVED_EMAIL ? "APPROVED" : status === ORG_STATUS.REJECTED ? "REJECTED" : "INFO_REQUESTED"), targetId: o.id, at: serverTimestamp() }).catch(function () {});
    const text = status === ORG_STATUS.APPROVED_EMAIL
      ? "Your organization " + o.name + " has been approved. Log in to the portal and verify your email address to activate the account."
      : status === ORG_STATUS.REJECTED ? "Your organization registration was rejected. Remark: " + remark
      : "Additional information is required for " + o.name + ". Remark: " + remark;
    await notify(db, o.ownerUid, "Organization registration: " + status, text, "/pending.html", o.id);
    msg(status === ORG_STATUS.APPROVED_EMAIL ? "Approved. The customer will receive the Firebase verification email when they log in." : "Status set to " + status + ".", true);
    await load();
    await openOrg(o.id);
  } catch (e) { msg("Could not update (" + (e.code || e.message) + ")."); }
}

let t = null;
$("q").oninput = function () { clearTimeout(t); t = setTimeout(draw, 200); };

try {
  await load();
  const openQ = new URLSearchParams(location.search).get("open");
  if (openQ) { await openOrg(openQ); $("detail").scrollIntoView(); }
} catch (e) { msg("Could not load (" + (e.code || e.message) + ")."); }
