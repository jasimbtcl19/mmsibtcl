import { db } from "../firebase/app.js";
import { $, requireUser, button, SERVICES, FEES, vatOf, totalOf } from "./common.js";
import { notify } from "../shared/notify.js";
import { qrBox, trackUrl } from "../shared/qr.js";
import { collection, doc, getDoc, getDocs, query, where, writeBatch, setDoc, serverTimestamp } from "../vendor/firebase.js?v=3";

const user = await requireUser();

function add(tag, text) {
  const el = document.createElement(tag);
  el.textContent = text;
  $("sheet").appendChild(el);
  return el;
}

function date(value) {
  return value.toDate().toLocaleDateString("en-GB");
}

async function pay(note, method, success) {
  const paymentRef = success ? doc(db, "payments", note.id) : doc(collection(db, "payments"));
  const payment = {
    ownerUid: user.uid, demandNoteId: note.id, method: method, transactionRef: "SIM-" + Date.now(),
    amount: note.amount, result: success ? "Success" : "Failed", simulated: true, createdAt: serverTimestamp()
  };
  try {
    if (success) {
      const batch = writeBatch(db);
      batch.set(paymentRef, payment);
      batch.update(doc(db, "demandNotes", note.id), { status: "Paid", paidAt: serverTimestamp() });
      await batch.commit();
      notify(db, user.uid, "Payment successful", "Simulated payment of " + note.amount + " BDT for " + (note.dnNo || "your demand note") + " recorded. Payment verification is pending.", "applicant/demand-notes.html", note.id);
      await load();
      await open(Object.assign(note, { status: "Paid" }));
      $("msg").textContent = "Simulated payment successful.";
    } else {
      await setDoc(paymentRef, payment);
      $("msg").textContent = "Payment failed (simulated). You can try again.";
    }
  } catch (error) {
    $("msg").textContent = "Payment not recorded (" + error.code + ").";
  }
}

async function open(note) {
  document.body.classList.add("sheet-open");
  $("sheet").textContent = "";
  $("sheet").hidden = false;
  add("h2", note.status === "Paid" ? "Simulated Payment Receipt" : "Demand Note");
  [["Number", note.dnNo], ["Date", date(note.issuedAt)], ["Due date", date(note.dueAt)], ["Organisation", note.orgName],
   ["Vessel", note.vesselName], ["Service", SERVICES[note.serviceType]]]
    .forEach(function (f) { add("p", f[0] + ": " + f[1]); });
  // QR code: scan to open the tracking page for this application (login required)
  let refNo = "";
  if (note.applicationId) {
    const aSnap = await getDoc(doc(db, "applications", note.applicationId)).catch(function () { return null; });
    if (aSnap && aSnap.exists()) refNo = aSnap.data().referenceNo || "";
  }
  await qrBox($("sheet"), trackUrl(refNo), "Scan to track " + (refNo || note.dnNo || "this application"), 104);
  // Fee breakdown. 15% VAT is charged on the application and allocation fees only (not the security deposit).
  const f = FEES[note.serviceType];
  // Old notes issued before the VAT fix keep their stored amount (no breakdown)
  {
    const money = function (n) { return n.toLocaleString("en-US") + " Taka"; };
    const isFree = !!f && note.amount === totalOf(f) && totalOf(f) === 0;
    const rows = [];
    if (f && note.amount === totalOf(f) && !isFree) {
      rows.push(["Application Processing Fee", money(f.application)],
                ["MMSI Number Allocation Fee (MMSIAF)", money(f.allocation)],
                ["VAT (Application & MMSIAF)", money(vatOf(f))],
                ["Security Deposit", money(f.deposit)]);
    }
    rows.push(["Total Payable", isFree ? "FREE" : money(note.amount)]);
    const tbl = document.createElement("table"); tbl.className = "tariff";
    const tb = document.createElement("tbody");
    rows.forEach(function (r) {
      const tr = document.createElement("tr");
      const th = document.createElement("th"); th.textContent = r[0]; tr.appendChild(th);
      const td = document.createElement("td"); td.textContent = r[1]; tr.appendChild(td);
      tb.appendChild(tr);
    });
    tbl.appendChild(tb); $("sheet").appendChild(tbl);
    if (isFree) add("p", "No application, allocation, VAT or security deposit fee.").className = "free-note";
  }
  add("p", "Status: " + note.status);
  if (note.status === "Paid") {
    const snap = await getDoc(doc(db, "payments", note.id));
    const p = snap.data();
    add("p", "Transaction: " + p.transactionRef + " (" + p.method + ", " + date(p.createdAt) + ")");
    add("p", "SIMULATED - no money was collected.");
  } else {
    add("p", "SIMULATED payment only. Do not enter card or wallet details.");
    const select = document.createElement("select");
    select.setAttribute("aria-label", "Payment method");
    ["bKash", "Card", "SSLCommerz", "ekpay"].forEach(function (m) { select.add(new Option("Simulated " + m, m)); });
    $("sheet").appendChild(select);
    button($("sheet"), "Pay Now", function () {
      if (confirm("Confirm simulated payment of " + note.amount + " Taka?")) pay(note, select.value, true);
    });
    button($("sheet"), "Test a failed payment", function () { pay(note, select.value, false); });
  }
  button($("sheet"), "Print / Save as PDF", function () { window.print(); });
}

async function load() {
  const snap = await getDocs(query(collection(db, "demandNotes"), where("ownerUid", "==", user.uid)));
  $("rows").textContent = "";
  snap.forEach(function (d) {
    const note = Object.assign({ id: d.id }, d.data());
    const row = $("rows").insertRow();
    [note.dnNo, note.vesselName, note.amount + " Taka", note.status].forEach(function (t) { row.insertCell().textContent = t; });
    button(row.insertCell(), "Open", function () { open(note); });
  });
  if (snap.empty) $("rows").insertRow().insertCell().textContent = "No demand notes yet.";
}

try {
  await load();
  $("panel").hidden = false;
  $("msg").textContent = "";
} catch (error) {
  $("msg").textContent = "Could not load. Check the Firestore rules.";
}
