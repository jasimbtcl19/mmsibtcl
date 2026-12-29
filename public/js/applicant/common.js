// Shared by the applicant pages: login check, side menu and documents
import { auth, db, getProfile } from "../firebase/app.js";
import { collection, addDoc, getDocs, deleteDoc, doc, query, where, serverTimestamp } from "https://www.gstatic.com/firebasejs/13.2.0/firebase-firestore.js";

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

// refId is "profile" or a vessel ID
export async function showDocuments(uid, refId, readOnly) {
  const list = $("docs");
  list.textContent = "";
  const snap = await getDocs(query(collection(db, "documents"), where("ownerUid", "==", uid), where("refId", "==", refId)));
  snap.forEach(function (d) {
    const item = d.data();
    const li = document.createElement("li");
    const link = document.createElement("a");
    link.href = item.data;
    link.download = item.name;
    link.textContent = item.name;
    li.appendChild(link);
    if (!readOnly) button(li, "Remove", async function () {
      if (!confirm("Remove " + item.name + "?")) return;
      await deleteDoc(doc(db, "documents", d.id));
      await showDocuments(uid, refId, readOnly);
    });
    list.appendChild(li);
  });
  $("upload").onclick = async function () {
    const file = $("file").files[0];
    if (!file) { $("msg").textContent = "Choose a file first."; return; }
    if (!TYPES.includes(file.type) || file.size > 500 * 1024) { $("msg").textContent = "Only PDF, JPG or PNG up to 500 KB."; return; }
    $("upload").disabled = true;
    $("msg").textContent = "Uploading…";
    try {
      await addDoc(collection(db, "documents"), {
        ownerUid: uid, refId: refId, name: file.name.slice(0, 150), contentType: file.type,
        size: file.size, data: await readFile(file), createdAt: serverTimestamp()
      });
      $("file").value = "";
      $("msg").textContent = "File uploaded.";
      await showDocuments(uid, refId);
    } catch (error) {
      $("msg").textContent = "Upload failed (" + error.code + ").";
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
