// Organization registration (Phase A): form + document upload -> pending admin approval
import { auth, db } from "../firebase/app.js";
import { $ } from "../applicant/common.js";
import { ORG_STATUS, DOC_KINDS as KINDS, loadOrgDocuments } from "../shared/org.js";
import { notify } from "../shared/notify.js";
import { createUserWithEmailAndPassword, signOut, updateProfile } from "../vendor/firebase.js?v=3";
import { collection, doc, setDoc, updateDoc, getDocs, query, where, deleteDoc, serverTimestamp } from "../vendor/firebase.js?v=3";

const TYPES = ["application/pdf", "image/jpeg", "image/png"];
const MAX = 300 * 1024;
const picked = {};      // kind -> File (new uploads)
const updateMode = /[?&]update=1/.test(location.search);
let user = null, org = null;

function msg(text, ok) { const m = $("msg"); m.textContent = text; m.className = "msg" + (ok ? " ok" : " error"); }

function readFile(file) {
  return new Promise(function (resolve, reject) {
    const r = new FileReader(); r.onload = function () { resolve(r.result); }; r.onerror = reject; r.readAsDataURL(file);
  });
}

async function preview(dataUrl) {
  const blob = await (await fetch(dataUrl)).blob();
  window.open(URL.createObjectURL(blob), "_blank");
}

function drawDocRows(existing) {
  const box = $("doc-rows"); box.textContent = "";
  KINDS.forEach(function (d) {
    const kind = d[0];
    const wrap = document.createElement("div"); wrap.className = "box"; wrap.style.margin = "8px 0";
    const label = document.createElement("label");
    label.textContent = d[1] + (d[2] ? " *" : " (optional)");
    const input = document.createElement("input"); input.type = "file"; input.accept = ".pdf,.jpg,.jpeg,.png";
    input.id = "doc-" + kind;
    const status = document.createElement("p"); status.className = "small"; status.id = "st-" + kind;
    label.appendChild(input); wrap.appendChild(label); wrap.appendChild(status);
    const have = (existing || []).filter(function (x) { return x.kind === kind; });
    const showHave = function () {
      status.textContent = "";
      have.concat(picked[kind] ? [{ id: "new", name: picked[kind].name, isNew: true }] : []).forEach(function (docItem) {
        const span = document.createElement("span"); span.style.marginRight = "10px";
        span.textContent = "• " + docItem.name + (docItem.isNew ? " (new)" : " (uploaded)") + " ";
        if (docItem.isNew) {
          const b = document.createElement("button"); b.type = "button"; b.textContent = "Remove";
          b.onclick = function () { delete picked[kind]; showHave(); status.textContent = ""; };
          span.appendChild(b);
        } else {
          const rm = document.createElement("button"); rm.type = "button"; rm.textContent = "Remove";
          rm.onclick = async function () {
            if (!confirm("Remove " + docItem.name + "?")) return;
            await deleteDoc(doc(db, "organizationDocuments", docItem.id));
            have.splice(have.indexOf(docItem), 1); showHave();
          };
          const pv = document.createElement("button"); pv.type = "button"; pv.textContent = "Preview";
          pv.onclick = function () { preview(docItem.data); };
          span.appendChild(pv); span.appendChild(document.createTextNode(" ")); span.appendChild(rm);
        }
        status.appendChild(span);
      });
    };
    input.onchange = function () {
      const f = input.files[0]; if (!f) return;
      if (!TYPES.includes(f.type)) { status.textContent = "File type not allowed. Use PDF, JPG or PNG."; delete picked[kind]; showHave(); status.textContent = "File type not allowed. Use PDF, JPG or PNG."; return; }
      if (f.size > MAX) { delete picked[kind]; status.textContent = "File is too large (" + Math.round(f.size / 1024) + " KB). Maximum is 300 KB."; input.value = ""; return; }
      picked[kind] = f; showHave();
      status.textContent = "Selected: " + f.name + " (" + Math.round(f.size / 1024) + " KB)";
    };
    showHave();
    box.appendChild(wrap);
  });
}

function newOrgId() { return "ORG-" + Date.now().toString(36).toUpperCase() + "-" + Math.random().toString(36).slice(2, 6).toUpperCase(); }

function formData() {
  return {
    name: $("f-name").value.trim(), contactEmail: $("f-contact-email").value.trim(),
    contactName: $("f-contact-name").value.trim(), contactDesignation: $("f-designation").value.trim(),
    phone: $("f-phone").value.trim(), address: $("f-address").value.trim(),
    tin: $("f-tin").value.trim(), bin: $("f-bin").value.trim()
  };
}

function validate(data) {
  if (!data.name || !data.contactEmail || !data.contactName || !data.contactDesignation || !data.phone || !data.address) return "Fill all required (*) fields.";
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(data.contactEmail)) return "Contact email address is not valid.";
  if (!/^[0-9+\-\s]{6,20}$/.test(data.phone)) return "Mobile number looks invalid.";
  return "";
}

async function submitNew(event) {
  event.preventDefault();
  const data = formData();
  const err = validate(data);
  if (err) { msg(err); return; }
  const email = $("f-email").value.trim().toLowerCase();
  const pw = $("f-password").value, pw2 = $("f-confirm").value;
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { msg("Organization email address is not valid."); return; }
  if (pw.length < 8) { msg("Password must be at least 8 characters."); return; }
  if (pw !== pw2) { msg("Passwords do not match."); return; }

  const btn = $("submit-btn"); btn.disabled = true; msg("Creating your account…");
  let cred = null;
  try {
    cred = await createUserWithEmailAndPassword(auth, email, pw);
    user = cred.user;
    await updateProfile(user, { displayName: data.name }).catch(function () {});
    const orgId = newOrgId();
    await setDoc(doc(db, "users", user.uid), {
      email: email, name: data.name, organisationName: data.name, role: "applicant", status: "pending", orgId: orgId, createdAt: serverTimestamp()
    });
    await setDoc(doc(db, "organizations", orgId), Object.assign({
      orgId: orgId, ownerUid: user.uid, email: email, status: ORG_STATUS.PENDING, remarks: "", internalRemarks: "",
      createdAt: serverTimestamp(), updatedAt: serverTimestamp()
    }, data));
    await uploadDocs(orgId);
    await setDoc(doc(collection(db, "organizations", orgId, "history")), { status: ORG_STATUS.PENDING, note: "Registration submitted", actorUid: user.uid, actorName: data.name, at: serverTimestamp() });
    await notify(db, user.uid, "Registration submitted", "Your organization registration for " + data.name + " was submitted and is pending admin approval.", "/pending.html", orgId);
    await signOut(auth);
    $("org-form").hidden = true;
    $("done-box").hidden = false;
    $("done-text").textContent = "Registration submitted for " + data.name + " (Organization ID: " + orgId + "). Status: Pending Admin Approval. After the admin approves, log in to verify your email address and activate the account.";
    msg("");
  } catch (error) {
    const map = { "auth/email-already-in-use": "This email already has an account. Log in instead.", "auth/invalid-email": "Email is not valid.", "auth/weak-password": "Choose a stronger password." };
    msg(map[error.code] || "Could not submit (" + (error.code || error.message) + ").");
    if (cred) await signOut(auth).catch(function () {});
  } finally { btn.disabled = false; }
}

async function uploadDocs(orgId) {
  const kinds = Object.keys(picked);
  for (let i = 0; i < kinds.length; i++) {
    const kind = kinds[i], f = picked[kind];
    $("doc-msg").textContent = "Uploading " + f.name + " (" + (i + 1) + " of " + kinds.length + ")…";
    const data = await readFile(f);
    await setDoc(doc(collection(db, "organizationDocuments")), {
      orgId: orgId, ownerUid: user.uid, kind: kind, name: f.name.slice(0, 150), contentType: f.type,
      size: f.size, data: data, uploadedAt: serverTimestamp()
    });
  }
  $("doc-msg").textContent = "";
}

async function submitUpdate(event) {
  event.preventDefault();
  const data = formData();
  const err = validate(data);
  if (err) { msg(err); return; }
  const btn = $("submit-btn"); btn.disabled = true;
  try {
    await updateDoc(doc(db, "organizations", org.id), Object.assign({}, data, { status: ORG_STATUS.PENDING, updatedAt: serverTimestamp() }));
    await uploadDocs(org.id);
    await setDoc(doc(collection(db, "organizations", org.id, "history")), { status: ORG_STATUS.PENDING, note: "Updated and resubmitted by customer", actorUid: user.uid, actorName: user.displayName || user.email || "", at: serverTimestamp() });
    await notify(db, user.uid, "Registration updated", "Your organization registration was updated and resubmitted for admin approval.", "/pending.html", org.id);
    $("org-form").hidden = true; $("done-box").hidden = false;
    $("done-text").textContent = "Your changes were submitted and the registration is back in the admin review queue (Pending Admin Approval).";
    msg("");
  } catch (error) { msg("Could not save (" + (error.code || error.message) + ")."); }
  finally { btn.disabled = false; }
}

$("org-form").onsubmit = updateMode ? submitUpdate : submitNew;

async function boot() {
  if (!updateMode) {
    drawDocRows([]);
    return;
  }
  await auth.authStateReady();
  user = auth.currentUser;
  if (!user) { msg("Please log in first to update your organization registration."); $("org-form").hidden = true; return; }
  const profile = { orgId: null };
  const uSnap = await getDocs(query(collection(db, "organizations"), where("ownerUid", "==", user.uid)));
  org = uSnap.empty ? null : Object.assign({ id: uSnap.docs[0].id }, uSnap.docs[0].data());
  if (!org) { msg("No organization registration found for this account."); $("org-form").hidden = true; return; }
  $("pw-box").hidden = true;
  $("f-email").value = org.email || user.email || ""; $("f-email").disabled = true;
  $("f-name").value = org.name || ""; $("f-contact-email").value = org.contactEmail || "";
  $("f-contact-name").value = org.contactName || ""; $("f-designation").value = org.contactDesignation || "";
  $("f-phone").value = org.phone || ""; $("f-address").value = org.address || "";
  $("f-tin").value = org.tin || ""; $("f-bin").value = org.bin || "";
  drawDocRows(await loadOrgDocuments(org.id));
  $("submit-btn").textContent = "Resubmit Registration";
  msg("Status: " + org.status + (org.remarks ? " — Remarks: " + org.remarks : ""));
}

boot().catch(function (e) { msg("Could not load (" + (e.code || e.message) + ")."); });
