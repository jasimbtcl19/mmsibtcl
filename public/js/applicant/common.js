// Shared by the applicant pages: login check, side menu and documents
import { auth, db, getProfile } from "../firebase/app.js";
import { collection, addDoc, getDocs, deleteDoc, doc, writeBatch, query, where, serverTimestamp, increment } from "https://www.gstatic.com/firebasejs/13.2.0/firebase-firestore.js";

export const $ = function (id) { return document.getElementById(id); };

(/^\/(super)?admin\//.test(location.pathname)
  ? [["dashboard.html", "Dashboard"], ["admin/applications.html", "Review Applications"], ["admin/complaints.html", "Complaints"], ["admin/reports.html", "Reports"]]
  : [["dashboard.html", "Dashboard"], ["applicant/profile.html", "My Profile"], ["applicant/vessels.html", "My Vessels"],
 ["applicant/applications.html", "My Applications"], ["applicant/complaints.html", "Complaints"], ["services.html", "New Application"]]).forEach(function (item) {
  const a = document.createElement("a");
  a.href = item[0];
  a.textContent = item[1];
  if (location.pathname.includes(item[0].replace(".html", ""))) a.setAttribute("aria-current", "page");
  $("side").appendChild(a);
});

export async function requireUser() {
  await auth.authStateReady();
  const user = auth.currentUser;
  const profile = user ? await getProfile(user.uid) : null;
  if (!profile || profile.status !== "active") {
    location.replace("/login.html");
    return new Promise(function () {});
  }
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

export const SERVICES = {
  intl: "MMSI - International Communication",
  local1: "MMSI - Local Communication-1",
  local2: "MMSI - Local Communication-2",
  inmarsat: "Inmarsat Number Allocation",
  ownership: "Vessel Ownership Change",
  namechange: "Vessel Name Change",
  imn: "Additional IMN Allotment",
  otherinfo: "Other Relevant Information Change",
  mmsideact: "MMSI Deactivation",
  termdeact: "Terminal/IMN Deactivation"
};

// Fee breakdown in BDT. 15% VAT applies ONLY to the application processing fee
// and the MMSI number allocation fee (MMSIAF) — never to the security deposit.
export const FEES = {
  intl: { application: 5000, allocation: 30000, deposit: 100000, handling: "25% of Satellite Invoice" },
  local1: { application: 4000, allocation: 20000, deposit: 0 },
  local2: { application: 2000, allocation: 5000, deposit: 0 },
  inmarsat: { application: 0, allocation: 0, deposit: 100000 }
};
export const VAT_RATE = 0.15;
export function vatOf(f) { return Math.round((f.application + f.allocation) * VAT_RATE); }
export function totalOf(f) { return f.application + f.allocation + vatOf(f) + f.deposit; }
