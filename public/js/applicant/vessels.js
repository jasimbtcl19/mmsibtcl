// My Vessels (Phase C): vessel profile with IMO, Inmarsat-C serials (multiple), org link + verification status
import { db, getProfile } from "../firebase/app.js";
import { $, requireUser, button, showDocuments } from "./common.js";
import { getMyOrg } from "../shared/org.js";
import { notify } from "../shared/notify.js";
import { collection, doc, addDoc, updateDoc, getDocs, query, where, serverTimestamp } from "../vendor/firebase.js?v=3";

const FIELDS = ["vesselName", "orgName", "imo", "callSign", "registrationNo", "vesselType", "lengthM", "widthM"];
const EDITABLE = ["Pending Verification", "Information Required", "Rejected"];
const user = await requireUser();
const profile = await getProfile(user.uid).catch(function () { return null; });
const org = await getMyOrg(user.uid, profile).catch(function () { return null; });
let current = null, mes = [""];

function date(value) { return value && value.toDate ? value.toDate().toLocaleDateString("en-GB") : "-"; }
function fmsg(text, ok) { const m = $("form-msg"); m.textContent = text || ""; m.className = "msg" + (ok ? " ok" : ""); }

function drawMes() {
  const box = $("mes-list"); box.textContent = "";
  mes.forEach(function (v, i) {
    const row = document.createElement("div"); row.style.margin = "6px 0";
    const input = document.createElement("input");
    input.value = v; input.placeholder = "e.g. 4C123456"; input.maxLength = 40; input.style.maxWidth = "260px";
    input.oninput = function () { mes[i] = input.value; };
    row.appendChild(input);
    if (mes.length > 1) {
      const rm = document.createElement("button"); rm.type = "button"; rm.textContent = "Remove"; rm.style.marginLeft = "8px";
      rm.onclick = function () { mes.splice(i, 1); drawMes(); };
      row.appendChild(rm);
    }
    box.appendChild(row);
  });
}

$("add-mes").onclick = function () { mes.push(""); drawMes(); };

function open(vessel) {
  current = vessel;
  $("form").reset(); fmsg("");
  mes = vessel && Array.isArray(vessel.mesIds) && vessel.mesIds.length ? vessel.mesIds.slice() : [""];
  drawMes();
  if (vessel) FIELDS.forEach(function (f) { $(f).value = vessel[f] || ""; });
  else $( "orgName" ).value = (org && org.name) || (profile && profile.organisationName) || "";
  const editable = !vessel || EDITABLE.includes(vessel.status);
  $("form-title").textContent = vessel ? "Vessel details" : "Add New Vessel";
  $("info").textContent = vessel ? "Added: " + date(vessel.createdAt) + " | Status: " + vessel.status + (vessel.remarks ? " | Remarks: " + vessel.remarks : "") : "";
  const saveBtn = $("form").querySelector("button.primary");
  if (saveBtn) saveBtn.hidden = !editable;
  FIELDS.concat(["flag"]).forEach(function (f) { if ($(f)) $(f).disabled = !editable; });
  $("add-mes").hidden = !editable;
  $("form").hidden = false;
  $("vessel-docs").hidden = !vessel;
  if (vessel) showDocuments(user.uid, vessel.id);
  if (!editable) fmsg("This vessel is " + vessel.status + " — editing is locked. Contact BTCL if a correction is needed.", false);
}

async function load() {
  const snap = await getDocs(query(collection(db, "vessels"), where("ownerUid", "==", user.uid)));
  $("rows").textContent = "";
  snap.forEach(function (d) {
    const v = Object.assign({ id: d.id }, d.data());
    const row = $("rows").insertRow();
    [v.vesselName, v.imo || "-", v.callSign || "-", (v.mesIds || []).join(", ") || "-", v.status].forEach(function (t) { row.insertCell().textContent = t; });
    button(row.insertCell(), "Open", function () { open(v); });
  });
  if (snap.empty) $("rows").insertRow().insertCell().textContent = "No vessels yet.";
  $("panel").hidden = false;
  $("msg").textContent = "";
}

$("new").onclick = function () { open(null); };
$("close").onclick = function () { $("form").hidden = true; $("vessel-docs").hidden = true; };

$("form").onsubmit = async function (event) {
  event.preventDefault();
  const data = { updatedAt: serverTimestamp() };
  FIELDS.forEach(function (f) { data[f] = String($(f).value || "").trim(); });
  data.mesIds = mes.map(function (v) { return String(v || "").trim(); }).filter(Boolean);
  if (!data.vesselName || !data.orgName || !data.registrationNo) { fmsg("Fill the required (*) fields.", false); return; }
  const submit = event.submitter; if (submit) submit.disabled = true;
  try {
    if (current) {
      data.status = "Pending Verification";
      await updateDoc(doc(db, "vessels", current.id), data);
      await notify(db, user.uid, "Vessel resubmitted", "Vessel " + data.vesselName + " was updated and resubmitted for BTCL verification.", "/applicant/vessels.html", current.id);
    } else {
      Object.assign(data, {
        ownerUid: user.uid, flag: "Bangladesh", status: "Pending Verification", createdAt: serverTimestamp(),
        imo: data.imo || "", orgId: org ? org.id : "", mesIds: data.mesIds
      });
      const newV = await addDoc(collection(db, "vessels"), data);
      await notify(db, user.uid, "Vessel registration submitted", "Vessel " + data.vesselName + " was submitted for BTCL verification.", "/applicant/vessels.html", newV.id);
    }
    $("msg").textContent = "Vessel saved. Waiting for BTCL verification.";
    $("close").click();
    await load();
  } catch (error) {
    fmsg("Could not save (" + (error.code || error.message) + ").", false);
  }
  if (submit) submit.disabled = false;
};

try { await load(); } catch (e) { $("msg").textContent = "Could not load (" + (e.code || e.message) + ")."; }
