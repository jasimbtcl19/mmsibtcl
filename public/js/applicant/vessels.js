import { db } from "../firebase/app.js";
import { $, requireUser, button, showDocuments } from "./common.js";
import { collection, doc, addDoc, updateDoc, getDocs, query, where, serverTimestamp } from "https://www.gstatic.com/firebasejs/13.2.0/firebase-firestore.js";

const FIELDS = ["vesselName", "vesselType", "callSign", "registrationNo", "lengthM", "widthM"];
const user = await requireUser();
let current = null;

function date(value) {
  return value ? value.toDate().toLocaleDateString("en-GB") : "-";
}

function open(vessel) {
  current = vessel;
  $("form").reset();
  if (vessel) FIELDS.forEach(function (f) { $(f).value = vessel[f]; });
  $("form-title").textContent = vessel ? "Vessel details" : "Add New Vessel";
  $("info").textContent = vessel ? "Added: " + date(vessel.createdAt) + " | Last changed: " + date(vessel.updatedAt) : "";
  $("form").hidden = false;
  $("vessel-docs").hidden = !vessel;
  if (vessel) showDocuments(user.uid, vessel.id);
}

async function load() {
  const snap = await getDocs(query(collection(db, "vessels"), where("ownerUid", "==", user.uid)));
  $("rows").textContent = "";
  snap.forEach(function (d) {
    const v = Object.assign({ id: d.id }, d.data());
    const row = $("rows").insertRow();
    [v.vesselName, v.callSign || "-", v.status].forEach(function (t) { row.insertCell().textContent = t; });
    button(row.insertCell(), "Open", function () { open(v); });
  });
  if (snap.empty) $("rows").insertRow().insertCell().textContent = "No vessels yet.";
}

$("new").onclick = function () { open(null); };
$("close").onclick = function () { $("form").hidden = true; $("vessel-docs").hidden = true; };

$("form").onsubmit = async function (event) {
  event.preventDefault();
  const data = { updatedAt: serverTimestamp() };
  FIELDS.forEach(function (f) { data[f] = $(f).value.trim(); });
  const submit = event.submitter;
  submit.disabled = true;
  try {
    if (current) {
      await updateDoc(doc(db, "vessels", current.id), data);
    } else {
      Object.assign(data, { ownerUid: user.uid, flag: "Bangladesh", status: "Pending Verification", createdAt: serverTimestamp() });
      await addDoc(collection(db, "vessels"), data);
    }
    $("msg").textContent = "Vessel saved.";
    $("close").click();
    await load();
  } catch (error) {
    $("msg").textContent = "Could not save (" + error.code + ").";
  }
  submit.disabled = false;
};

try {
  await load();
  $("panel").hidden = false;
  $("msg").textContent = "";
} catch (error) {
  $("msg").textContent = "Could not load. Check the Firestore rules.";
}
