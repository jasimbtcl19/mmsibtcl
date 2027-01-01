// MIS & Reports: overview KPIs and report tabs computed from real Firebase records
import { auth, db, getProfile } from "../firebase/app.js";
import { $, SERVICES, FEES, vatOf } from "../applicant/common.js";
import { collection, doc, getDoc, getDocs, query, where, setDoc, addDoc, serverTimestamp } from "../vendor/firebase.js?v=3";
import { statCard } from "../shared/dash.js";

const STATUSES = ["Submitted", "Under Review", "Information Required", "Resubmitted", "Approved", "Rejected", "Completed"];
const CAT = { intl: "MMSI", local1: "MMSI", local2: "MMSI", inmarsat: "Other", ownership: "Other", namechange: "Other", imn: "Other", otherinfo: "Other", mmsideact: "Deactivation", termdeact: "Deactivation" };
const TABS = [["overview", "Overview"], ["category", "Category-wise"], ["company", "Company-wise"], ["mmsi", "MMSI Allocation"],
  ["dn", "Demand Notes"], ["revenue", "Payments & Revenue"], ["deposit", "Security Deposit"], ["deact", "Deactivation"]];
let apps = [], dnById = {}, payments = [], allocs = [], vessels = [], adjustments = [], deductionPct = 0, tab = "overview", user = null, role = "";

function money(n) { return Math.round(Number(n) || 0).toLocaleString("en-US"); }
function dtext(ts) { return ts && ts.toDate ? ts.toDate().toLocaleDateString("en-GB") : ""; }
function dval(ts) { return ts && ts.toDate ? ts.toDate() : null; }
function el(tag, text, cls) { const n = document.createElement(tag); if (text != null) n.textContent = text; if (cls) n.className = cls; return n; }
function paid(a) { const d = dnById[a.id]; return d && d.status === "Paid" ? d : null; }
function feeOf(a) { return FEES[a.serviceType] || null; }

// ---------- data ----------
async function loadAll() {
  const [a, d, p, m, v, adj] = await Promise.all([
    getDocs(query(collection(db, "applications"), where("status", "in", STATUSES))),
    getDocs(collection(db, "demandNotes")), getDocs(collection(db, "payments")),
    getDocs(collection(db, "mmsiAllocations")), getDocs(collection(db, "vessels")), getDocs(collection(db, "adjustments"))
  ]);
  adjustments = adj.docs.map(function (x) { return Object.assign({ id: x.id }, x.data()); });
  apps = a.docs.map(function (x) { return Object.assign({ id: x.id }, x.data()); });
  dnById = {}; d.docs.forEach(function (x) { dnById[x.id] = Object.assign({ id: x.id }, x.data()); });
  payments = p.docs.map(function (x) { return Object.assign({ id: x.id }, x.data()); });
  allocs = m.docs.map(function (x) { return Object.assign({ id: x.id }, x.data()); });
  vessels = v.docs.map(function (x) { return Object.assign({ id: x.id }, x.data()); });
  const cfg = await getDoc(doc(db, "settings", "mis")).catch(function () { return null; });
  deductionPct = cfg && cfg.exists() ? Number(cfg.data().deductionPercent) || 0 : 0;
  $("deduct").value = deductionPct;
  const companies = Array.from(new Set(apps.map(function (x) { return x.orgName || ""; }).filter(Boolean))).sort();
  const sel = $("company"); sel.textContent = "";
  sel.add(new Option("All companies", ""));
  companies.forEach(function (c) { sel.add(new Option(c, c)); });
}

function filtered() {
  const f = $("from").value, t = $("to").value, cat = $("cat").value, comp = $("company").value, q = $("q").value.trim().toLowerCase();
  const from = f ? new Date(f) : null;
  const to = t ? new Date(t + "T23:59:59") : null;
  return apps.filter(function (a) {
    const dd = dval(a.submittedAt || a.createdAt || a.updatedAt);
    if (from && dd && dd < from) return false;
    if (to && dd && dd > to) return false;
    if (cat && CAT[a.serviceType] !== cat) return false;
    if (comp && (a.orgName || "") !== comp) return false;
    if (q && !((a.referenceNo || "") + " " + (a.orgName || "") + " " + (a.vesselName || "") + " " + (SERVICES[a.serviceType] || "")).toLowerCase().includes(q)) return false;
    return true;
  });
}

// ---------- table + export helpers ----------
function csv(rows) { return rows.map(function (r) { return r.map(function (c) { const s = String(c == null ? "" : c); return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; }).join(","); }).join("\n"); }
function download(name, content, type) {
  const blob = new Blob(["\ufeff" + content], { type: type });
  const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = name;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(function () { URL.revokeObjectURL(a.href); }, 2000);
}
function exportXls(name, cols, rows) {
  let h = "<table border=1><tr>" + cols.map(function (c) { return "<th>" + c + "</th>"; }).join("") + "</tr>";
  rows.forEach(function (r) { h += "<tr>" + r.map(function (c) { return "<td>" + String(c == null ? "" : c) + "</td>"; }).join("") + "</tr>"; });
  download(name + ".xls", "<html><head><meta charset='utf-8'></head><body>" + h + "</table></body></html>", "application/vnd.ms-excel");
}
function tableBlock(parent, title, cols, rows, name) {
  const box = el("div", null, "box");
  box.appendChild(el("h2", title));
  const act = el("div", null, "actions noprint");
  const b1 = el("button", "CSV"); b1.onclick = function () { download(name + ".csv", csv([cols].concat(rows)), "text/csv"); };
  const b2 = el("button", "Excel"); b2.onclick = function () { exportXls(name, cols, rows); };
  const b3 = el("button", "Print / PDF"); b3.onclick = function () { window.print(); };
  act.appendChild(b1); act.appendChild(b2); act.appendChild(b3); box.appendChild(act);
  if (!rows.length) { box.appendChild(el("p", "No records.")); parent.appendChild(box); return; }
  const wrap = el("div", null, "scroll");
  const t = el("table", null, "tariff");
  const hr = el("tr"); cols.forEach(function (c) { hr.appendChild(el("th", c)); }); const th = el("thead"); th.appendChild(hr); t.appendChild(th);
  const tb = el("tbody"); t.appendChild(tb); wrap.appendChild(t); box.appendChild(wrap);
  let shown = 0;
  const more = el("button", "Show more"); more.className = "noprint";
  function add(n) {
    const end = Math.min(rows.length, shown + n);
    for (; shown < end; shown++) {
      const tr = el("tr");
      rows[shown].forEach(function (c) { tr.appendChild(el("td", c)); });
      tb.appendChild(tr);
    }
    more.style.display = shown < rows.length ? "" : "none";
    box.appendChild(more);
  }
  more.onclick = function () { add(50); };
  add(50);
  parent.appendChild(box);
}
function tiles(parent, items) {
  const tones = ["blue", "green", "purple", "orange", "red", "grey"];
  const g = el("div", null, "stat-grid");
  items.forEach(function (it, i) { g.appendChild(statCard({ label: it[0], value: String(it[1]), tone: tones[i % tones.length] })); });
  parent.appendChild(g);
}

// ---------- reports ----------
function tabOverview(box, list) {
  const now = new Date(), y = now.getFullYear(), mo = now.getMonth();
  const today = list.filter(function (a) { const d = dval(a.createdAt || a.submittedAt); return d && d.toDateString() === now.toDateString(); }).length;
  const month = list.filter(function (a) { const d = dval(a.createdAt || a.submittedAt); return d && d.getFullYear() === y && d.getMonth() === mo; }).length;
  const cnt = function (st) { return list.filter(function (a) { return a.status === st; }).length; };
  const allocated = allocs.filter(function (x) { return list.some(function (a) { return a.id === x.applicationId; }); });
  const deactDone = list.filter(function (a) { return CAT[a.serviceType] === "Deactivation" && a.status === "Completed"; }).length;
  const companies = new Set(list.map(function (a) { return a.orgName; }).filter(Boolean));
  tiles(box, [["Total Applications", String(list.length)], ["Received Today", String(today)], ["This Month", String(month)],
    ["Pending (active)", String(list.filter(function (a) { return !["Completed", "Rejected", "Cancelled"].includes(a.status); }).length)],
    ["Under Review", String(cnt("Under Review"))], ["Approved", String(cnt("Approved"))], ["Rejected", String(cnt("Rejected"))],
    ["Completed", String(cnt("Completed"))], ["Total Companies", String(companies.size)], ["Total Vessels", String(vessels.length)],
    ["MMSI Allocated", String(allocated.length)], ["Deactivated MMSI", String(deactDone)]]);
}

function tabCategory(box, list) {
  const rows = ["MMSI", "Other", "Deactivation"].map(function (c) {
    const l = list.filter(function (a) { return CAT[a.serviceType] === c; });
    const c1 = function (st) { return l.filter(function (a) { return a.status === st; }).length; };
    const alloc = allocs.filter(function (x) { return l.some(function (a) { return a.id === x.applicationId; }); }).length;
    return [c, l.length, c1("Approved"), l.filter(function (a) { return !["Completed", "Rejected", "Cancelled", "Approved"].includes(a.status); }).length, c1("Rejected"), alloc, c1("Completed")];
  });
  tableBlock(box, "Category-wise application report", ["Category", "Total", "Approved", "Pending", "Rejected", "MMSI Allocated", "Completed"], rows, "category-report");
  const per = Object.keys(SERVICES).map(function (k) {
    const l = list.filter(function (a) { return a.serviceType === k; });
    const c1 = function (st) { return l.filter(function (a) { return a.status === st; }).length; };
    return [SERVICES[k], l.length, c1("Approved"), c1("Rejected"), c1("Completed"), l.filter(function (a) { return a.status === "Under Review"; }).length];
  }).filter(function (r) { return r[1] > 0; });
  tableBlock(box, "Service-wise report", ["Service", "Total", "Approved", "Rejected", "Completed", "Under Review"], per, "service-report");
}

function tabCompany(box, list) {
  const map = {};
  list.forEach(function (a) {
    const c = a.orgName || "(no organisation)";
    if (!map[c]) map[c] = { apps: [], vessels: new Set(), cats: new Set() };
    map[c].apps.push(a); map[c].vessels.add(a.vesselId || a.vesselName); map[c].cats.add(CAT[a.serviceType] || "");
  });
  const q = $("q").value.trim().toLowerCase();
  const rows = Object.keys(map).filter(function (c) { return !q || c.toLowerCase().includes(q); }).sort().map(function (c) {
    const m = map[c];
    let demanded = 0, received = 0, outstanding = 0, deposit = 0, dns = 0, mmsi = 0;
    m.apps.forEach(function (a) {
      const f = feeOf(a); const dn = dnById[a.id];
      if (dn) { dns++; demanded += Number(dn.amount) || 0; if (dn.status === "Paid") { received += Number(dn.amount) || 0; if (f) deposit += f.deposit; } else outstanding += Number(dn.amount) || 0; }
      if (a.mmsiNumber) mmsi++;
    });
    return [c, m.vessels.size, m.apps.length, Array.from(m.cats).filter(Boolean).join(", "), mmsi, dns, money(demanded), money(received), money(outstanding), money(deposit)];
  });
  tableBlock(box, "Company-wise report", ["Company", "Vessels", "Applications", "Categories", "MMSI Allocated", "Demand Notes", "Amount Demanded", "Amount Paid", "Outstanding", "Security Deposit"], rows, "company-report");
}

function tabMmsi(box, list) {
  const ids = new Set(list.map(function (a) { return a.id; }));
  const rows = allocs.filter(function (x) { return ids.has(x.applicationId); }).map(function (x) {
    const a = apps.find(function (y) { return y.id === x.applicationId; }) || {};
    const v = vessels.find(function (y) { return y.id === x.vesselId; }) || {};
    return [x.vesselName || a.vesselName || v.vesselName || "-", a.orgName || "-", x.applicationId || "-", SERVICES[a.serviceType] || "-",
      x.id, dtext(x.allocatedAt), "Allocated", a.terminalInfo || "-", v.registrationNo || v.imo || "-"];
  });
  tableBlock(box, "MMSI allocation report", ["Vessel", "Company", "Application ID", "Service", "MMSI", "Allocation Date", "Status", "Terminal / IMN", "Reg / IMO No."], rows, "mmsi-allocation-report");
}

function tabDn(box, list) {
  const rows = list.filter(function (a) { return dnById[a.id]; }).map(function (a) {
    const f = feeOf(a); const dn = dnById[a.id];
    return [dn.dnNo || "-", a.referenceNo || a.id, a.orgName || "-", a.vesselName || "-", SERVICES[a.serviceType] || "-",
      f ? money(f.application) : "-", f ? money(f.allocation) : "-", f ? money(f.deposit) : "-", f ? (f.handling || "-") : "-",
      f ? money(vatOf(f)) : "-", money(dn.amount), dtext(dn.issuedAt), dn.status, dtext(dn.paidAt)];
  });
  tableBlock(box, "Demand note report", ["Demand Note", "Application", "Company", "Vessel", "Service", "Application Fee", "Allocation Fee", "Security Deposit", "Handling Charge", "VAT", "Total", "Issue Date", "Payment Status", "Paid Date"], rows, "demand-note-report");
}

function tabRevenue(box, list) {
  const dns = list.map(function (a) { return dnById[a.id]; }).filter(Boolean);
  const paidDns = dns.filter(function (d) { return d.status === "Paid"; });
  const totalDemanded = dns.reduce(function (s, d) { return s + (Number(d.amount) || 0); }, 0);
  const collected = paidDns.reduce(function (s, d) { return s + (Number(d.amount) || 0); }, 0);
  const outstanding = totalDemanded - collected;
  const depositCollected = paidDns.reduce(function (s, d) { const f = FEES[d.serviceType]; return s + (f ? f.deposit : 0); }, 0);
  const vatCollected = paidDns.reduce(function (s, d) { const f = FEES[d.serviceType]; return s + (f ? vatOf(f) : 0); }, 0);
  const serviceCharges = collected - depositCollected - vatCollected;
  const deductions = Math.round(serviceCharges * deductionPct / 100);
  const net = serviceCharges - deductions;
  tiles(box, [["Total Demand Note Amount", money(totalDemanded)], ["Total Collected", money(collected)], ["Outstanding", money(outstanding)],
    ["Security Deposit Collected", money(depositCollected)], ["Service Charges Collected", money(serviceCharges)],
    ["VAT Collected", money(vatCollected)], ["Deduction %", String(deductionPct) + "%"], ["Deductions", money(deductions)],
    ["Gross Collection", money(collected)], ["BTCL Net Revenue", money(net)]]);
  box.appendChild(el("p", "Security deposits are held separately and are not BTCL revenue. Deduction % is set below and applies only to service charges.", "small"));
  const rows = paidDns.map(function (d) {
    const f = FEES[d.serviceType];
    return [d.dnNo || "-", d.vesselName || "-", SERVICES[d.serviceType] || "-", money(d.amount),
      money(f ? f.deposit : 0), money(f ? vatOf(f) : 0), money(f ? f.application + f.allocation : 0), dtext(d.paidAt)];
  });
  tableBlock(box, "Collected payments", ["Demand Note", "Vessel", "Service", "Collected", "Security Deposit", "VAT", "Service Charge", "Paid Date"], rows, "revenue-report");
}

function tabDeposit(box, list) {
  const rows = list.filter(function (a) { return feeOf(a) && feeOf(a).deposit > 0; }).map(function (a) {
    const f = feeOf(a); const dn = dnById[a.id];
    const demanded = dn ? f.deposit : 0;
    const received = dn && dn.status === "Paid" ? f.deposit : 0;
    const adjSum = adjustments.filter(function (x) { return x.applicationId === a.id; }).reduce(function (s, x) { return s + (Number(x.amount) || 0); }, 0);
    const status = dn && dn.status === "Paid" ? (adjSum > 0 ? "Refunded / adjusted" : "Held") : (dn ? "Awaiting payment" : "Not yet demanded");
    return [a.orgName || "-", a.vesselName || "-", SERVICES[a.serviceType] || "-", money(f.deposit), money(demanded), money(received), money(adjSum), money(demanded - received), status];
  });
  tableBlock(box, "Security deposit report", ["Company", "Vessel", "Service", "Applicable Deposit", "Demanded", "Received", "Refunded / Adjusted", "Outstanding", "Status"], rows, "security-deposit-report");
  const adjRows = adjustments.map(function (x) { const a = apps.find(function (y) { return y.id === x.applicationId; }) || {}; return [x.type || "-", a.referenceNo || x.applicationId || "-", x.vesselName || a.vesselName || "-", money(x.amount), x.note || "-", dtext(x.createdAt)]; });
  tableBlock(box, "Refund / adjustment records", ["Type", "Application", "Vessel", "Amount", "Note", "Recorded on"], adjRows, "adjustment-records");
}

function tabDeact(box, list) {
  const rows = list.filter(function (a) { return CAT[a.serviceType] === "Deactivation"; }).map(function (a) {
    return [SERVICES[a.serviceType] || "-", a.vesselName || "-", a.orgName || "-", a.terminalInfo || a.mmsiNumber || "-",
      dtext(a.submittedAt || a.createdAt), a.status === "Completed" ? dtext(a.updatedAt) : "-", a.status];
  });
  tableBlock(box, "Deactivation report", ["Service", "Vessel", "Company", "Previous MMSI / IMN", "Application Date", "Completion Date", "Status"], rows, "deactivation-report");
}

// ---------- render ----------
function renderTabs() {
  const t = $("tabs"); t.textContent = "";
  TABS.forEach(function (x) {
    const b = el("button", x[1], x[0] === tab ? "primary" : "");
    b.type = "button";
    b.setAttribute("aria-pressed", x[0] === tab);
    b.onclick = function () { tab = x[0]; renderTabs(); draw(); };
    t.appendChild(b);
  });
}
function draw() {
  const box = $("report"); box.textContent = "";
  const list = filtered();
  const sel = $("adj-app");
  if (sel) {
    const cur = sel.value;
    sel.textContent = "";
    list.filter(function (a) { return feeOf(a) && feeOf(a).deposit > 0; }).forEach(function (a) {
      sel.add(new Option((a.referenceNo || a.id) + " — " + (a.orgName || "") + " / " + (a.vesselName || "") + " (deposit " + money(feeOf(a).deposit) + " BDT)", a.id));
    });
    if (cur) sel.value = cur;
  }
  const fns = { overview: tabOverview, category: tabCategory, company: tabCompany, mmsi: tabMmsi, dn: tabDn, revenue: tabRevenue, deposit: tabDeposit, deact: tabDeact };
  box.appendChild(el("p", list.length + " application(s) match the filters.", "small"));
  (fns[tab] || tabOverview)(box, list);
}

// ---------- start ----------
await auth.authStateReady();
user = auth.currentUser;
if (!user) location.replace("/login.html");
const token = user ? await user.getIdTokenResult(true) : null;
const profile = user ? await getProfile(user.uid).catch(function () { return null; }) : null;
role = (token && token.claims.role) || (profile && profile.role) || "";
if (!user || !["officer", "admin", "revenue", "superadmin"].includes(role)) location.replace("/dashboard.html");

$("save-cfg").onclick = async function () {
  const v = Math.max(0, Math.min(100, Number($("deduct").value) || 0));
  try {
    await setDoc(doc(db, "settings", "mis"), { deductionPercent: v, updatedBy: user.uid, updatedAt: serverTimestamp() }, { merge: true });
    deductionPct = v;
    $("msg").textContent = "Deduction % saved: " + v + "%.";
    draw();
  } catch (error) { $("msg").textContent = "Could not save (" + error.code + ")."; }
};
$("apply").onclick = draw;
$("reset").onclick = function () { $("from").value = ""; $("to").value = ""; $("cat").value = ""; $("company").value = ""; $("q").value = ""; draw(); };
$("from").onchange = draw; $("to").onchange = draw; $("cat").onchange = draw; $("company").onchange = draw;
$("q").oninput = draw;

renderTabs();
try {
  await loadAll();
  $("panel").hidden = false;
  $("msg").textContent = "";
  draw();
} catch (error) {
  $("msg").textContent = "Could not load reports (" + (error.code || error.message) + ").";
}

// Record security deposit refund / adjustment (revenue, admin, superadmin)
if (!["admin", "revenue", "superadmin"].includes(role)) { const ab = $("adj-box"); if (ab) ab.hidden = true; }
const adjSave = $("adj-save");
if (adjSave) adjSave.onclick = async function () {
  const appId = $("adj-app").value;
  const app = apps.find(function (x) { return x.id === appId; });
  const amount = Number($("adj-amount").value) || 0;
  if (!app) { $("msg").textContent = "Choose an application first."; return; }
  if (!(amount > 0)) { $("msg").textContent = "Enter an amount greater than 0."; return; }
  try {
    await addDoc(collection(db, "adjustments"), {
      ownerUid: app.ownerUid, applicationId: app.id, vesselName: app.vesselName || "", type: $("adj-type").value,
      amount: amount, note: $("adj-note").value.trim(), createdBy: user.uid, createdAt: serverTimestamp()
    });
    await addDoc(collection(db, "auditLogs"), { actorUid: user.uid, action: "ADJUSTMENT_RECORDED", targetId: app.id, at: serverTimestamp() }).catch(function () {});
    $("msg").textContent = $("adj-type").value + " of " + money(amount) + " BDT recorded for " + (app.referenceNo || app.id) + ".";
    $("adj-amount").value = ""; $("adj-note").value = "";
    await loadAll();
    draw();
  } catch (error) { $("msg").textContent = "Could not record (" + error.code + ")."; }
};
