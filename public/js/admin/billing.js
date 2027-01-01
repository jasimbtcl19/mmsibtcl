import { auth, db, getProfile } from "../firebase/app.js";
import { $ } from "../applicant/common.js";
import { collection, getDocs } from "../vendor/firebase.js?v=3";
import { statCard } from "../shared/dash.js";

await auth.authStateReady();
const user = auth.currentUser;
const token = user ? await user.getIdTokenResult(true) : null;
const profile = user ? await getProfile(user.uid) : null;
const staff = token && (token.claims.role === "superadmin" || (profile && profile.status === "active" && ["admin", "officer"].includes(profile.role)));

if (!staff) {
  location.replace("/dashboard.html");
} else {
  try {
    const notes = await getDocs(collection(db, "demandNotes"));
    const payments = await getDocs(collection(db, "payments"));
    const paid = {};
    payments.forEach(function (d) { if (d.data().result === "Success") paid[d.id] = d.data(); });
    // Infographic summary cards
    let totalAmount = 0, paidAmount = 0, awaiting = 0, awaitingAmount = 0, paidCount = 0;
    notes.forEach(function (d2) {
      const n2 = d2.data(); const amt = Number(n2.amount) || 0; totalAmount += amt;
      if (n2.status === "Paid" || paid[d2.id]) { paidCount++; paidAmount += amt; }
      else { awaiting++; awaitingAmount += amt; }
    });
    const tileBox = $("tiles");
    if (tileBox) [
      { icon: "\uD83E\uDDFE", label: "Demand notes", value: String(notes.size), sub: paidCount + " paid \u00B7 " + awaiting + " awaiting", tone: "blue" },
      { icon: "\u2705", label: "Collected (simulated)", value: Math.round(paidAmount).toLocaleString("en-US") + " BDT", sub: paidCount + " payment(s)", tone: "green" },
      { icon: "\u23F3", label: "Awaiting payment", value: Math.round(awaitingAmount).toLocaleString("en-US") + " BDT", sub: awaiting + " note(s)", tone: awaiting ? "orange" : "grey" },
      { icon: "\uD83D\uDCC4", label: "Total billed", value: Math.round(totalAmount).toLocaleString("en-US") + " BDT", sub: "All demand notes", tone: "purple" }
    ].forEach(function (o) { tileBox.appendChild(statCard(o)); });
    notes.forEach(function (d) {
      const n = d.data();
      const p = paid[d.id];
      const row = $("rows").insertRow();
      [n.dnNo, n.orgName, n.amount + " Taka", n.status, p ? p.transactionRef + " (" + p.method + ")" : "-"]
        .forEach(function (t) { row.insertCell().textContent = t; });
    });
    $("panel").hidden = false;
    $("msg").textContent = "";
  } catch (error) {
    $("msg").textContent = "Could not load. Check the Firestore rules.";
  }
}
