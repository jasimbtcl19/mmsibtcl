// Fee calculator: live amounts from the admin-managed service catalogue (services/{key})
import { db } from "../firebase/app.js";
import { $ } from "../applicant/common.js";
import { SERVICES, FEES, loadRegistry, vatOf, totalOf } from "../shared/services.js";

await loadRegistry(db).catch(function () {});
const svc = $("svc");
Object.keys(SERVICES).forEach(function (k) { svc.add(new Option(SERVICES[k], k)); });
const money = function (n) { return (Number(n) || 0).toLocaleString("en-US") + " BDT"; };

function calc() {
  const key = svc.value;
  const terms = Math.max(1, Math.min(10, parseInt($("term").value, 10) || 1));
  const base = FEES[key];
  const rows = $("rows");
  rows.textContent = "";
  $("fee-title").textContent = "Fee breakdown — " + (SERVICES[key] || key);
  const add = function (label, amount, cls) {
    const r = document.createElement("div"); r.className = "fee-row" + (cls ? " " + cls : "");
    const l = document.createElement("span"); l.textContent = label;
    const v = document.createElement("span"); v.textContent = amount;
    r.appendChild(l); r.appendChild(v); rows.appendChild(r);
  };
  if (!base) { add("Fee", "To be confirmed by BTCL"); $("apply").href = "services.html"; return; }
  const f = Object.assign({}, base, { deposit: (base.deposit || 0) * terms });
  if (totalOf(f) === 0) {
    add("Total payable in Demand Note", "FREE", "total");
    const note = document.createElement("p"); note.className = "small free-note"; note.textContent = "No application, allocation, VAT or security deposit fee."; rows.appendChild(note);
    $("fee-title").textContent = "Fee breakdown — " + (SERVICES[key] || key) + " (FREE service)";
    $("apply").href = "services.html#" + key;
    return;
  }
  add("Application Processing Fee", money(f.application));
  add("MMSI Allocation Fee (MMSIAF)", money(f.allocation));
  add("VAT 15% (Application & MMSIAF)", money(vatOf(f)));
  add("Security Deposit (Per Terminal) — " + terms + " terminal(s) × " + money(base.deposit || 0) + " (no VAT)", money(f.deposit));
  add("Total payable in Demand Note", money(totalOf(f)), "total");
  if (totalOf(f) === 0) $("fee-title").textContent = "Fee breakdown — " + (SERVICES[key] || key) + " (FREE service)";
  $("apply").href = "services.html#" + key;
}

svc.onchange = calc;
$("term").oninput = calc;
if (location.hash && SERVICES[location.hash.slice(1)]) svc.value = location.hash.slice(1);
calc();
