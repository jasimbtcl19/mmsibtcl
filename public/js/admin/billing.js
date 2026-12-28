import { auth, db, getProfile } from "../firebase/app.js";
import { $ } from "../applicant/common.js";
import { collection, getDocs } from "https://www.gstatic.com/firebasejs/13.2.0/firebase-firestore.js";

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
