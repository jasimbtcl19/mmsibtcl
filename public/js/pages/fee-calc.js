// Fee calculator: live amounts from the admin-managed service catalogue (services/{key})
import { db } from "../firebase/app.js";
import { $ } from "../applicant/common.js";
import { SERVICES, FEES, loadRegistry, vatOf, totalOf } from "../shared/services.js";

await loadRegistry(db).catch(function () {});
const svc = $("svc");
Object.keys(SERVICES).forEach(function (k) { svc.add(new Option(SERVICES[k], k)); });
const money = function (n) { return (Number(n) || 0).toLocaleString("en-US") + " BDT"; };
const txt = function (id, value) { const e = $(id); if (e) e.textContent = value; };
const T = function (x) { return (window.mmsiLang && window.mmsiLang.T) ? window.mmsiLang.T(x) : x; };

function calc() {
  const key = svc.value;
  const terms = Math.max(1, Math.min(10, parseInt($("term").value, 10) || 1));
  $("term").value = terms;
  const base = FEES[key];
  const name = SERVICES[key] || key;
  const breakdown = $("breakdown"), totalBar = $("totalBar"), freeStrip = $("freeStrip"), termWrap = $("termWrap");
  txt("svc-name", name);
  $("apply").href = "services.html#" + key;

  if (!base) {
    // Fee not set by BTCL yet
    breakdown.hidden = true; totalBar.hidden = true; freeStrip.hidden = false; termWrap.hidden = true;
    txt("freeLab", T("Fee to be confirmed by BTCL")); txt("freeVal", "—");
    return;
  }
  const f = Object.assign({}, base, { deposit: (base.deposit || 0) * terms });
  const total = totalOf(f);

  if (total === 0) {
    // FREE service (VAS / Termination) — single FREE band, no breakdown rows
    breakdown.hidden = true; totalBar.hidden = true; freeStrip.hidden = false; termWrap.hidden = true;
    txt("freeLab", T("Total payable in Demand Note")); txt("freeVal", T("FREE"));
    txt("svc-name", name + " · " + T("FREE service"));
    return;
  }
  breakdown.hidden = false; totalBar.hidden = false; freeStrip.hidden = true; termWrap.hidden = false;
  [[ "f-app", f.application ], [ "f-alloc", f.allocation ], [ "f-vat", vatOf(f) ], [ "f-dep", f.deposit ]].forEach(function (x) {
    const e = $(x[0]); if (!e) return;
    e.textContent = money(x[1]);
    if (e.parentElement) e.parentElement.hidden = x[1] === 0;
  });
  txt("f-depnote", "× " + terms + " " + T(terms > 1 ? "terminals" : "terminal") + ((base.deposit || 0) > 0 ? " @ " + money(base.deposit) : ""));
  txt("f-total", money(total));
}

svc.onchange = calc;
$("term").oninput = calc;
["term-minus", "term-plus"].forEach(function (id) {
  const b = $(id);
  if (b) b.onclick = function () {
    const v = Math.max(1, Math.min(10, (parseInt($("term").value, 10) || 1) + (id === "term-plus" ? 1 : -1)));
    $("term").value = v;
    calc();
  };
});
if (location.hash && SERVICES[location.hash.slice(1)]) svc.value = location.hash.slice(1);
calc();
