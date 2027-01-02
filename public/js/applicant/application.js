import { db, getProfile } from "../firebase/app.js";
import { $, requireUser, button, SERVICES, FEES, vatOf, totalOf, saveDocument, removeDocument, documentUrl } from "./common.js";
import { buildTimeline, renderTimeline } from "../shared/timeline.js";
import { docsFor } from "../shared/services.js";
import { getMyOrg } from "../shared/org.js";
import { notify } from "../shared/notify.js";
import { collection, doc, getDoc, getDocs, addDoc, deleteDoc, query, where, writeBatch, serverTimestamp, increment } from "../vendor/firebase.js?v=3";

// [document text, mandatory]
// Application fee, allocation fee, security deposit, handling charge
const TARIFF = {
  intl: ["5,000 BDT", "30,000 BDT", "100,000 BDT", "25% of Satellite Invoice"],
  local1: ["4,000 BDT", "20,000 BDT", "0 BDT", "0 BDT"],
  local2: ["2,000 BDT", "5,000 BDT", "0 BDT", "0 BDT"]
};
const FIELDS = ["serviceType", "orgName", "orgType", "addr", "contactName", "designation", "phone", "mobile", "email", "vesselId", "terminalInfo", "notes", "stationType", "subclass", "callSign", "imo", "grt", "psa", "imnCount", "declName", "declDesig", "declDate"];
let orgRec = null, priorDocs = [], labelByKey = {}, vesselCache = null;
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
function list() { return docsFor($("serviceType").value); }
function editable() { return !current || current.status === "Draft" || current.status === "Information Required"; }

function drawService() {
  const type = $("serviceType").value;
  const deact = type.endsWith("deact");
  const kind = deact ? "deact" : ["ownership", "namechange", "otherinfo", "imn"].includes(type) ? "vas" : "mmsi";
  const mmsi = kind === "mmsi", vas = kind === "vas";
  function need(id, on, req) { const n = $(id); if (!n) return; n.hidden = !on; const inp = n.tagName === "LABEL" ? n.querySelector("input,select") : n; if (inp) inp.required = !!(on && req); }
  need("stationType-label", mmsi, true); need("subclass-label", mmsi, false); need("grt-label", mmsi, false);
  need("psa-label", mmsi, true); need("imnCount-label", mmsi, true); need("purpose-wrap", mmsi, false);
  need("terminal-label", deact || mmsi || type === "imn", deact);
  $("notes").required = deact || vas;
  $("notes-label").textContent = deact ? "Reason for deactivation *" : vas ? "Details of the requested change *" : "Remarks (optional)";
  $("contactType").value = type === "intl" ? "International" : type === "local1" ? "Domestic-1" : type === "local2" ? "Domestic-2" : type === "inmarsat" ? "Inmarsat terminal" : "Not applicable";
  if (!$("declDate").value) $("declDate").value = todayStr();
  $("fees").textContent = "";
  const table = el($("fees"), "table");
  table.className = "tariff";
  const f = FEES[type];
  const money = function (n) { return n.toLocaleString("en-US") + " BDT"; };
  const isFree = !!f && totalOf(f) === 0;
  const rows = f && !isFree
    ? [
        ["Application Processing Fee", money(f.application), f.application],
        ["MMSI Number Allocation Fee (MMSIAF)", money(f.allocation), f.allocation],
        ["VAT (Application & MMSIAF)", money(vatOf(f)), vatOf(f)],
        ["Security Deposit (Per Terminal)", money(f.deposit), f.deposit]
      ].filter(function (r) { return r[2] !== 0; })
      .map(function (r) { return [r[0], r[1]]; })
      .concat([["Total payable in Demand Note", money(totalOf(f))]])
    : f ? [["Total payable in Demand Note", "FREE"]] : [["Fee", "To be confirmed by BTCL"]];
  const tbody = el(table, "tbody");
  rows.forEach(function (r) {
    const tr = el(tbody, "tr");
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
  if (!item) {
    const prior = priorDocs.find(function (pd) { return pd.refId !== ref.id && scoreDoc(labelByKey[key] || "", pd.name) >= 1; });
    if (prior) button(cell, "Reuse: " + String(prior.name).slice(0, 26), function () { reuseDoc(key, prior); });
  }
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
  labelByKey = {};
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
        labelByKey[key] = sub;
        docBlock(cell, remCell, key, files[key], false);
      });
      return;
    }
    const tr = el($("doc-rows"), "tr");
    el(tr, "td", sl).className = "sl-cell";
    el(tr, "td", d[0]).className = "doc-text";
    const cell = el(tr, "td");
    const remCell = el(tr, "td");
    labelByKey[sl] = d[0];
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
  $("decl").checked = !!current.decl; $("decl").disabled = !editable();
  const curPurpose = current.purpose || [];
  document.querySelectorAll('input[name="purpose"]').forEach(function (c) { c.checked = curPurpose.includes(c.value); c.disabled = !editable(); });
  // The service is fixed once documents belong to it
  $("serviceType").disabled = true;
  $("save").hidden = $("review").hidden = !editable();
  $("state").textContent = "Reference: " + current.referenceNo + " | Status: " + current.status +
    (current.mmsiNumber ? " | MMSI: " + current.mmsiNumber : "") + (current.reviewNote ? " | BTCL message: " + current.reviewNote : "");
  drawService();
  await loadFiles();
  fillAuto();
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
  $("pdfrow").hidden = !current || current.status === "Draft";
  $("apppdf").href = "appdoc.html?id=" + encodeURIComponent(ref.id);
}

async function write(status) {
  const vessel = $("vesselId");
  if (!vessel.value) { $("msg").textContent = "Choose a vessel first."; scrollTo(0, 0); return false; }
  const data = { status: status, vesselName: vessel.selectedOptions[0].textContent, updatedAt: serverTimestamp() };
  FIELDS.forEach(function (f) { data[f] = $(f).value.trim(); });
  data.docRemarks = remarks;
  data.decl = $("decl").checked;
  data.purpose = Array.from(document.querySelectorAll('input[name="purpose"]:checked')).map(function (c) { return c.value; });
  data.orgId = orgRec ? orgRec.id : "";
  data.auto = autoSnapshot();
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
    if (window.mmsiToast) window.mmsiToast(status === "Draft" ? "Draft saved" : "Application " + status.toLowerCase() + " successfully", "ok");
    changed = false;
    history.replaceState(null, "", "/application.html?id=" + ref.id);
    await refresh();
    scrollTo(0, y);
    return true;
  } catch (error) {
    $("msg").textContent = "Could not save (" + error.code + ").";
    if (window.mmsiToast) window.mmsiToast("Could not save (" + error.code + ")", "err");
    return false;
  }
}

// Shows everything once more before the final submission
function review() {
  if (!$("form").reportValidity()) return;
  const tNow = $("serviceType").value;
  const kindNow = tNow.endsWith("deact") ? "deact" : ["ownership", "namechange", "otherinfo", "imn"].includes(tNow) ? "vas" : "mmsi";
  if (kindNow === "mmsi" && !document.querySelector('input[name="purpose"]:checked')) { $("msg").textContent = "Select at least one Purpose of use."; scrollTo(0, 0); return; }
  const missing = list().map(function (d, i) { return d[1] && !files[i + 1] && !(remarks[i + 1] && remarks[i + 1].trim()) ? i + 1 : null; }).filter(Boolean);
  if (missing.length) { $("msg").textContent = "Upload the mandatory documents, SL " + missing.join(", ") + ", or write a remark (e.g. Not applicable) for them."; scrollTo(0, 0); return; }
  const box = $("review-box");
  box.textContent = "";
  box.hidden = false;
  el(box, "h2", "Review your application");
  [["Service", SERVICES[$("serviceType").value]], ["Organization", $("orgName").value + " (" + $("orgType").value + ")"],
   ["Contact person", ($("contactName").value || "-") + " · " + ($("phone").value || "-") + " · " + ($("email").value || "-")], ["Vessel", $("vesselId").selectedOptions[0].textContent],
   ["Station type", $("stationType-label").hidden ? "-" : ($("stationType").value || "-")], ["Call sign / IMO", ($("callSign").value || "-") + " / " + ($("imo").value || "-")],
   ["Purpose of use", Array.from(document.querySelectorAll('input[name="purpose"]:checked')).map(function (c) { return c.value; }).join(", ") || "-"],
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
  const profileData = await getProfile(user.uid).catch(function () { return null; });
  orgRec = await getMyOrg(user.uid, profileData).catch(function () { return null; });
  const vesselSnap = await getDocs(query(collection(db, "vessels"), where("ownerUid", "==", user.uid)));
  let shown = 0;
  vesselSnap.forEach(function (d) {
    const v = d.data();
    if (orgRec && v.status !== "Verified") return;
    $("vesselId").add(new Option(v.vesselName + (v.imo ? " (" + v.imo + ")" : ""), d.id));
    shown++;
  });
  priorDocs = (await getDocs(query(collection(db, "documents"), where("ownerUid", "==", user.uid))).catch(function () { return null; }));
  priorDocs = priorDocs ? priorDocs.docs.map(function (d) { return Object.assign({ id: d.id }, d.data()); }) : [];
  $("vesselId").onchange = function () { fillAuto(); };
  if (params.get("id")) {
    await refresh();
  } else {
    if (orgRec) $("orgName").value = orgRec.name || "";
    else if (profileData && profileData.organisationName) $("orgName").value = profileData.organisationName;
    prefillOrg(profileData);
    $("declDate").value = todayStr();
    drawService();
    drawDocs();
  }
  $("panel").hidden = false;
  $("msg").textContent = shown === 0 ? (orgRec ? "Your vessels must be verified by BTCL before you can apply. Add a vessel or wait for verification." : "Add a vessel before applying.") : "";
} catch (error) {
  console.error(error);
  $("msg").textContent = "Could not load. Check the Firestore rules.";
}


// ---------- Phase D: auto-fill from verified organization + vessel profiles ----------
function scoreDoc(label, name) {
  const words = String(label || "").toLowerCase().replace(/[^a-z0-9 ]/g, " ").split(/\s+/).filter(function (w) { return w.length >= 5; });
  const hay = String(name || "").toLowerCase();
  return words.filter(function (w) { return hay.includes(w); }).length;
}

async function reuseDoc(sl, old) {
  if (!current && !(await write("Draft"))) return;
  $("msg").textContent = "Reusing " + old.name + "…";
  try {
    const batch = writeBatch(db);
    batch.set(doc(collection(db, "documents")), {
      ownerUid: user.uid, refId: ref.id, slot: sl, name: ("SL " + sl + " - " + old.name).slice(0, 150),
      contentType: old.contentType, size: old.size, data: old.data, createdAt: serverTimestamp()
    });
    batch.set(doc(db, "documentCounts", user.uid), { count: increment(1), updatedAt: serverTimestamp() }, { merge: true });
    await batch.commit();
    rowMsg[sl] = "Attached done.";
    rowOk[sl] = true;
    $("msg").textContent = "Attached done (reused " + old.name + ").";
    await loadFiles();
  } catch (error) { $("msg").textContent = "Reuse failed (" + (error.code || error.message) + ")."; }
}

function autoSnapshot() {
  const o = orgRec || {};
  const v = vesselCache || {};
  return {
    orgId: o.id || "", orgName: o.name || $("orgName").value.trim(), email: o.email || "", contactEmail: o.contactEmail || "",
    contactName: o.contactName || "", contactDesignation: o.contactDesignation || "", phone: o.phone || "", address: o.address || "",
    tin: o.tin || "", bin: o.bin || "", vesselId: $("vesselId").value || "", vesselName: v.vesselName || "",
    imo: v.imo || "", callSign: v.callSign || "", registrationNo: v.registrationNo || "", mesIds: v.mesIds || []
  };
}

async function fillAuto() {
  const box = $("auto-box"), info = $("auto-info");
  const vid = $("vesselId").value;
  if (!vid) { box.hidden = true; vesselCache = null; return; }
  if (!vesselCache || vesselCache.id !== vid) {
    const snap = await getDoc(doc(db, "vessels", vid)).catch(function () { return null; });
    vesselCache = snap && snap.exists() ? Object.assign({ id: snap.id }, snap.data()) : null;
  }
  const o = orgRec || {};
  const v = vesselCache || {};
  const rows = [];
  if (orgRec) rows.push(["Organization", o.name, o.email, o.contactEmail, o.contactName, o.contactDesignation, o.phone, o.address, o.tin, o.bin]);
  rows.push(["Vessel", v.vesselName, v.imo, v.callSign, v.registrationNo, (v.mesIds || []).join(", ")]);
  info.textContent = "";
  const list = el(info, "ul");
  if (orgRec) {
    el(list, "li", "Organization: " + (o.name || "-") + " · ID " + o.id);
    el(list, "li", "Organization email: " + (o.email || "-") + " · Contact email: " + (o.contactEmail || "-"));
    el(list, "li", "Contact person: " + (o.contactName || "-") + (o.contactDesignation ? " (" + o.contactDesignation + ")" : "") + " · Mobile: " + (o.phone || "-"));
    el(list, "li", "Address: " + (o.address || "-"));
    el(list, "li", "TIN: " + (o.tin || "-") + " · BIN: " + (o.bin || "-"));
  }
  el(list, "li", "Vessel: " + (v.vesselName || "-") + " · IMO: " + (v.imo || "-") + " · Call sign: " + (v.callSign || "-") + " · Registration: " + (v.registrationNo || "-"));
  el(list, "li", "Inmarsat-C serial(s) / MES ID: " + ((v.mesIds || []).join(", ") || "-"));
  box.hidden = false;
  // Prefill the terminal/IMN number with the vessel's Inmarsat-C serials when it is empty
  if (!$("terminalInfo").value && (v.mesIds || []).length && !$("terminalInfo").disabled) $("terminalInfo").value = v.mesIds.join(", ");
  if (orgRec && !$("orgName").value) $("orgName").value = o.name || "";
  prefillOrg(null);
  if (!$("callSign").value && v.callSign && !$("callSign").disabled) $("callSign").value = v.callSign;
  if (!$("imo").value && v.imo && !$("imo").disabled) $("imo").value = v.imo;
  const mcount = (v.mesIds || []).length;
  if (mcount && !$("imnCount").value && mcount <= 4) $("imnCount").value = String(mcount);
  if (!$("declName").value && $("contactName").value) $("declName").value = $("contactName").value;
  if (!$("declDesig").value && $("designation").value) $("declDesig").value = $("designation").value;
}

function todayStr() { const d = new Date(); const p = function (n) { return String(n).padStart(2, "0"); }; return p(d.getDate()) + "/" + p(d.getMonth() + 1) + "/" + d.getFullYear(); }

// Prefill Part A from the verified organization profile (or the legacy applicant profile)
function prefillOrg(profileData) {
  function put(id, v) { const n = $(id); if (v && n && !n.value && !n.disabled) n.value = v; }
  if (orgRec) {
    put("addr", orgRec.address); put("contactName", orgRec.contactName); put("designation", orgRec.contactDesignation);
    put("phone", orgRec.phone); put("mobile", orgRec.phone); put("email", orgRec.contactEmail || orgRec.email);
  } else if (profileData) {
    put("contactName", profileData.contactName); put("addr", profileData.address); put("phone", profileData.phone);
    put("mobile", profileData.phone); put("email", profileData.email);
  }
  const pt = String((profileData && profileData.applicantType) || "").toLowerCase();
  const sel = $("orgType");
  if (!sel.value && pt) {
    if (pt.includes("gov")) sel.value = "Government";
    else if (pt.includes("semi") || pt.includes("autonom")) sel.value = "Semi-Government / Autonomous";
    else if (pt.includes("mil")) sel.value = "Military";
    else if (pt.includes("priv")) sel.value = "Private";
    else if (pt.includes("other")) sel.value = "Others";
  }
  if (!$("declDate").value) $("declDate").value = todayStr();
  if (!$("declName").value && $("contactName").value) $("declName").value = $("contactName").value;
  if (!$("declDesig").value && $("designation").value) $("declDesig").value = $("designation").value;
}
