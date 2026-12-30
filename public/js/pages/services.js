// Services page: cards + tariff table rendered from the admin-managed service catalogue
import { db } from "../firebase/app.js";
import { FEES, DESCRIPTIONS, loadRegistry, vatOf, totalOf } from "../shared/services.js";

const MMSI = ["intl", "local1", "local2"];
const DOCS_INTL = [
  ["MMSI Service Application Form", true], ["Signed MMSI Application", true], ["Certificate of Provisional Registry", true],
  ["Continuous Synopsis Record and or Bill of Sale/Transfer Agreement", false], ["Newspaper Advertisement regarding change of name", false],
  ["Safety Equipment Certificate (SEC), Safety Radio Certificate (SRC), and Safety Construction Certificate (SCC).", false],
  ["Updated Trade Licence, Income Tax Certificate/Attestation, TIN Certificate, BIN Certificate, and a copy of the applicant's National Identity Card", false],
  ["Call Sign Allocation/Renewal Certificate.", true], ["Duly completed and signed updated Inmarsat SARF.", true],
  ["UNDERTAKING CUM GUARANTEE, on BDT 300 non-judicial stamp", true],
  ["Supporting organisational documents (as applicable): (a) company registration, MoA/AoA; (b) statutory order, act or ordinance; (c) project approval letter", false],
  ["Updated NOC of Due", false]
];
const DOCS_LOCAL = DOCS_INTL.filter(function (d, i) { return i !== 8; });
const LABEL = { intl: "International Communication (MMSI & AA)", local1: "Local Communication-1", local2: "Local Communication-2" };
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
    [["Application Processing Fee", money(f.application)], ["MMSI Number Allocation Fee (MMSIAF)", money(f.allocation)],
     ["VAT (15% on application + allocation fee only)", money(vatOf(f))], ["Security Deposit (per terminal) — no VAT", money(f.deposit)]]
      .forEach(function (r) { const tr = el("tr"); tr.appendChild(el("th", r[0])); tr.appendChild(el("td", r[1])); body.appendChild(tr); });
    if (f.handling) { const tr = el("tr"); tr.appendChild(el("th", "Handling Charge")); tr.appendChild(el("td", f.handling)); body.appendChild(tr); }
    const tr = el("tr"); tr.appendChild(el("th", "Total payable in Demand Note")); const td = el("td"); td.appendChild(el("b", money(totalOf(f)))); tr.appendChild(td); body.appendChild(tr);
    table.appendChild(body);
    card.appendChild(table);
  } else card.appendChild(el("p", "Fee: to be confirmed by BTCL", "small"));
  const det = el("details");
  det.appendChild(el("summary", "Required documents"));
  const ol = el("ol", null, "small");
  (key === "intl" ? DOCS_INTL : DOCS_LOCAL).forEach(function (d) { const li = el("li", d[0] + (d[1] ? " (mandatory)" : "")); ol.appendChild(li); });
  det.appendChild(ol);
  card.appendChild(det);
  const p = el("p", null, "actions");
  const a = el("a", "Apply Now", "apply"); a.href = "application.html?service=" + key;
  p.appendChild(a); card.appendChild(p);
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
["Description", "International Communication", "Local Communication-1", "Local Communication-2"].forEach(function (h) { hr.appendChild(el("th", h)); });
thead.appendChild(hr); t.appendChild(thead);
const tb = el("tbody");
const rowsDef = [
  ["Service", function (k) { return k === "intl" ? "MMSI & AA" : "MMSI"; }],
  ["Application Processing Fee", function (k) { return money(FEES[k].application); }],
  ["MMSI Number Allocation Fee (MMSIAF)", function (k) { return money(FEES[k].allocation); }],
  ["Security Deposit (Per Terminal)", function (k) { return money(FEES[k].deposit); }],
  ["Handling Charge", function (k) { return FEES[k].handling || "0 BDT"; }],
  ["VAT (15% on Application Processing Fee + MMSIAF only — not on security deposit)", function (k) { return money(vatOf(FEES[k])); }],
  ["Total Payable (Demand Note)", function (k) { return money(totalOf(FEES[k])); }]
];
rowsDef.forEach(function (r) {
  const tr = el("tr");
  const th = el("th", r[0]); th.scope = "row"; tr.appendChild(th);
  MMSI.forEach(function (k) { tr.appendChild(el("td", FEES[k] ? r[1](k) : "-")); });
  tb.appendChild(tr);
});
t.appendChild(tb); wrap.appendChild(t); tbox.appendChild(wrap);
