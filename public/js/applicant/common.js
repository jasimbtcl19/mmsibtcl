// Shared by the applicant pages: login check, side menu and documents
import { auth, db, getProfile } from "../firebase/app.js";
import { collection, addDoc, getDocs, deleteDoc, doc, writeBatch, query, where, serverTimestamp, increment } from "../vendor/firebase.js?v=3";
import { loadRegistry } from "../shared/services.js";
// Load the admin-managed service catalogue before any page computes fees
await loadRegistry(db);

export const $ = function (id) { return document.getElementById(id); };

(/^\/(super)?admin\//.test(location.pathname)
  ? [["dashboard.html", "Dashboard"], ["admin/officer.html", "Officer Dashboard"], ["admin/applications.html", "Review Applications"], ["admin/complaints.html", "Complaints"], ["admin/reports.html", "Reports"], ["admin/mis.html", "MIS & Reports"], ["admin/services.html", "Service Management"], ["admin/organizations.html", "Organizations"], ["admin/vessels.html", "Vessels"], ["admin/search.html", "Global Search"]]
  : [["dashboard.html", "Dashboard"], ["applicant/organization.html", "Organization"], ["applicant/profile.html", "My Profile"], ["applicant/vessels.html", "My Vessels"],
 ["applicant/applications.html", "My Applications"], ["applicant/demand-notes.html", "My Bills & Payment"], ["appform.html", "Application Form (Appendix-1)"], ["applicant/complaints.html", "Complaints"], ["services.html", "New Application"]]).forEach(function (item) {
  const a = document.createElement("a");
  a.href = item[0];
  a.textContent = item[1];
  if (location.pathname.includes(item[0].replace(".html", ""))) a.setAttribute("aria-current", "page");
  const sideBox = $("side");
  if (sideBox) sideBox.appendChild(a);
});

export async function requireUser() {
  await auth.authStateReady();
  const user = auth.currentUser;
  const profile = user ? await getProfile(user.uid) : null;
  if (user && profile && profile.status === "pending") {
    location.replace("/pending.html");
    return new Promise(function () {});
  }
  if (!profile || profile.status !== "active") {
    location.replace("/login.html");
    return new Promise(function () {});
  }
  // Organization approval / email-verification gate
  try {
    const gate = await import("../shared/org.js");
    if (!(await gate.orgAllowsAccess(user.uid, profile))) {
      location.replace("/pending.html");
      return new Promise(function () {});
    }
  } catch (error) { /* legacy accounts keep working */ }
  return user;
}

export function button(parent, text, action) {
  const b = document.createElement("button");
  b.type = "button";
  b.textContent = text;
  b.onclick = action;
  parent.appendChild(b);
}

const TYPES = ["application/pdf", "image/jpeg", "image/png"];

function readFile(file) {
  return new Promise(function (resolve, reject) {
    const reader = new FileReader();
    reader.onload = function () { resolve(reader.result); };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

// Saves the file (as base64) in Firestore together with the user's document counter
export async function saveDocument(ownerUid, refId, extra, file) {
  const data = await readFile(file);
  const batch = writeBatch(db);
  batch.set(doc(collection(db, "documents")), Object.assign({
    ownerUid: ownerUid, refId: refId, name: file.name.slice(0, 150), contentType: file.type,
    size: file.size, data: data, createdAt: serverTimestamp()
  }, extra || {}));
  // Counter checked by the Firestore rules (max 200 documents per user)
  batch.set(doc(db, "documentCounts", ownerUid), { count: increment(1), updatedAt: serverTimestamp() }, { merge: true });
  await batch.commit();
}

export async function removeDocument(item) {
  await deleteDoc(doc(db, "documents", item.id));
}

export async function documentUrl(item) {
  return item.data;
}

// refId is "profile" or a vessel ID
export async function showDocuments(uid, refId, readOnly) {
  const list = $("docs");
  list.textContent = "";
  const snap = await getDocs(query(collection(db, "documents"), where("ownerUid", "==", uid), where("refId", "==", refId)));
  snap.forEach(function (d) {
    const item = Object.assign({ id: d.id }, d.data());
    const li = document.createElement("li");
    const link = document.createElement("a");
    link.href = item.data;
    link.download = item.name;
    link.textContent = item.name;
    li.appendChild(link);
    if (!readOnly) button(li, "Remove", async function () {
      if (!confirm("Remove " + item.name + "?")) return;
      await removeDocument(item);
      await showDocuments(uid, refId, readOnly);
    });
    list.appendChild(li);
  });
  // A message right next to the upload button, so it is always visible
  let note = $("doc-msg");
  if (!note) {
    note = document.createElement("p");
    note.id = "doc-msg";
    note.className = "doc-msg";
    note.setAttribute("role", "status");
    $("docs").parentNode.insertBefore(note, $("docs"));
  }
  note.textContent = "";
  const say = function (text, error) {
    note.textContent = text;
    note.className = "doc-msg" + (error ? " error" : "");
    $("msg").textContent = text;
  };
  $("upload").onclick = async function () {
    const file = $("file").files[0];
    if (!file) { say("Choose a file first.", true); return; }
    const reason = !TYPES.includes(file.type)
      ? "Wrong file type (" + (file.type || "unknown") + "). Use PDF, JPG or PNG."
      : file.size > 300 * 1024
        ? "File is too large (" + Math.round(file.size / 1024) + " KB). Maximum is 300 KB."
        : "";
    if (reason) { say(reason, true); $("file").value = ""; return; }
    $("upload").disabled = true;
    say("Uploading…");
    try {
      await saveDocument(uid, refId, null, file);
      $("file").value = "";
      await showDocuments(uid, refId);
      say("File uploaded successfully: " + file.name);
    } catch (error) {
      say("Upload failed (" + (error.code || "error") + "). Check the file and try again.", true);
    }
    $("upload").disabled = false;
  };
}

export { SERVICES, FEES, VAT_RATE, vatOf, totalOf } from "../shared/services.js";
