// Pricelist for the design samples (real numbers, static — no Firestore)
const FEES = {
  intl: { app: 5000, alloc: 30000, dep: 100000 },
  local1: { app: 4000, alloc: 20000, dep: 0 },
  local2: { app: 2000, alloc: 5000, dep: 0 }
};
const NAMES = {
  intl: "International Communication (MMSI & AA)",
  local1: "Local Communication-1 (MMSI)",
  local2: "Local Communication-2 (MMSI)",
  ownership: "Vessel Ownership Change",
  namechange: "Vessel Name Change",
  otherinfo: "Other Information Change",
  imn: "Additional IMN Allotment"
};
const money = function (n) { return Number(n).toLocaleString("en-US") + " BDT"; };

document.querySelectorAll(".calc").forEach(function (root) {
  const sel = root.querySelector(".svc");
  const term = root.querySelector(".term");
  if (!sel) return;
  Object.keys(NAMES).forEach(function (k) { const o = document.createElement("option"); o.value = k; o.textContent = NAMES[k]; sel.appendChild(o); });
  const out = function (name) { return root.querySelectorAll('[data-out="' + name + '"]'); };
  function set(name, text) { out(name).forEach(function (e) { e.textContent = text; }); }

  function update() {
    const key = sel.value;
    const f = FEES[key];
    root.classList.toggle("is-free", !f);
    set("svcName", NAMES[key] || key);
    if (!f) {
      set("total", "FREE");
      set("totalPlain", "FREE");
      return;
    }
    const terms = Math.max(1, Math.min(10, parseInt(term && term.value, 10) || 1));
    if (term) term.value = terms;
    const dep = f.dep * terms;
    const vat = Math.round((f.app + f.alloc) * 0.15);
    const total = f.app + f.alloc + vat + dep;
    set("app", money(f.app));
    set("alloc", money(f.alloc));
    set("vat", money(vat));
    set("dep", money(dep));
    set("depNote", "× " + terms + " terminal" + (terms > 1 ? "s" : "") + " @ " + money(f.dep));
    set("total", money(total));
    set("totalPlain", money(total));
  }
  sel.onchange = update;
  if (term) term.oninput = update;
  root.querySelectorAll("[data-act]").forEach(function (b) {
    b.onclick = function () {
      if (!term) return;
      const v = Math.max(1, Math.min(10, (parseInt(term.value, 10) || 1) + (b.dataset.act === "plus" ? 1 : -1)));
      term.value = v; update();
    };
  });
  // pre-select from the query string (?svc=local1) for easy demo links
  const q = new URLSearchParams(location.search).get("svc");
  if (q && NAMES[q]) sel.value = q;
  update();
});
