import { db } from "../firebase/app.js";
import { $, requireUser, button, SERVICES } from "./common.js";
import { collection, doc, getDocs, query, where, writeBatch, serverTimestamp } from "https://www.gstatic.com/firebasejs/13.2.0/firebase-firestore.js";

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
