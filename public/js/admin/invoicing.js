import { auth, db, getProfile } from "../firebase/app.js";
import { $, button } from "../applicant/common.js";
import { calculate, round } from "./calc.js";
import { collection, doc, getDoc, getDocs, addDoc, updateDoc, deleteDoc, runTransaction, serverTimestamp } from "../vendor/firebase.js?v=3";

let user, rates = [], exchange = [], charges = [], invoices = [], fileData = null;
const today = new Date().toISOString().slice(0, 10);

function el(parent, tag, text) {
  const node = parent.appendChild(document.createElement(tag));
  node.textContent = text == null ? "" : text;
  return node;
}
function cells(body, values) {
  const row = body.insertRow();
  values.forEach(function (v) { row.insertCell().textContent = v; });
  return row;
}
const money = function (n) { return n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 }); };
async function all(name) {
  const snap = await getDocs(collection(db, name));
  return snap.docs.map(function (d) { return Object.assign({ id: d.id }, d.data()); });
}
function audit(action, targetId) {
  return addDoc(collection(db, "auditLogs"), { actorUid: user.uid, action: "BILLING_" + action, targetId: targetId, at: serverTimestamp() });
}
async function safely(action) {
  try { await action(); } catch (error) { console.error(error); $("msg").textContent = "Failed: " + (error.code || error.message); scrollTo(0, 0); }
}

// ---------- configuration ----------
async function loadConfig() {
  [rates, exchange, charges] = await Promise.all([all("billingRates"), all("exchangeRates"), all("billingCharges")]);
  $("rate-rows").textContent = "";
  rates.forEach(function (r) {
    const row = cells($("rate-rows"), [r.operator, r.ship, r.rate, r.terminals, r.from + (r.to ? " to " + r.to : ""), r.status]);
    button(row.insertCell(), r.status === "Active" ? "Deactivate" : "Activate", function () {
      safely(async function () {
        await updateDoc(doc(db, "billingRates", r.id), { status: r.status === "Active" ? "Inactive" : "Active" });
        await audit("RATE_STATUS", r.id);
        await loadConfig();
      });
    });
  });
  $("charge-rows").textContent = "";
  charges.forEach(function (c) {
    const row = cells($("charge-rows"), [c.name, c.value + (c.type === "Percentage" ? "%" : " " + c.currency), c.basis, c.from, c.status]);
    const actions = row.insertCell();
    button(actions, "Edit", function () {
      const value = Number(prompt("New value for " + c.name, c.value));
      if (value >= 0) safely(async function () { await updateDoc(doc(db, "billingCharges", c.id), { value: value }); await audit("CHARGE_EDIT", c.id); await loadConfig(); });
    });
    button(actions, c.status === "Active" ? "Deactivate" : "Activate", function () {
      safely(async function () { await updateDoc(doc(db, "billingCharges", c.id), { status: c.status === "Active" ? "Inactive" : "Active" }); await audit("CHARGE_STATUS", c.id); await loadConfig(); });
    });
    button(actions, "Remove", function () {
      if (confirm("Remove " + c.name + "? Old invoices keep it.")) safely(async function () { await deleteDoc(doc(db, "billingCharges", c.id)); await audit("CHARGE_REMOVE", c.id); await loadConfig(); });
    });
  });
  const fx = currentFx();
  $("fx-now").textContent = fx ? "Current: " + fx.rate + " BDT (from " + fx.from + ")" : "No exchange rate yet.";
  const chosen = $("op").value;
  $("op").textContent = "";
  [...new Set(rates.map(function (r) { return r.operator; }))].forEach(function (o) { $("op").add(new Option(o, o)); });
  if (chosen) $("op").value = chosen;
  shipOptions();
}
function currentFx() {
  return exchange.filter(function (x) { return x.from <= today; })
    .sort(function (a, b) { return (b.from + b.createdAt.seconds).localeCompare(a.from + a.createdAt.seconds); })[0];
}
function activeRates() {
  const date = $("fdate").value || today;
  return rates.filter(function (r) { return r.operator === $("op").value && r.status === "Active" && r.from <= date && (!r.to || r.to >= date); });
}
function shipOptions() {
  $("ship-add").textContent = "";
  $("ship-add").add(new Option("Select a ship", ""));
  activeRates().forEach(function (r) { $("ship-add").add(new Option(r.ship, r.id)); });
}

function formSaver(formId, name, read, action) {
  $(formId).onsubmit = function (event) {
    event.preventDefault();
    safely(async function () {
      const ref = await addDoc(collection(db, name), Object.assign(read(), { createdBy: user.uid, createdAt: serverTimestamp() }));
      await audit(action, ref.id);
      event.target.reset();
      $("msg").textContent = "Saved.";
      await loadConfig();
    });
  };
}
const v = function (id) { return $(id).value.trim(); };

// ---------- reading the foreign invoice ----------
async function readText(file) {
  const Tesseract = (await import("https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.esm.min.js")).default;
  const ocr = async function (image) {
    const worker = await Tesseract.createWorker("eng");
    const result = await worker.recognize(image);
    await worker.terminate();
    return result.data.text;
  };
  if (file.type !== "application/pdf") return ocr(file);
  const pdfjs = await import("https://cdn.jsdelivr.net/npm/pdfjs-dist@4.10.38/build/pdf.min.mjs");
  pdfjs.GlobalWorkerOptions.workerSrc = "https://cdn.jsdelivr.net/npm/pdfjs-dist@4.10.38/build/pdf.worker.min.mjs";
  const pdf = await pdfjs.getDocument({ data: await file.arrayBuffer() }).promise;
  let text = "";
  for (let n = 1; n <= pdf.numPages; n++) {
    const page = await pdf.getPage(n);
    const content = await page.getTextContent();
    let part = content.items.map(function (i) { return i.str + (i.hasEOL ? "\n" : " "); }).join("");
    if (part.trim().length < 30) { // scanned page: turn it into a picture first
      const view = page.getViewport({ scale: 2 });
      const canvas = document.createElement("canvas");
      canvas.width = view.width;
      canvas.height = view.height;
      await page.render({ canvasContext: canvas.getContext("2d"), viewport: view }).promise;
      part = await ocr(canvas);
    }
    text += part + "\n";
  }
  return text;
}

// Suggestions only. The person must check every value.
function suggest(text) {
  const find = function (re) { const m = text.match(re); return m ? m[1] : ""; };
  $("fno").value = find(/invoice\s*(?:no|number|#)\.?\s*[:#]?\s*([A-Z0-9\-\/]+)/i);
  $("fdate").value = find(/(\d{4}-\d{2}-\d{2})/);
  $("ftotal").value = find(/(?:grand\s+total|total\s+(?:amount|due)|amount\s+due)[^\d]*([\d,]+(?:\.\d+)?)/i).replace(/,/g, "");
  const low = text.toLowerCase();
  const found = rates.find(function (r) { return low.includes(r.operator.toLowerCase()); });
  if (found) $("op").value = found.operator;
  shipOptions();
  $("ship-rows").textContent = "";
  activeRates().filter(function (r) { return low.includes(r.ship.toLowerCase()); }).forEach(addShip);
}

function addShip(rate) {
  if ([...$("ship-rows").rows].some(function (r) { return r.dataset.id === rate.id; })) return;
  const row = $("ship-rows").insertRow();
  row.dataset.id = rate.id;
  row.insertCell().textContent = rate.ship;
  const inputs = [["grt", ""], ["rate", rate.rate], ["usd", ""], ["terminals", rate.terminals]].map(function (f) {
    const input = el(row.insertCell(), "input");
    input.type = "number";
    input.step = f[0] === "terminals" ? "1" : "any";
    input.min = "0";
    input.name = f[0];
    input.value = f[1];
    input.setAttribute("aria-label", f[0] + " for " + rate.ship);
    return input;
  });
  inputs[0].oninput = inputs[1].oninput = function () {
    if (inputs[0].value) inputs[2].value = round(Number(inputs[0].value) * Number(inputs[1].value));
  };
  button(row.insertCell(), "Remove", function () { row.remove(); });
}

// ---------- invoice ----------
function sheet(target, inv) {
  const box = el(target, "div");
  box.className = "box invoice";
  const head = el(box, "div");
  ["assets/gov.png", "assets/btcl.png"].forEach(function (src) { const img = el(head, "img"); img.src = "/" + src; img.alt = ""; img.style.height = "48px"; });
  el(box, "h2", "Bangladesh Telecommunications Company Limited (BTCL)");
  el(box, "p", "37/E, Telejogajog Bhaban, Eskaton Garden, Dhaka-1000");
  el(box, "h3", "INVOICE " + (inv.number || "(" + inv.status + " - not yet issued)"));
  [["Invoice date", inv.issuedAt ? inv.issuedAt.toDate().toLocaleDateString("en-GB") : "-"], ["Billing period", inv.period], ["Customer", inv.customerName], ["Address", inv.customerAddress],
   ["Foreign operator", inv.operator + " (invoice " + inv.foreignNo + ", " + inv.foreignDate + ")"], ["Exchange rate", "1 USD = " + inv.fx + " BDT"], ["Due date", inv.due]]
    .forEach(function (f) { el(box, "p", f[0] + ": " + f[1]); });
  const table = el(el(box, "div"), "table");
  table.className = "tariff";
  table.parentElement.className = "scroll";
  const head2 = table.createTHead().insertRow();
  ["Ship / MMSI", "GRT", "USD/ton", "Terminals", "Foreign billing USD", "Per terminal USD", "Per terminal BDT", "Amount BDT"].forEach(function (t) { el(head2, "th", t); });
  const body = table.createTBody();
  inv.ships.forEach(function (s) { cells(body, [s.name + " " + (s.info || ""), s.grt || "-", s.rate, s.terminals, money(s.usd), money(s.perUsd), money(s.perBdt), money(s.bdt)]); });
  el(box, "p", "Ships: " + inv.ships.length + " | Terminals: " + inv.terminals + " | Foreign billing: USD " + money(inv.totalUsd));
  el(box, "p", "Subtotal: BDT " + money(inv.subtotalBdt));
  inv.charges.forEach(function (c) { el(box, "p", c.name + (c.type === "Percentage" ? " (" + c.value + "%)" : "") + ": BDT " + money(c.amountBdt)); });
  el(box, "h3", "Total payable: BDT " + money(inv.totalBdt));
  el(box, "p", "Payment instructions: " + (inv.instructions || "To be provided by BTCL"));
  el(box, "p", "Authorized signature: ______________________");
  const q = el(box, "div"); q.style.margin = "8px 0";
  const payload = "BTCL MMSI invoice " + (inv.number || "(preview)") + " | Total BDT " + money(inv.totalBdt) + " | https://mmsibtcl.web.app/";
  import("../shared/qr.js").then(function (m) { return m.qrBox(q, payload, "Scan for invoice summary", 88); }).catch(function () {});
  return box;
}

$("calc").onclick = function () {
  const fx = currentFx();
  if (!$("verified").checked) { $("msg").textContent = "Tick the box to confirm you checked the figures."; return scrollTo(0, 0); }
  if (!fx || !v("fno") || !v("fdate") || !v("period") || !v("due") || !$("ship-rows").rows.length) { $("msg").textContent = "Need an exchange rate, invoice number, date, period, due date and at least one ship."; return scrollTo(0, 0); }
  const ships = [...$("ship-rows").rows].map(function (row) {
    const r = rates.find(function (x) { return x.id === row.dataset.id; });
    const n = function (name) { return Number(row.querySelector('[name="' + name + '"]').value); };
    return { name: r.ship, info: r.info, customer: r.customer, address: r.address, grt: n("grt"), rate: n("rate"), usd: n("usd"), terminals: n("terminals") };
  });
  if (ships.some(function (s) { return !(s.usd > 0) || !(s.terminals >= 1) || !Number.isInteger(s.terminals); })) { $("msg").textContent = "Each ship needs an amount and a whole number of terminals."; return scrollTo(0, 0); }
  const usd = round(ships.reduce(function (t, s) { return t + s.usd; }, 0));
  if (v("ftotal") && Math.abs(usd - Number(v("ftotal"))) > 0.01 && !confirm("Ships add up to USD " + usd + " but the foreign invoice total is " + v("ftotal") + ". Continue?")) return;
  if (invoices.some(function (i) { return i.operator === $("op").value && i.foreignNo === v("fno") && i.status !== "Cancelled"; }) && !confirm("This foreign invoice was already used. Continue?")) return;
  const active = charges.filter(function (c) { return c.status === "Active" && c.from <= today; });
  $("preview-list").textContent = "";
  // One customer invoice for each customer
  [...new Set(ships.map(function (s) { return s.customer; }))].forEach(function (customer) {
    const own = ships.filter(function (s) { return s.customer === customer; });
    const inv = Object.assign(calculate(own, fx.rate, active), { status: "Draft", number: "", operator: $("op").value, foreignNo: v("fno"), foreignDate: v("fdate"),
      period: v("period"), due: v("due"), instructions: v("instructions"), customerName: customer, customerAddress: own[0].address, fx: fx.rate, paidBdt: 0 });
    const box = sheet($("preview-list"), inv);
    button(box, "Save as Draft", function () {
      this.disabled = true;
      safely(async function () {
        const ref = await addDoc(collection(db, "invoices"), Object.assign({}, inv, { createdBy: user.uid, createdAt: serverTimestamp() }));
        if (fileData) await addDoc(collection(db, "billingFiles"), Object.assign({ invoiceId: ref.id, rawText: $("raw").textContent.slice(0, 20000) }, fileData));
        await audit("INVOICE_CREATE", ref.id);
        $("msg").textContent = "Draft saved. Open Invoices and Reports to approve it.";
        box.remove();
        await loadInvoices();
        scrollTo(0, 0);
      });
    });
  });
};

async function setStatus(inv, status) {
  const data = { status: status, updatedAt: serverTimestamp(), updatedBy: user.uid };
  if (status === "Approved") data.approvedBy = user.uid;
  if (status === "Partially Paid") {
    const paid = Number(prompt("Amount paid so far (BDT)", inv.paidBdt));
    if (!(paid > 0 && paid < inv.totalBdt)) return;
    data.paidBdt = round(paid);
  }
  if (status === "Paid") data.paidBdt = inv.totalBdt;
  const ref = doc(db, "invoices", inv.id);
  if (status === "Issued") {
    // The number and the status change together, so numbers are never repeated
    await runTransaction(db, async function (t) {
      const counter = doc(db, "counters", "invoice");
      const snap = await t.get(counter);
      const next = snap.exists() ? snap.data().last + 1 : 1;
      t.set(counter, { last: next });
      t.update(ref, Object.assign(data, { number: "BTCL-INV-" + new Date().getFullYear() + "-" + String(next).padStart(5, "0"), issuedAt: serverTimestamp(), issuedBy: user.uid }));
    });
  } else await updateDoc(ref, data);
  await audit("INVOICE_" + status.toUpperCase().replace(" ", "_"), inv.id);
  await loadInvoices();
}

const NEXT = { "Draft": ["Pending Review", "Cancelled"], "Pending Review": ["Approved", "Cancelled"], "Approved": ["Issued", "Cancelled"],
  "Issued": ["Partially Paid", "Paid", "Overdue", "Cancelled"], "Partially Paid": ["Partially Paid", "Paid", "Overdue"], "Overdue": ["Partially Paid", "Paid", "Cancelled"] };

function drawInvoices() {
  const word = v("search").toLowerCase();
  $("inv-rows").textContent = "";
  invoices.filter(function (i) {
    const text = [i.number, i.customerName, i.operator, i.period, i.foreignDate, i.issuedAt ? i.issuedAt.toDate().toISOString().slice(0, 10) : ""].concat(i.ships.map(function (s) { return s.name; })).join(" ").toLowerCase();
    return text.includes(word) && ($("status-filter").value === "All" || i.status === $("status-filter").value);
  }).forEach(function (i) {
    const row = cells($("inv-rows"), [i.number || "-", i.customerName, i.period, money(i.totalBdt), i.status]);
    const actions = row.insertCell();
    button(actions, "View / Print", function () {
      $("sheet").textContent = "";
      button(sheet($("sheet"), i), "Print / Save as PDF", function () { document.body.classList.add("sheet-open"); window.print(); setTimeout(function () { document.body.classList.remove("sheet-open"); }, 800); });
      $("sheet").scrollIntoView();
    });
    (NEXT[i.status] || []).forEach(function (s) {
      button(actions, s, function () { if (confirm("Set this invoice to " + s + "?")) safely(function () { return setStatus(i, s); }); });
    });
  });
  const live = invoices.filter(function (i) { return ["Issued", "Partially Paid", "Paid", "Overdue"].includes(i.status); });
  const total = function (f) { return round(live.reduce(function (t, i) { return t + f(i); }, 0)); };
  const billed = total(function (i) { return i.totalBdt; });
  const paid = total(function (i) { return i.paidBdt; });
  const named = function (re) { return total(function (i) { return i.charges.filter(function (c) { return re.test(c.name); }).reduce(function (t, c) { return t + c.amountBdt; }, 0); }); };
  $("stats").textContent = "";
  el($("stats"), "h2", "Summary of issued invoices");
  [["Foreign operator billing (USD)", money(total(function (i) { return i.totalUsd; }))], ["Billing amount before charges (BDT)", money(total(function (i) { return i.subtotalBdt; }))],
   ["Ships", new Set(live.flatMap(function (i) { return i.ships.map(function (s) { return s.name; }); })).size], ["Billable terminal lines", total(function (i) { return i.terminals; })],
   ["Service charges (BDT)", money(named(/service/i))], ["VAT and taxes (BDT)", money(named(/vat|tax|duty/i))], ["Total customer billing (BDT)", money(billed)], ["Paid (BDT)", money(paid)], ["Outstanding (BDT)", money(round(billed - paid))]]
    .forEach(function (r) { el($("stats"), "p", r[0] + ": " + r[1]); });
}
async function loadInvoices() {
  invoices = (await all("invoices")).sort(function (a, b) { return b.createdAt.seconds - a.createdAt.seconds; });
  drawInvoices();
}

// ---------- start ----------
await auth.authStateReady();
user = auth.currentUser;
const token = user ? await user.getIdTokenResult(true) : null;
const profile = user ? await getProfile(user.uid) : null;
if (!token || !(token.claims.role === "superadmin" || (profile && profile.status === "active" && profile.role === "revenue"))) {
  location.replace("/dashboard.html");
} else {
  formSaver("rate-form", "billingRates", function () {
    return { operator: v("r-op"), ship: v("r-ship"), info: v("r-info"), customer: v("r-cust"), address: v("r-addr"), terminals: parseInt(v("r-term"), 10), rate: Number(v("r-rate")), from: v("r-from"), to: v("r-to"), remarks: v("r-remarks"), status: "Active" };
  }, "RATE_CREATE");
  formSaver("fx-form", "exchangeRates", function () { return { rate: Number(v("x-rate")), from: v("x-from"), remarks: v("x-remarks") }; }, "EXCHANGE_RATE");
  formSaver("charge-form", "billingCharges", function () {
    return { name: v("c-name"), type: v("c-type"), value: Number(v("c-value")), basis: v("c-basis"), currency: v("c-cur"), category: v("c-cat"), from: v("c-from"), status: "Active" };
  }, "CHARGE_CREATE");
  $("op").onchange = function () { shipOptions(); $("ship-rows").textContent = ""; };
  $("ship-add").onchange = function () { const r = rates.find(function (x) { return x.id === $("ship-add").value; }); if (r) addShip(r); };
  $("search").oninput = $("status-filter").onchange = drawInvoices;
  $("file").onchange = function () {
    const file = $("file").files[0];
    if (!file) return;
    safely(async function () {
      $("ocr-state").textContent = "Reading the file… a scanned file can take a minute.";
      // The free database keeps only small files; larger ones keep their details only
      const data = file.size <= 500 * 1024 ? await new Promise(function (ok) { const r = new FileReader(); r.onload = function () { ok(r.result); }; r.readAsDataURL(file); }) : "";
      fileData = { fileName: file.name, size: file.size, data: data, uploadedBy: user.uid };
      try {
        const text = await readText(file);
        $("raw").textContent = text;
        suggest(text);
        $("ocr-state").textContent = "Done. Check every value below; add missing ships yourself.";
      } catch (error) {
        console.error(error);
        $("ocr-state").textContent = "Could not read the file. Enter the values by hand.";
      }
    });
  };
  $("csv").onclick = function () {
    const safeText = function (x) { let t = String(x); if (/^[=+\-@]/.test(t)) t = "'" + t; return '"' + t.replace(/"/g, '""') + '"'; };
    const rows = [["Invoice", "Status", "Period", "Customer", "Ship", "Terminals", "Foreign USD", "Per terminal USD", "Per terminal BDT", "Ship BDT"]];
    invoices.forEach(function (i) { i.ships.forEach(function (s) { rows.push([i.number, i.status, i.period, i.customerName, s.name, s.terminals, s.usd, s.perUsd, s.perBdt, s.bdt]); }); });
    const link = document.createElement("a");
    link.href = URL.createObjectURL(new Blob(["\ufeff" + rows.map(function (r) { return r.map(safeText).join(","); }).join("\r\n")], { type: "text/csv" }));
    link.download = "ship-billing.csv";
    link.click();
  };
  safely(async function () {
    await loadConfig();
    await loadInvoices();
    const vessels = await all("vessels");
    $("r-vessel").add(new Option("Select (optional)", ""));
    vessels.forEach(function (x) { $("r-vessel").add(new Option(x.vesselName, x.id)); });
    $("r-vessel").onchange = function () {
      const x = vessels.find(function (y) { return y.id === $("r-vessel").value; });
      if (!x) return;
      safely(async function () {
        const a = await getDoc(doc(db, "applicants", x.ownerUid));
        $("r-ship").value = x.vesselName;
        $("r-info").value = x.callSign || x.registrationNo || "";
        $("r-cust").value = a.exists() ? a.data().organisationName : "";
        $("r-addr").value = a.exists() ? a.data().address : "";
      });
    };
    $("panel").hidden = false;
    $("msg").textContent = "";
  });
}
