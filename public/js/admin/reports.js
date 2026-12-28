import { auth, db, getProfile } from "../firebase/app.js";
import { $ } from "../applicant/common.js";
import { collection, getDocs, query, where } from "https://www.gstatic.com/firebasejs/13.2.0/firebase-firestore.js";

const STATUSES = ["Submitted", "Under Review", "Information Required", "Resubmitted", "Approved", "Rejected", "Completed"];
let applications = [];

function section(title, counts) {
  const box = $("report").appendChild(document.createElement("div"));
  box.className = "box";
  box.appendChild(document.createElement("h2")).textContent = title;
  const max = Math.max(1, ...Object.values(counts));
  Object.entries(counts).forEach(function (c) {
    box.appendChild(document.createElement("div")).textContent = c[0] + ": " + c[1];
    const bar = box.appendChild(document.createElement("div"));
    bar.style.cssText = "height:8px;margin-bottom:8px;background:var(--teal);width:" + (c[1] / max * 100) + "%";
  });
  if (!Object.keys(counts).length) box.appendChild(document.createElement("p")).textContent = "No records.";
}

function count(list, key) {
  const result = {};
  list.forEach(function (item) { result[item[key]] = (result[item[key]] || 0) + 1; });
  return result;
}

async function all(source) {
  const snap = await getDocs(source);
  return snap.docs.map(function (d) { return d.data(); });
}

// Quotes each value and stops spreadsheet formulas from running
function safe(value) {
  let text = String(value || "");
  if (/^[=+\-@\t\r]/.test(text)) text = "'" + text;
  return '"' + text.replace(/"/g, '""') + '"';
}

$("csv").onclick = function () {
  const keys = ["referenceNo", "serviceType", "orgName", "vesselName", "status", "mmsiNumber"];
  const rows = [keys].concat(applications.map(function (a) { return keys.map(function (k) { return a[k]; }); }));
  const csv = "\ufeff" + rows.map(function (r) { return r.map(safe).join(","); }).join("\r\n");
  const link = document.createElement("a");
  link.href = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
  link.download = "applications.csv";
  link.click();
};

await auth.authStateReady();
const user = auth.currentUser;
const token = user ? await user.getIdTokenResult(true) : null;
const profile = user ? await getProfile(user.uid) : null;
const staff = token && (token.claims.role === "superadmin" || (profile && profile.status === "active" && ["admin", "officer"].includes(profile.role)));

if (!staff) {
  location.replace("/dashboard.html");
} else {
  try {
    applications = await all(query(collection(db, "applications"), where("status", "in", STATUSES)));
    const notes = await all(collection(db, "demandNotes"));
    section("Applications by status", count(applications, "status"));
    section("Demand Notes by status", count(notes, "status"));
    const paid = notes.filter(function (n) { return n.status === "Paid"; }).reduce(function (s, n) { return s + n.amount; }, 0);
    section("Simulated money (Taka, not real)", { Paid: paid, Outstanding: notes.reduce(function (s, n) { return s + n.amount; }, 0) - paid });
    section("Complaints by status", count(await all(collection(db, "complaints")), "status"));
    section("MMSI numbers allocated", { Total: (await all(collection(db, "mmsiAllocations"))).length });
    $("panel").hidden = false;
    $("msg").textContent = "";
  } catch (error) {
    $("msg").textContent = "Could not load (" + error.code + ").";
  }
}
