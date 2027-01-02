// Services page: cards + tariff table rendered from the admin-managed service catalogue
import { db } from "../firebase/app.js";
import { FEES, DESCRIPTIONS, loadRegistry, vatOf, totalOf, docsFor } from "../shared/services.js";

const MMSI = ["intl", "local1", "local2"];
const LABEL = { intl: "International Communication (MMSI & AA)", local1: "Local Communication-1 (MMSI)", local2: "Local Communication-2 (MMSI)" };
const CATEG = { intl: "International vessel", local1: "Local vessel (Category 1)", local2: "Local vessel (Category 2)" };

function el(tag, text, cls) { const n = document.createElement(tag); if (text != null) n.textContent = text; if (cls) n.className = cls; return n; }
function money(n) { return Number(n).toLocaleString("en-US") + " BDT"; }

await loadRegistry(db);
const box = document.getElementById("svc-cards");
box.textContent = "";
MMSI.forEach(function (key) {
  const f = FEES[key];
  const card = el("article", null, "svc");
  card.appendChild(el("h3", LABEL[key] || key));
  card.appendChild(el("p", DESCRIPTIONS[key] || ""));
  card.appendChild(el("p", "Category: " + (CATEG[key] || "-"), "small"));
  if (f) {
    const table = el("table", null, "tariff");
    const body = el("tbody");
    [["Application Processing Fee", money(f.application)], ["MMSI Allocation Fee (MMSIAF)", money(f.allocation)],
     ["VAT (Application & MMSIAF)", money(vatOf(f))], ["Security Deposit (Per Terminal)", money(f.deposit)]]
      .forEach(function (r) { const tr = el("tr"); tr.appendChild(el("th", r[0])); tr.appendChild(el("td", r[1])); body.appendChild(tr); });
    const tr = el("tr"); tr.appendChild(el("th", "Total payable in Demand Note")); const td = el("td"); td.appendChild(el("b", money(totalOf(f)))); tr.appendChild(td); body.appendChild(tr);
    table.appendChild(body);
    card.appendChild(table);
  } else card.appendChild(el("p", "Fee: to be confirmed by BTCL", "small"));
  const det = el("details");
  det.appendChild(el("summary", "Required documents"));
  const ol = el("ol", null, "small");
  docsFor(key).forEach(function (d) { const li = el("li", d[0] + (d[1] ? " (mandatory)" : "")); ol.appendChild(li); });
  det.appendChild(ol);
  card.appendChild(det);
  const p = el("p", null, "actions");
  const a = el("a", "Apply Now", "apply"); a.href = "application.html?service=" + key;
  p.appendChild(a); card.appendChild(p);
  box.appendChild(card);
});


// Value Added Services cards (fee FREE) — same card design as the MMSI services
const VAS = ["ownership", "namechange", "otherinfo", "imn"];
const VAS_LABEL = { ownership: "Vessel Ownership Change", namechange: "Vessel Name Change", otherinfo: "Other Information Change", imn: "Additional IMN Allotment" };
box.appendChild(el("h2", "Value Added Services (VAS) — Application fee: FREE"));
VAS.forEach(function (key) {
  const f = FEES[key] || { application: 0, allocation: 0, deposit: 0 };
  const card = el("article", null, "svc");
  card.appendChild(el("h3", VAS_LABEL[key]));
  card.appendChild(el("p", DESCRIPTIONS[key] || ""));
  card.appendChild(el("p", "Category: Value Added Service (VAS) · Application Fee: FREE", "small"));
  const table = el("table", null, "tariff");
  const tb = el("tbody");
  let vasRows;
  if (totalOf(f) === 0) vasRows = [["Total payable in Demand Note", "FREE"]];
  else {
    vasRows = [["Application Fee", "FREE"]];
    if (f.application) vasRows.push(["Processing Fee", money(f.application)]);
    if (f.allocation) vasRows.push(["Allocation Fee", money(f.allocation)]);
    if (f.deposit) vasRows.push(["Security Deposit (Per Terminal)", money(f.deposit)]);
    if (vatOf(f)) vasRows.push(["VAT 15%", money(vatOf(f))]);
    vasRows.push(["Total Payable", money(totalOf(f))]);
  }
  vasRows.forEach(function (r) { const tr = el("tr"); tr.appendChild(el("th", r[0])); tr.appendChild(el("td", r[1])); tb.appendChild(tr); });
  table.appendChild(tb); card.appendChild(table);
  const det = el("details");
  det.appendChild(el("summary", "Required documents"));
  const ol = el("ol", null, "small");
  docsFor(key).forEach(function (d) { ol.appendChild(el("li", d[0])); });
  det.appendChild(ol); card.appendChild(det);
  const p = el("p", null, "actions");
  const a2 = el("a", "Apply Now", "apply"); a2.href = "application.html?service=" + key;
  p.appendChild(a2); card.appendChild(p);
  box.appendChild(card);
});

// Tariff comparison table
const tbox = document.getElementById("tariff-box");
tbox.textContent = "";
tbox.appendChild(el("h2", "Tariff comparison"));
const wrap = el("div", null, "scroll");
const t = el("table", null, "tariff");
const thead = el("thead");
const hr = el("tr");
["Description", "International Communication", "Local Communication-1 (MMSI)", "Local Communication-2 (MMSI)"].forEach(function (h) { hr.appendChild(el("th", h)); });
thead.appendChild(hr); t.appendChild(thead);
const tb = el("tbody");
const rowsDef = [
  ["Service", function (k) { return k === "intl" ? "MMSI & AA" : "MMSI"; }],
  ["Application Processing Fee", function (k) { return money(FEES[k].application); }],
  ["MMSI Allocation Fee (MMSIAF)", function (k) { return money(FEES[k].allocation); }],
  ["Security Deposit (Per Terminal)", function (k) { return money(FEES[k].deposit); }],
  ["VAT (Application & MMSIAF)", function (k) { return money(vatOf(FEES[k])); }],
  ["Total Payable (Demand Note)", function (k) { return money(totalOf(FEES[k])); }]
];
rowsDef.forEach(function (r) {
  const tr = el("tr");
  const th = el("th", r[0]); th.scope = "row"; tr.appendChild(th);
  MMSI.forEach(function (k) { tr.appendChild(el("td", FEES[k] ? r[1](k) : "-")); });
  tb.appendChild(tr);
});
t.appendChild(tb); wrap.appendChild(t); tbox.appendChild(wrap);
