import { auth, db } from "../firebase/app.js";
import { $ } from "../applicant/common.js";
import { collection, getDocs, query, orderBy, limit } from "https://www.gstatic.com/firebasejs/13.2.0/firebase-firestore.js";

await auth.authStateReady();
const user = auth.currentUser;
const token = user ? await user.getIdTokenResult(true) : null;

if (!token || token.claims.role !== "superadmin") {
  location.replace("/dashboard.html");
} else {
  try {
    const emails = {};
    (await getDocs(collection(db, "users"))).forEach(function (d) { emails[d.id] = d.data().email; });
    // Newest 200 only, to stay within the free daily limits
    const snap = await getDocs(query(collection(db, "auditLogs"), orderBy("at", "desc"), limit(200)));
    const logs = snap.docs.map(function (d) { return d.data(); });
    const draw = function () {
      const word = $("search").value.trim().toLowerCase();
      $("rows").textContent = "";
      logs.forEach(function (log) {
        const who = emails[log.actorUid] || log.actorUid;
        if (!(log.action + " " + who).toLowerCase().includes(word)) return;
        const row = $("rows").insertRow();
        [log.at.toDate().toLocaleString("en-GB"), who, log.action, log.targetId].forEach(function (t) { row.insertCell().textContent = t; });
      });
    };
    $("search").oninput = draw;
    draw();
    $("panel").hidden = false;
    $("msg").textContent = "";
  } catch (error) {
    $("msg").textContent = "Could not load (" + error.code + ").";
  }
}
