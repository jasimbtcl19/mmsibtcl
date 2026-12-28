import { db } from "../firebase/app.js";
import { $, requireUser, showDocuments, SERVICES } from "./common.js";
import { collection, doc, getDoc, getDocs, query, where, writeBatch, serverTimestamp } from "https://www.gstatic.com/firebasejs/13.2.0/firebase-firestore.js";

const FIELDS = ["serviceType", "orgName", "orgType", "vesselId", "notes"];
const params = new URLSearchParams(location.search);
const user = await requireUser();
let id = params.get("id");
// The ID is fixed once, so a double click cannot create two applications
const ref = id ? doc(db, "applications", id) : doc(collection(db, "applications"));
let current = null;
let changed = false;

async function showHistory() {
  const snap = await getDocs(collection(ref, "history"));
  const items = snap.docs.map(function (d) { return d.data(); }).sort(function (a, b) { return a.at.seconds - b.at.seconds; });
  $("history").textContent = "";
  items.forEach(function (h) {
    const li = document.createElement("li");
    li.textContent = h.status + " - " + h.at.toDate().toLocaleString("en-GB");
    $("history").appendChild(li);
  });
}

async function refresh() {
  const snap = await getDoc(ref);
  current = snap.data();
  id = ref.id;
  const returned = current.status === "Information Required";
  const locked = current.status !== "Draft" && !returned;
  FIELDS.forEach(function (f) { $(f).value = current[f]; $(f).disabled = locked; });
  $("save").hidden = $("submit").hidden = $("doc-tools").hidden = locked;
  $("state").textContent = "Reference: " + current.referenceNo + " | Status: " + current.status + (current.mmsiNumber ? " | MMSI: " + current.mmsiNumber : "") + (current.reviewNote ? " | BTCL message: " + current.reviewNote : "");
  await showDocuments(user.uid, id, locked);
  $("upload").disabled = false;
  await showHistory();
}

async function write(status) {
  const vessel = $("vesselId");
  if (!vessel.value) { $("msg").textContent = "Choose a vessel first."; return; }
  if (status === "Submitted" || status === "Resubmitted") {
    if (!$("form").reportValidity()) return;
    await user.reload();
    if (!user.emailVerified) { $("msg").textContent = "Verify your email before submitting (see Dashboard)."; return; }
    if (!confirm("Submit? You cannot edit it afterwards.")) return;
    await user.getIdToken(true);
  }
  const data = { status: status, vesselName: vessel.selectedOptions[0].textContent, updatedAt: serverTimestamp() };
  FIELDS.forEach(function (f) { data[f] = $(f).value.trim(); });
  if (status === "Submitted") data.submittedAt = serverTimestamp();
  if (!current) Object.assign(data, { ownerUid: user.uid, createdAt: serverTimestamp(), referenceNo: "APP-" + new Date().getFullYear() + "-" + ref.id.slice(0, 8).toUpperCase() });
  $("save").disabled = $("submit").disabled = true;
  try {
    const batch = writeBatch(db);
    batch.set(ref, data, { merge: true });
    if (!current || current.status !== status) batch.set(doc(collection(ref, "history")), { status: status, actorUid: user.uid, at: serverTimestamp() });
    await batch.commit();
    changed = false;
    history.replaceState(null, "", "/application.html?id=" + ref.id);
    await refresh();
    $("msg").textContent = status.endsWith("ubmitted") ? "Application submitted." : "Saved.";
    scrollTo(0, 0);
  } catch (error) {
    $("msg").textContent = "Could not save (" + error.code + ").";
  }
  $("save").disabled = $("submit").disabled = false;
}

$("form").onsubmit = function (event) { event.preventDefault(); };
$("form").oninput = function () { changed = true; };
function returned() { return current && current.status === "Information Required"; }
$("save").onclick = function () { write(returned() ? "Information Required" : "Draft"); };
$("submit").onclick = function () { write(returned() ? "Resubmitted" : "Submitted"); };
$("cancel").onclick = function () {
  if (!changed || confirm("Leave without saving your changes?")) location.href = "/applicant/applications.html";
};

try {
  Object.entries(SERVICES).forEach(function (s) { $("serviceType").add(new Option(s[1], s[0])); });
  if (SERVICES[params.get("service")]) $("serviceType").value = params.get("service");
  $("vesselId").add(new Option("Select a vessel", ""));
  const vessels = await getDocs(query(collection(db, "vessels"), where("ownerUid", "==", user.uid)));
  vessels.forEach(function (d) { $("vesselId").add(new Option(d.data().vesselName, d.id)); });
  if (id) {
    await refresh();
  } else {
    const profile = await getDoc(doc(db, "applicants", user.uid));
    if (profile.exists()) $("orgName").value = profile.data().organisationName;
  }
  $("panel").hidden = false;
  $("msg").textContent = vessels.empty ? "Add a vessel before applying." : "";
} catch (error) {
  $("msg").textContent = "Could not load. Check the Firestore rules.";
}
