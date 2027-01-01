import { auth, db, getProfile } from "../firebase/app.js";
import { $ } from "../applicant/common.js";
import { collection, getDocs, query, where } from "../vendor/firebase.js?v=3";
import { statCard, barList } from "../shared/dash.js";

const STATUSES = ["Submitted", "Under Review", "Information Required", "Resubmitted", "Approved", "Rejected", "Completed"];
let applications = [];

function section(title, counts) {
  const box = $("report").appendChild(document.createElement("div"));
  box.className = "box";
  box.appendChild(document.createElement("h2")).textContent = title;
  const rows = Object.entries(counts).map(function (c) { return { label: String(c[0]), count: Number(c[1]) || 0 }; });
  if (rows.length) barList(box, rows);
  else box.appendChild(document.createElement("p")).textContent = "No records.";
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
    const complaintsList = await all(collection(db, "complaints"));
    const allocsCount = (await all(collection(db, "mmsiAllocations"))).length;
    const paidNotes = notes.filter(function (n) { return n.status === "Paid"; });
    const paidSum = paidNotes.reduce(function (s2, n) { return s2 + (Number(n.amount) || 0); }, 0);
    const pendingSum = notes.reduce(function (s2, n) { return s2 + (Number(n.amount) || 0); }, 0) - paidSum;
    const tiles = document.createElement("div"); tiles.className = "stat-grid";
    [
      { icon: "\uD83D\uDCC4", label: "Applications", value: String(applications.length), sub: "in the reporting list", tone: "blue" },
      { icon: "\uD83E\uDDFE", label: "Demand notes", value: String(notes.size), sub: paidNotes.length + " paid", tone: "purple" },
      { icon: "\u2705", label: "Collected (simulated)", value: Math.round(paidSum).toLocaleString("en-US") + " BDT", sub: "pending " + Math.round(pendingSum).toLocaleString("en-US") + " BDT", tone: "green" },
      { icon: "\uD83D\uDCE1", label: "MMSI allocated", value: String(allocsCount), sub: "numbers in the register", tone: "orange" },
      { icon: "\uD83D\uDCAC", label: "Complaints", value: String(complaintsList.length), sub: "all time", tone: "red" }
    ].forEach(function (o) { tiles.appendChild(statCard(o)); });
    $("report").appendChild(tiles);
    section("Applications by status", count(applications, "status"));
    section("Demand Notes by status", count(notes, "status"));
    const paid = notes.filter(function (n) { return n.status === "Paid"; }).reduce(function (s, n) { return s + n.amount; }, 0);
    section("Simulated money (Taka, not real)", { Paid: paid, Outstanding: notes.reduce(function (s, n) { return s + n.amount; }, 0) - paid });
    section("Complaints by status", count(complaintsList, "status"));
    section("MMSI numbers allocated", { Total: allocsCount });
    $("panel").hidden = false;
    $("msg").textContent = "";
  } catch (error) {
    $("msg").textContent = "Could not load (" + error.code + ").";
  }
}
