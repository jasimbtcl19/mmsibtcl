import { db } from "../firebase/app.js";
import { $, requireUser, button, SERVICES } from "./common.js";
import { collection, doc, getDocs, query, where, writeBatch, serverTimestamp } from "../vendor/firebase.js?v=3";

const user = await requireUser();
let items = [];

function draw() {
  $("rows").textContent = "";
  items.filter(function (a) { return !$("filter").value || a.status === $("filter").value; }).forEach(function (a) {
    const row = $("rows").insertRow();
    [a.referenceNo, SERVICES[a.serviceType], a.vesselName, a.status, a.updatedAt.toDate().toLocaleDateString("en-GB")]
      .forEach(function (t) { row.insertCell().textContent = t; });
    const actions = row.insertCell();
    button(actions, a.status === "Draft" || a.status === "Information Required" ? "Edit" : "View", function () { location.href = "/application.html?id=" + a.id; });
    if (a.status === "Draft") button(actions, "Cancel draft", async function () {
      if (!confirm("Cancel " + a.referenceNo + "? This cannot be undone.")) return;
      try {
        const ref = doc(db, "applications", a.id);
        const batch = writeBatch(db);
        batch.update(ref, { status: "Cancelled", updatedAt: serverTimestamp() });
        batch.set(doc(collection(ref, "history")), { status: "Cancelled", actorUid: user.uid, at: serverTimestamp() });
        await batch.commit();
        await load();
      } catch (error) {
        $("msg").textContent = "Could not cancel (" + error.code + ").";
      }
    });
  });
  if (!$("rows").rows.length) $("rows").insertRow().insertCell().textContent = "No applications.";
}

async function load() {
  const snap = await getDocs(query(collection(db, "applications"), where("ownerUid", "==", user.uid)));
  items = snap.docs.map(function (d) { return Object.assign({ id: d.id }, d.data()); })
    .sort(function (a, b) { return b.updatedAt.seconds - a.updatedAt.seconds; });
  draw();
}

$("filter").onchange = draw;
try {
  await load();
  $("panel").hidden = false;
  $("msg").textContent = "";
} catch (error) {
  $("msg").textContent = "Could not load. Check the Firestore rules.";
}

// Export the visible list (respects the status filter) as CSV
function csvCell(v) { const s2 = String(v == null ? "" : v); return /[",\n]/.test(s2) ? '"' + s2.replace(/"/g, '""') + '"' : s2; }
$("csvbtn").onclick = function () {
  const rows = items.filter(function (a) { return !$("filter").value || a.status === $("filter").value; });
  if (!rows.length) { $("msg").textContent = "No applications to export."; return; }
  const cols = ["Reference", "Service", "Vessel", "Status", "Updated", "Application ID", "Link"];
  const lines = [cols].concat(rows.map(function (a) {
    return [a.referenceNo, SERVICES[a.serviceType] || a.serviceType, a.vesselName || "", a.status,
      a.updatedAt && a.updatedAt.toDate ? a.updatedAt.toDate().toLocaleDateString("en-GB") : "",
      a.id, "https://mmsibtcl.web.app/appdoc?id=" + a.id];
  })).map(function (r) { return r.map(csvCell).join(","); });
  const url = URL.createObjectURL(new Blob(["\ufeff" + lines.join("\r\n")], { type: "text/csv;charset=utf-8" }));
  const link = document.createElement("a"); link.href = url; link.download = "my-applications.csv"; document.body.appendChild(link); link.click(); link.remove();
  setTimeout(function () { URL.revokeObjectURL(url); }, 1500);
  $("msg").textContent = rows.length + " application(s) exported.";
};
