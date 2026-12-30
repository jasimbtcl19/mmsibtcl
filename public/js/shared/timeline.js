// Visual application progress timeline, shared by Track Application and the application page.
// Steps are derived from real records: application status, history entries, demand note and MMSI allocation.
export const STEP_SETS = {
  mmsi: ["Application Submitted", "Initial Document Verification", "Technical Review", "Administrative Approval",
    "Demand Note Issued", "Payment Completed", "Payment Verification", "MMSI Allocation",
    "Certificate / Final Delivery", "Application Completed"],
  other: ["Application Submitted", "Initial Document Verification", "Technical Review", "Administrative Approval",
    "Demand Note Issued", "Payment Completed", "Payment Verification", "Processing", "Application Completed"],
  deact: ["Application Submitted", "Initial Document Verification", "Technical Review", "Administrative Approval",
    "Demand Note Issued", "Payment Completed", "Payment Verification", "Deactivation Completed"]
};
export function setFor(serviceType) {
  if (["intl", "local1", "local2"].includes(serviceType)) return "mmsi";
  if (["mmsideact", "termdeact"].includes(serviceType)) return "deact";
  return "other";
}
const STATUS_LABEL = { "Information Required": "Returned for Correction", "Under Review": "Under Review" };
export function statusLabel(status) { return STATUS_LABEL[status] || status; }

export function buildTimeline(app, dn, alloc, history) {
  const set = setFor(app.serviceType);
  const names = STEP_SETS[set];
  const hist = (history || []).slice().sort(function (a, b) { return ((a.at && a.at.seconds) || 0) - ((b.at && b.at.seconds) || 0); });
  const hit = function (st) {
    return hist.filter(function (h) { return h.status === st; })[0] || null;
  };
  const ev = {
    submitted: hit("Submitted") || (app.submittedAt ? { at: app.submittedAt, by: "" } : null),
    review: hit("Under Review"),
    approved: hit("Approved"),
    completed: hit("Completed") || (app.status === "Completed" ? { at: app.updatedAt, by: app.reviewNote || "" } : null),
    dn: dn && dn.issuedAt ? { at: dn.issuedAt, by: "" } : null,
    paid: dn && dn.status === "Paid" && dn.paidAt ? { at: dn.paidAt, by: "" } : null,
    alloc: alloc && alloc.allocatedAt ? { at: alloc.allocatedAt, by: alloc.allocatedByName || "" } : (app.mmsiNumber ? { at: app.updatedAt, by: "" } : null)
  };
  const done = names.map(function () { return null; });
  const mark = function (i, e) { if (e && i >= 0 && i < done.length && !done[i]) done[i] = e; };
  mark(0, ev.submitted);
  if (ev.review || ev.approved || ev.completed) mark(1, ev.review || ev.approved || ev.completed);
  if (ev.approved || ev.completed) { mark(2, ev.approved || ev.completed); mark(3, ev.approved || ev.completed); }
  if (ev.dn || ev.paid || ev.completed) mark(4, ev.dn || ev.paid || ev.completed);
  if (ev.paid || ev.completed) { mark(5, ev.paid || ev.completed); mark(6, ev.paid || ev.completed); }
  if (set === "mmsi") {
    if (ev.alloc || ev.completed) mark(7, ev.alloc || ev.completed);
    if (ev.completed) { mark(8, ev.completed); mark(9, ev.completed); }
  } else if (set === "other") {
    if (ev.paid || ev.completed) mark(7, ev.paid || ev.completed);
    if (ev.completed) mark(8, ev.completed);
  } else if (ev.completed) mark(7, ev.completed);

  const closed = ["Rejected", "Cancelled"].includes(app.status);
  const firstOpen = done.findIndex(function (d) { return !d; });
  const steps = names.map(function (label, i) {
    const d = done[i];
    const state = d ? "done" : (closed ? "todo" : (i === firstOpen ? "current" : "todo"));
    return { label: label, state: state, at: d && d.at && d.at.toDate ? d.at.toDate() : null, by: d ? d.by : "" };
  });
  let note = "";
  if (app.status === "Information Required") note = "Returned for correction" + (app.reviewNote ? ": " + app.reviewNote : ". Upload the corrected documents and resubmit.");
  else if (app.status === "Rejected") note = "Application rejected" + (app.reviewNote ? ": " + app.reviewNote : ".");
  else if (app.status === "Cancelled") note = "Application cancelled by the applicant.";
  return { set: set, steps: steps, note: note, current: app.status, closed: closed };
}

export function renderTimeline(box, data) {
  box.textContent = "";
  if (data.note) {
    const p = document.createElement("p");
    p.className = "tl-note";
    p.textContent = data.note;
    box.appendChild(p);
  }
  const ol = document.createElement("ol");
  ol.className = "tl";
  data.steps.forEach(function (s) {
    const li = document.createElement("li");
    li.className = "tl-step " + s.state;
    const dot = document.createElement("span");
    dot.className = "tl-dot";
    dot.textContent = s.state === "done" ? "✓" : "";
    dot.setAttribute("aria-hidden", "true");
    li.appendChild(dot);
    const body = document.createElement("div");
    body.className = "tl-body";
    const title = document.createElement("b");
    title.textContent = s.label;
    body.appendChild(title);
    const meta = document.createElement("div");
    meta.className = "small";
    meta.textContent = (s.at ? s.at.toLocaleString("en-GB") : "") + (s.by ? (s.at ? " · " : "") + s.by : "");
    body.appendChild(meta);
    li.appendChild(body);
    ol.appendChild(li);
  });
  box.appendChild(ol);
}
