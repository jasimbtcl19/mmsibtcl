import { auth, db } from "../firebase/app.js";
import { $ } from "../applicant/common.js";
import { collection, getDocs, query, orderBy, limit } from "../vendor/firebase.js?v=3";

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
    let page = 0;
    const PER = 50;
    const T = function (s) { return (window.mmsiLang && window.mmsiLang.T) ? window.mmsiLang.T(s) : s; };

    const labels = ["Time", "User", "Action", "Record ID"];
    const draw = function () {
      const word = $("search").value.trim().toLowerCase();
      $("rows").textContent = "";
      const list = logs.filter(function (log) {
        const who = emails[log.actorUid] || log.actorUid;
        return (log.action + " " + who).toLowerCase().includes(word);
      });
      const pages = Math.max(1, Math.ceil(list.length / PER));
      if (page >= pages) page = pages - 1;
      list.slice(page * PER, page * PER + PER).forEach(function (log) {
        const who = emails[log.actorUid] || log.actorUid;
        const row = $("rows").insertRow();
        [log.at.toDate().toLocaleString("en-GB"), who, log.action, log.targetId].forEach(function (t, k) { const td = row.insertCell(); td.textContent = t; td.dataset.label = labels[k]; });
      });
      if (!list.length) { const r = $("rows").insertRow(); const td = r.insertCell(); td.colSpan = 4; td.textContent = "No records."; }
      const box = $("pager"); if (!box) return;
      box.textContent = "";
      const info = document.createElement("span"); info.textContent = T("Page") + " " + (page + 1) + " " + T("of") + " " + pages + " \u00B7 " + list.length + " " + T("log(s)");
      const prev = document.createElement("button"); prev.type = "button"; prev.textContent = "\u2190 " + T("Previous"); prev.disabled = page === 0; prev.onclick = function () { page--; draw(); };
      const next = document.createElement("button"); next.type = "button"; next.textContent = T("Next") + " \u2192"; next.disabled = page >= pages - 1; next.onclick = function () { page++; draw(); };
      box.appendChild(prev); box.appendChild(info); box.appendChild(next);
    };
    $("search").oninput = function () { page = 0; draw(); };
    draw();
    $("panel").hidden = false;
    $("msg").textContent = "";
  } catch (error) {
    $("msg").textContent = "Could not load (" + error.code + ").";
  }
}
