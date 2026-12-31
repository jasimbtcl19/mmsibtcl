// Global search for staff: applications, demand notes, payments, MMSI allocations, vessels
import { auth, db, getProfile } from "../firebase/app.js";
import { $, SERVICES } from "../applicant/common.js";
import { collection, getDocs, query, where } from "../vendor/firebase.js?v=3";
import { statusLabel } from "../shared/timeline.js";

const STATUSES = ["Submitted", "Under Review", "Information Required", "Resubmitted", "Approved", "Rejected", "Completed"];
let data = { apps: [], dns: [], pays: [], allocs: [], vessels: [], orgs: [] };

function el(tag, text, cls) { const n = document.createElement(tag); if (text != null) n.textContent = text; if (cls) n.className = cls; return n; }
function dtext(ts) { return ts && ts.toDate ? ts.toDate().toLocaleDateString("en-GB") : "-"; }
function money(n) { return Math.round(Number(n) || 0).toLocaleString("en-US") + " BDT"; }

await auth.authStateReady();
const user = auth.currentUser;
if (!user) location.replace("/login.html");
const token = user ? await user.getIdTokenResult(true) : null;
const profile = user ? await getProfile(user.uid).catch(function () { return null; }) : null;
const role = (token && token.claims.role) || (profile && profile.role) || "";
if (!user || !["officer", "admin", "revenue", "superadmin"].includes(role)) location.replace("/dashboard.html");

async function load() {
  const [a, d, p, m, v, o] = await Promise.all([
    getDocs(query(collection(db, "applications"), where("status", "in", STATUSES))),
    getDocs(collection(db, "demandNotes")), getDocs(collection(db, "payments")),
    getDocs(collection(db, "mmsiAllocations")), getDocs(collection(db, "vessels")), getDocs(collection(db, "organizations"))
  ]);
  const list = function (s) { return s.docs.map(function (x) { return Object.assign({ id: x.id }, x.data()); }); };
  data = { apps: list(a), dns: list(d), pays: list(p), allocs: list(m), vessels: list(v), orgs: list(o) };
  $("panel").hidden = false;
  $("msg").textContent = "";
  }
function has(hay, q) { return String(hay == null ? "" : hay).toLowerCase().includes(q); }
function tableBox(parent, title, heads, rows) {
  const box = el("div", null, "box");
  box.appendChild(el("h2", title + " (" + rows.length + ")"));
  if (!rows.length) { box.appendChild(el("p", "No match.")); parent.appendChild(box); return; }
  const wrap = el("div", null, "scroll");
  const t = el("table", null, "tariff");
  const tr = el("tr"); heads.forEach(function (h) { tr.appendChild(el("th", h)); });
  const thead = el("thead"); thead.appendChild(tr); t.appendChild(thead);
  const tb = el("tbody");
  rows.slice(0, 50).forEach(function (r) {
    const row = el("tr");
    r.forEach(function (c) { const td = el("td"); if (c instanceof Node) td.appendChild(c); else td.textContent = c; row.appendChild(td); });
    tb.appendChild(row);
  });
  t.appendChild(tb); wrap.appendChild(t); box.appendChild(wrap);
  if (rows.length > 50) box.appendChild(el("p", "Showing first 50 of " + rows.length + " matches — refine the search.", "small"));
  parent.appendChild(box);
}
function linkNode(href, text) { const a = document.createElement("a"); a.href = href; a.textContent = text; return a; }

function draw() {
  const box = $("results");
  box.textContent = "";
  const q = $("q").value.trim().toLowerCase();
  if (q.length < 2) { box.appendChild(el("p", "Type at least 2 characters to search.", "small")); return; }
  const apps = data.apps.filter(function (a) { return has(a.referenceNo, q) || has(a.orgName, q) || has(a.vesselName, q) || has(a.mmsiNumber, q) || has(a.terminalInfo, q) || has(a.ownerUid, q) || has(SERVICES[a.serviceType], q); });
  const dns = data.dns.filter(function (d) { return has(d.dnNo, q) || has(d.vesselName, q) || has(d.orgName, q) || has(d.applicationId, q); });
  const pays = data.pays.filter(function (p) { return has(p.transactionRef, q) || has(p.demandNoteId, q) || has(p.method, q) || has(p.ownerUid, q); });
  const allocs = data.allocs.filter(function (m) { return has(m.id, q) || has(m.vesselName, q) || has(m.applicationId, q) || has(m.vesselId, q); });
  const vessels = data.vessels.filter(function (v) { return has(v.vesselName, q) || has(v.registrationNo, q) || has(v.callSign, q) || has(v.imo, q) || has(v.ownerUid, q); });

  const orgs = data.orgs.filter(function (o) { return has(o.id, q) || has(o.name, q) || has(o.email, q) || has(o.contactEmail, q) || has(o.contactName, q) || has(o.phone, q); });
  tableBox(box, "Organizations", ["Org ID", "Organization", "Email", "Contact person", "Status"], orgs.map(function (o) { return [o.id, o.name || "-", o.email || "-", o.contactName || "-", o.status || "-"]; }));
  tableBox(box, "Applications", ["Reference", "Company", "Vessel", "Service", "Status", "MMSI", ""],
    apps.map(function (a) { return [a.referenceNo || "-", a.orgName || "-", a.vesselName || "-", SERVICES[a.serviceType] || a.serviceType || "-", statusLabel(a.status), a.mmsiNumber || "-", linkNode("/application.html?id=" + a.id, "Open")]; }));
  tableBox(box, "Demand Notes", ["Demand Note", "Application", "Company", "Vessel", "Amount", "Status", ""],
    dns.map(function (d) { return [d.dnNo || "-", d.applicationId || "-", d.orgName || "-", d.vesselName || "-", money(d.amount), d.status, linkNode("/applicant/demand-notes.html", "Bills")]; }));
  tableBox(box, "Payments", ["Date", "Method", "Amount", "Result", "Reference", "Demand Note"],
    pays.map(function (p) { return [dtext(p.createdAt), p.method || "-", money(p.amount), p.result || "-", p.transactionRef || "-", p.demandNoteId || "-"]; }));
  tableBox(box, "MMSI Allocations", ["MMSI", "Vessel", "Application", "Allocated on"],
    allocs.map(function (m) { return [m.id, m.vesselName || "-", m.applicationId || "-", dtext(m.allocatedAt)]; }));
  tableBox(box, "Vessels", ["Vessel", "Registration / IMO", "Call sign", "Type"],
    vessels.map(function (v) { return [v.vesselName || "-", v.registrationNo || v.imo || "-", v.callSign || "-", v.vesselType || "-"]; }));
}

let t = null;
$("q").oninput = function () { clearTimeout(t); t = setTimeout(draw, 250); };

try { await load(); draw(); } catch (error) { $("msg").textContent = "Could not load (" + (error.code || error.message) + ")."; }
