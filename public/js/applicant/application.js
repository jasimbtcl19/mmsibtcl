import { db } from "../firebase/app.js";
import { $, requireUser, button, SERVICES, FEES, vatOf, totalOf, saveDocument, removeDocument, documentUrl } from "./common.js";
import { buildTimeline, renderTimeline } from "../shared/timeline.js";
import { notify } from "../shared/notify.js";
import { collection, doc, getDoc, getDocs, addDoc, deleteDoc, query, where, writeBatch, serverTimestamp, increment } from "../vendor/firebase.js?v=3";

// [document text, mandatory]
const INTL = [
  ["MMSI Service Application Form", true],
  ["Signed MMSI Application", true],
  ["Certificate of Provisional Registry", true],
  ["Continuous Synopsis Record and or Bill of Sale/Transfer Agreement", false],
  ["Newspaper Advertisement regarding change of name", false],
  ["Safety Equipment Certificate (SEC), Safety Radio Certificate (SRC), and Safety Construction Certificate (SCC).", false],
  ["Updated Trade Licence, Income Tax Certificate/Attestation, TIN Certificate, BIN Certificate, and a copy of the applicant's National Identity Card", false],
  ["Call Sign Allocation/Renewal Certificate.", true],
  ["Duly completed and signed updated Inmarsat SARF.", true],
  ["UNDERTAKING CUM GUARANTEE, on BDT 300 non-judicial stamp", true],
  ["Supporting organizational documents (as applicable)", false, [
    "(a) For jointly owned entities/limited companies: Company Registration Certificate, Memorandum of Association and Articles of Association.",
    "(b) For autonomous/statutory bodies/government organizations: Statutory Order, Act or Ordinance establishing the organization.",
    "(c) For projects: Approval letter from the project implementing office/organization."
  ]],
  ["Updated NOC of Due", false]
];
const LOCAL = INTL.filter(function (d, i) { return i !== 8; });
const DEACT = [
  ["Certificate confirming payment of all outstanding dues to BTCL against the relevant MS/MES, including adjustment of the security deposit, issued by the relevant BTCL Billing Section.", true],
  ["Certificate issued by the relevant authority regarding the sale/scrapping of the MS/MES, where applicable.", false],
  ["Continuous Synopsis Record issued by the relevant authority.", true],
  ["Certificate regarding cancellation of MS/MES registration issued by the relevant authority.", true]
];
const OTHER = [["Supporting document. The required list is to be confirmed by BTCL.", false]];
const OWNERSHIP = [
  ["Updated Certificate of Registry.", true],
  ["Continuous Synopsis Record.", false],
  ["Bill of Sale/Transfer Agreement.", true],
  ["Newspaper Advertisement Regarding Ownership Change", false],
  ["Safety Equipment Certificate (SEC), Safety Radio Certificate (SRC) and Safety Construction Certificate (SCC).", false],
  ["New Customer's Company Documents (MOA, AOA, Trade Licence, Income Tax Certificate/Attestation, TIN and BIN)", false],
  ["Updated and Signed Inmarsat SARF", true],
  ["Updated Undertaking Cum Guarantee (Tk. 300 Non-Judicial Stamp)", true],
  ["BTCL MMSI Outstanding Dues Clearance Certificate", true]
];
const NAMECHANGE = [
  ["Approval Letter for Vessel Name Change", true],
  ["Updated Certificate of Registry with New Vessel Name", true],
  ["Newspaper Advertisement Regarding Vessel Name Change", false],
  ["Previous MMSI Allocation Letter", false],
  ["BTCL MMSI Outstanding Dues Clearance Certificate", true]
];
const OTHERINFO = [["Updated and Signed Inmarsat SARF", true], ["BTCL MMSI Outstanding Dues Clearance Certificate", true]];
const IMN = [["Properly Completed and Signed Inmarsat SARF", true], ["BTCL MMSI Outstanding Dues Clearance Certificate", true]];
const DOCS = { intl: INTL, local1: LOCAL, local2: LOCAL, mmsideact: DEACT, termdeact: DEACT, ownership: OWNERSHIP, namechange: NAMECHANGE, otherinfo: OTHERINFO, imn: IMN };
// Application fee, allocation fee, security deposit, handling charge
const TARIFF = {
  intl: ["5,000 BDT", "30,000 BDT", "100,000 BDT", "25% of Satellite Invoice"],
  local1: ["4,000 BDT", "20,000 BDT", "0 BDT", "0 BDT"],
  local2: ["2,000 BDT", "5,000 BDT", "0 BDT", "0 BDT"]
};
const FIELDS = ["serviceType", "orgName", "orgType", "vesselId", "terminalInfo", "notes"];
const params = new URLSearchParams(location.search);
const user = await requireUser();
const ref = params.get("id") ? doc(db, "applications", params.get("id")) : doc(collection(db, "applications"));
let current = null;
let files = {};
let changed = false;
let rowMsg = {};
let rowOk = {};
let remarks = {};

function el(parent, tag, text) {
  const node = document.createElement(tag);
  node.textContent = text || "";
  parent.appendChild(node);
  return node;
}
function list() { return DOCS[$("serviceType").value] || OTHER; }
function editable() { return !current || current.status === "Draft" || current.status === "Information Required"; }

function drawService() {
  const type = $("serviceType").value;
  const deact = type.endsWith("deact");
  $("terminal-label").hidden = !deact && type !== "imn";
  $("terminalInfo").required = deact;
  $("notes").required = deact;
  $("notes-label").textContent = deact ? "Reason for deactivation" : "Remarks (optional)";
  $("fees").textContent = "";
  const table = el($("fees"), "table");
  table.className = "tariff";
  const f = FEES[type];
  const money = function (n) { return n.toLocaleString("en-US") + " BDT"; };
  const rows = f
    ? [
        ["Application Processing Fee", money(f.application)],
        ["MMSI Number Allocation Fee (MMSIAF)", money(f.allocation)],
        ["VAT (15% on application + allocation fee only)", money(vatOf(f))],
        ["Security Deposit (Per Terminal) — no VAT", money(f.deposit)]
      ].concat([["Total payable in Demand Note", money(totalOf(f))]])
    : [["Fee", "To be confirmed by BTCL"]];
  rows.forEach(function (r) {
    const tr = el(table, "tr");
    el(tr, "th", r[0]);
    el(tr, "td", r[1]);
  });
}

async function preview(item) {
  const url = URL.createObjectURL(await (await fetch(item.data)).blob());
  $("preview-body").textContent = "";
  const view = el($("preview-body"), item.contentType === "application/pdf" ? "iframe" : "img");
  view.src = url;
  view.title = view.alt = item.name;
  const download = el($("preview-body"), "a", "Download " + item.name);
  download.href = url;
  download.download = item.name;
  $("preview").showModal();
}

async function upload(sl, file, input) {
  rowMsg[sl] = "";
  rowOk[sl] = false;
  const y = scrollY;
  const reason = !["application/pdf", "image/jpeg", "image/png"].includes(file.type)
    ? "Wrong file type (" + (file.type || "unknown") + "). Use PDF, JPG or PNG."
    : file.size > 300 * 1024
      ? "File is too large (" + Math.round(file.size / 1024) + " KB). Maximum is 300 KB."
      : "";
  if (reason) {
    rowMsg[sl] = reason;
    $("msg").textContent = "Document SL " + sl + ": " + reason;
    if (input) input.value = "";
    drawDocs();
    scrollTo(0, y);
    return;
  }
  if (!current && !(await write("Draft"))) return;
  const old = files[sl];
  $("msg").textContent = "Uploading document SL " + sl + "…";
  try {
    await saveDocument(user.uid, ref.id, { slot: sl, name: ("SL " + sl + " - " + file.name).slice(0, 150) }, file);
    if (old) await removeDocument(old);
    rowMsg[sl] = "Attached done.";
    rowOk[sl] = true;
    await loadFiles();
    $("msg").textContent = "Attached done.";
  } catch (error) {
    rowMsg[sl] = "Upload failed (" + (error.code || "error") + "). Check the file and try again.";
    $("msg").textContent = "Document SL " + sl + ": upload failed (" + error.code + ").";
    drawDocs();
  }
  scrollTo(0, y);
}

// One document upload + status + remarks block (used for normal rows and for (a)/(b)/(c) sub rows)
function docBlock(cell, remCell, key, item, must) {
  const status = el(cell, "div", item ? "✓ Documents Attached" : (must ? "✗ Not attached yet" : "Not attached (optional)"));
  status.className = "doc-status " + (item ? "ok" : must ? "missing" : "optional");
  if (item) {
    el(cell, "div", item.name).className = "small";
    button(cell, "Preview", function () { preview(item); });
    button(cell, "Download", function () {
      const a = document.createElement("a");
      a.href = item.data;
      a.download = item.name;
      document.body.appendChild(a);
      a.click();
      a.remove();
    });
  }
  if (editable()) {
    const rem = el(remCell, "input");
    rem.type = "text";
    rem.className = "rem";
    rem.maxLength = 200;
    rem.placeholder = "e.g. Not applicable";
    rem.value = remarks[key] || "";
    rem.setAttribute("aria-label", "Remarks for document SL " + key);
    rem.onchange = async function () {
      remarks[key] = rem.value.trim();
      if (await write(current ? current.status : "Draft")) $("msg").textContent = "Remarks saved for SL " + key + ".";
    };
  } else {
    el(remCell, "div", remarks[key] || "-");
  }
  if (!editable()) return;
  const input = el(cell, "input");
  input.type = "file";
  input.accept = ".pdf,.jpg,.jpeg,.png";
  input.setAttribute("aria-label", (item ? "Replace" : "Upload") + " document " + key);
  input.onchange = function () { if (input.files[0]) upload(key, input.files[0], input); };
  if (item) button(cell, "Remove", async function () {
    if (!confirm("Remove " + item.name + "?")) return;
    await removeDocument(item);
    await loadFiles();
  });
  if (rowMsg[key]) {
    const m = el(cell, "div", rowMsg[key]);
    m.className = "doc-msg " + (rowOk[key] ? "ok" : "error");
    m.setAttribute("role", rowOk[key] ? "status" : "alert");
  }
}

function drawDocs() {
  $("doc-rows").textContent = "";
  $("review-box").hidden = true;
  list().forEach(function (d, i) {
    const sl = String(i + 1);
    if (d[2]) {
      // SL 11: (a), (b), (c) are three real table rows sharing one SL cell
      d[2].forEach(function (sub, j) {
        const tr = el($("doc-rows"), "tr");
        if (j === 0) {
          const slTd = el(tr, "td", sl);
          slTd.rowSpan = d[2].length;
          slTd.className = "sl-cell";
        }
        el(tr, "td", sub).className = "doc-text";
        const cell = el(tr, "td");
        const remCell = el(tr, "td");
        const key = sl + "abc"[j];
        docBlock(cell, remCell, key, files[key], false);
      });
      return;
    }
    const tr = el($("doc-rows"), "tr");
    el(tr, "td", sl).className = "sl-cell";
    el(tr, "td", d[0]).className = "doc-text";
    const cell = el(tr, "td");
    const remCell = el(tr, "td");
    docBlock(cell, remCell, sl, files[sl], d[1]);
  });
}

async function loadFiles() {
  const snap = await getDocs(query(collection(db, "documents"), where("ownerUid", "==", user.uid), where("refId", "==", ref.id)));
  files = {};
  snap.forEach(function (d) { files[d.data().slot] = Object.assign({ id: d.id }, d.data()); });
  drawDocs();
}

async function refresh() {
  current = (await getDoc(ref)).data();
  remarks = Object.assign({}, current.docRemarks || {});
  FIELDS.forEach(function (f) { $(f).value = current[f] || ""; $(f).disabled = !editable(); });
  // The service is fixed once documents belong to it
  $("serviceType").disabled = true;
  $("save").hidden = $("review").hidden = !editable();
  $("state").textContent = "Reference: " + current.referenceNo + " | Status: " + current.status +
    (current.mmsiNumber ? " | MMSI: " + current.mmsiNumber : "") + (current.reviewNote ? " | BTCL message: " + current.reviewNote : "");
  drawService();
  await loadFiles();
  const snap = await getDocs(collection(ref, "history"));
  const history = snap.docs.map(function (d) { return d.data(); });
  const dnSnap = await getDoc(doc(db, "demandNotes", ref.id)).catch(function () { return null; });
  const dn = dnSnap && dnSnap.exists() ? dnSnap.data() : null;
  let alloc = null;
  if (current.mmsiNumber) {
    const al = await getDoc(doc(db, "mmsiAllocations", current.mmsiNumber)).catch(function () { return null; });
    if (al && al.exists()) alloc = al.data();
  }
  renderTimeline($("history"), buildTimeline(current, dn, alloc, history));
}

async function write(status) {
  const vessel = $("vesselId");
  if (!vessel.value) { $("msg").textContent = "Choose a vessel first."; scrollTo(0, 0); return false; }
  const data = { status: status, vesselName: vessel.selectedOptions[0].textContent, updatedAt: serverTimestamp() };
  FIELDS.forEach(function (f) { data[f] = $(f).value.trim(); });
  data.docRemarks = remarks;
  if (status === "Submitted") data.submittedAt = serverTimestamp();
  if (!current) Object.assign(data, { ownerUid: user.uid, createdAt: serverTimestamp(), referenceNo: "APP-" + new Date().getFullYear() + "-" + ref.id.slice(0, 8).toUpperCase() });
  const y = scrollY;
  try {
    const batch = writeBatch(db);
    batch.set(ref, data, { merge: true });
    // One counter per user, checked by the Firestore rules (max 30 applications)
    if (!current) batch.set(doc(db, "applicationCounts", user.uid), { count: increment(1), updatedAt: serverTimestamp() }, { merge: true });
    if (!current || current.status !== status) batch.set(doc(collection(ref, "history")), { status: status, actorUid: user.uid, at: serverTimestamp() });
    await batch.commit();
    if (status === "Submitted" || status === "Resubmitted") notify(db, user.uid, "Application submitted", "Your application " + ((current && current.referenceNo) || data.referenceNo || "") + " was " + status.toLowerCase() + " successfully.", "applicant/applications.html", ref.id);
    changed = false;
    history.replaceState(null, "", "/application.html?id=" + ref.id);
    await refresh();
    scrollTo(0, y);
    return true;
  } catch (error) {
    $("msg").textContent = "Could not save (" + error.code + ").";
    return false;
  }
}

// Shows everything once more before the final submission
function review() {
  if (!$("form").reportValidity()) return;
  const missing = list().map(function (d, i) { return d[1] && !files[i + 1] && !(remarks[i + 1] && remarks[i + 1].trim()) ? i + 1 : null; }).filter(Boolean);
  if (missing.length) { $("msg").textContent = "Upload the mandatory documents, SL " + missing.join(", ") + ", or write a remark (e.g. Not applicable) for them."; scrollTo(0, 0); return; }
  const box = $("review-box");
  box.textContent = "";
  box.hidden = false;
  el(box, "h2", "Review your application");
  [["Service", SERVICES[$("serviceType").value]], ["Organization", $("orgName").value + " (" + $("orgType").value + ")"], ["Vessel", $("vesselId").selectedOptions[0].textContent],
   ["MMSI / IMN / terminal", $("terminalInfo").value || "-"], ["Reason / remarks", $("notes").value || "-"], ["Documents uploaded", Object.keys(files).length + " of " + list().length]]
    .forEach(function (r) { el(box, "p", r[0] + ": " + r[1]); });
  button(box, "Confirm and Submit", async function () {
    await user.reload();
    if (!user.emailVerified) { $("msg").textContent = "Verify your email before submitting (see Dashboard)."; scrollTo(0, 0); return; }
    await user.getIdToken(true);
    if (await write(current && current.status === "Information Required" ? "Resubmitted" : "Submitted")) {
      $("msg").textContent = "Application submitted.";
      scrollTo(0, 0);
    }
  });
  box.scrollIntoView();
}

$("form").onsubmit = function (event) { event.preventDefault(); };
$("form").oninput = function () { changed = true; $("review-box").hidden = true; };
$("serviceType").onchange = function () { drawService(); drawDocs(); };
$("save").onclick = async function () {
  if (await write(current ? current.status : "Draft")) $("msg").textContent = "Draft saved.";
  scrollTo(0, 0);
};
$("review").onclick = review;
$("close-preview").onclick = function () { $("preview").close(); };
$("cancel").onclick = function () {
  if (!changed || confirm("Leave without saving your changes?")) location.href = "/applicant/applications.html";
};

try {
  Object.entries(SERVICES).forEach(function (s) { $("serviceType").add(new Option(s[1], s[0])); });
  if (SERVICES[params.get("service")]) $("serviceType").value = params.get("service");
  $("vesselId").add(new Option("Select a vessel", ""));
  const vessels = await getDocs(query(collection(db, "vessels"), where("ownerUid", "==", user.uid)));
  vessels.forEach(function (d) { $("vesselId").add(new Option(d.data().vesselName, d.id)); });
  if (params.get("id")) {
    await refresh();
  } else {
    const profile = await getDoc(doc(db, "applicants", user.uid));
    if (profile.exists()) $("orgName").value = profile.data().organisationName;
    drawService();
    drawDocs();
  }
  $("panel").hidden = false;
  $("msg").textContent = vessels.empty ? "Add a vessel before applying." : "";
} catch (error) {
  console.error(error);
  $("msg").textContent = "Could not load. Check the Firestore rules.";
}
