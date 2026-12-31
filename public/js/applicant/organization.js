// Organization profile: verified information, change requests (admin re-verification), documents
import { auth, db, getProfile } from "../firebase/app.js";
import { $, requireUser } from "./common.js";
import { ORG_STATUS, DOC_KINDS, getMyOrg, loadOrgDocuments } from "../shared/org.js";
import { collection, doc, addDoc, deleteDoc, getDocs, query, where, serverTimestamp } from "../vendor/firebase.js?v=3";

const TYPES = ["application/pdf", "image/jpeg", "image/png"];
const MAX = 300 * 1024;
const FIELDS = [["name", "Organization Name"], ["contactEmail", "Contact Email"], ["contactName", "Contact Person"],
  ["contactDesignation", "Designation"], ["phone", "Mobile Number"], ["address", "Organization Address"], ["tin", "TIN"], ["bin", "BIN"]];
let user = null, profile = null, org = null, pendingReq = null;

function el(tag, text, cls) { const n = document.createElement(tag); if (text != null) n.textContent = text; if (cls) n.className = cls; return n; }
function msg(text, ok) { const m = $("msg"); m.textContent = text; m.className = "msg" + (ok ? " ok" : ""); }
function dtext(ts) { return ts && ts.toDate ? ts.toDate().toLocaleString() : "-"; }
function readFile(f) { return new Promise(function (res, rej) { const r = new FileReader(); r.onload = function () { res(r.result); }; r.onerror = rej; r.readAsDataURL(f); }); }

user = await requireUser();
profile = await getProfile(user.uid).catch(function () { return null; });
org = await getMyOrg(user.uid, profile).catch(function () { return null; });
if (!org) {
  msg("This account is not linked to an organization yet.", false);
  await new Promise(function () {});
}

function drawProfile() {
  const tb = $("profile-rows"); tb.textContent = "";
  $("org-id").textContent = "Organization ID: " + org.id + " · Verification status: " + (org.status || "-");
  [["Organization Name", org.name], ["Organization Email (login)", org.email], ["Contact Email", org.contactEmail],
   ["Contact Person", org.contactName], ["Designation", org.contactDesignation], ["Mobile", org.phone],
   ["Address", org.address], ["TIN", org.tin || "-"], ["BIN", org.bin || "-"]]
    .forEach(function (r) { const tr = el("tr"); tr.appendChild(el("th", r[0])); tr.appendChild(el("td", r[1] || "-")); tb.appendChild(tr); });
  ["c-name", "c-contact-email", "c-contact-name", "c-designation", "c-phone", "c-address", "c-tin", "c-bin"].forEach(function (id, i) { $(id).value = org[FIELDS[i][0]] || ""; });
}

async function loadPending() {
  const q = await getDocs(query(collection(db, "orgUpdateRequests"), where("ownerUid", "==", user.uid), where("status", "==", "Pending Admin Approval")));
  pendingReq = q.empty ? null : Object.assign({ id: q.docs[0].id }, q.docs[0].data());
  const box = $("pending-box"); box.hidden = !pendingReq;
  if (!pendingReq) { $("req-btn").disabled = false; $("req-btn").textContent = "Submit change request"; return; }
  $("req-btn").disabled = true; $("req-btn").textContent = "A change request is already pending";
  const body = $("pending-body"); body.textContent = "";
  body.appendChild(el("p", "Submitted " + dtext(pendingReq.createdAt) + ". Waiting for BTCL admin verification — the verified values stay in use until then.", "small"));
  const ul = el("ul", null, "small");
  Object.keys(pendingReq.changes || {}).forEach(function (k) {
    const label = (FIELDS.find(function (f) { return f[0] === k; }) || [k, k])[1];
    ul.appendChild(el("li", label + ": " + (org[k] || "-") + " → " + pendingReq.changes[k]));
  });
  body.appendChild(ul);
  const cancel = el("button", "Cancel request"); cancel.type = "button";
  cancel.onclick = async function () {
    if (!confirm("Cancel this change request?")) return;
    try { await deleteDoc(doc(db, "orgUpdateRequests", pendingReq.id)); await loadPending(); msg("Change request cancelled.", true); }
    catch (e) { msg("Could not cancel (" + e.code + ").", false); }
  };
  body.appendChild(cancel);
}

$("req-form").onsubmit = async function (event) {
  event.preventDefault();
  const changes = {};
  FIELDS.forEach(function (f) {
    const id = { name: "c-name", contactEmail: "c-contact-email", contactName: "c-contact-name", contactDesignation: "c-designation", phone: "c-phone", address: "c-address", tin: "c-tin", bin: "c-bin" }[f[0]];
    const v = $(id).value.trim();
    if (v !== (org[f[0]] || "")) changes[f[0]] = v;
  });
  if (!Object.keys(changes).length) { msg("Nothing changed — edit a field first.", false); return; }
  if (changes.contactEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(changes.contactEmail)) { msg("Contact email address is not valid.", false); return; }
  try {
    await addDoc(collection(db, "orgUpdateRequests"), { orgId: org.id, ownerUid: user.uid, changes: changes, status: ORG_STATUS.PENDING, createdAt: serverTimestamp(), updatedAt: serverTimestamp() });
    msg("Change request submitted. BTCL admin will verify it.", true);
    await loadPending();
  } catch (e) { msg("Could not submit (" + (e.code || e.message) + ").", false); }
};

async function drawDocs() {
  const docs = await loadOrgDocuments(org.id).catch(function () { return []; });
  const box = $("doc-rows"); box.textContent = "";
  DOC_KINDS.forEach(function (d) {
    const kind = d[0];
    const have = docs.filter(function (x) { return x.kind === kind; });
    const wrap = el("div", null, "box"); wrap.style.margin = "8px 0";
    wrap.appendChild(el("b", d[1] + (d[2] ? " *" : " (optional)")));
    const ul = el("ul", null, "small");
    if (!have.length) ul.appendChild(el("li", "No file uploaded yet."));
    have.forEach(function (item) {
      const li = el("li", item.name + " (" + Math.round((item.size || 0) / 1024) + " KB) ");
      const pv = el("button", "Preview"); pv.type = "button";
      pv.onclick = async function () { const blob = await (await fetch(item.data)).blob(); window.open(URL.createObjectURL(blob), "_blank"); };
      const dl = el("a", "Download"); dl.href = item.data; dl.download = item.name; dl.style.margin = "0 6px";
      const rm = el("button", "Remove"); rm.type = "button";
      rm.onclick = async function () {
        if (!confirm("Remove " + item.name + "?")) return;
        try { await deleteDoc(doc(db, "organizationDocuments", item.id)); await drawDocs(); msg("Document removed. Upload a new one if required.", true); }
        catch (e) { msg("Could not remove (" + e.code + ").", false); }
      };
      li.appendChild(pv); li.appendChild(dl); li.appendChild(rm); ul.appendChild(li);
    });
    wrap.appendChild(ul);
    const label = el("label", (have.length ? "Replace" : "Upload") + " " + d[1] + " (PDF/JPG/PNG, max 300 KB)");
    const input = el("input"); input.type = "file"; input.accept = ".pdf,.jpg,.jpeg,.png";
    label.appendChild(input); wrap.appendChild(label);
    input.onchange = async function () {
      const f = input.files[0]; if (!f) return;
      if (!TYPES.includes(f.type)) { msg("File type not allowed. Use PDF, JPG or PNG.", false); return; }
      if (f.size > MAX) { msg("File is too large (" + Math.round(f.size / 1024) + " KB). Maximum is 300 KB.", false); input.value = ""; return; }
      try {
        $("doc-msg").textContent = "Uploading " + f.name + "…";
        const data = await readFile(f);
        for (const old of have) await deleteDoc(doc(db, "organizationDocuments", old.id));
        await addDoc(collection(db, "organizationDocuments"), { orgId: org.id, ownerUid: user.uid, kind: kind, name: f.name.slice(0, 150), contentType: f.type, size: f.size, data: data, uploadedAt: serverTimestamp() });
        $("doc-msg").textContent = "Uploaded " + f.name + ".";
        await drawDocs();
      } catch (e) { msg("Upload failed (" + (e.code || e.message) + ").", false); }
    };
    box.appendChild(wrap);
  });
}

drawProfile();
await loadPending();
drawDocs();
$("panel").hidden = false;
msg("");
