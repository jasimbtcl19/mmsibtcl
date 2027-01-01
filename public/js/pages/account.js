// Customer dashboard: applications, progress, vessels, MMSI numbers, demand notes, payments, documents
import { auth, db, getProfile } from "../firebase/app.js";
import { collection, getDocs, query, where, doc, getDoc, updateDoc } from "../vendor/firebase.js?v=3";
import { signOut, sendEmailVerification } from "../vendor/firebase.js?v=3";
import { SERVICES, FEES, loadRegistry } from "../shared/services.js";
import { statusLabel } from "../shared/timeline.js";

const box = document.getElementById("account");
const dash = document.getElementById("dash");
function el(tag, text, cls) { const n = document.createElement(tag); if (text != null) n.textContent = text; if (cls) n.className = cls; return n; }
function date(ts) { return ts && ts.toDate ? ts.toDate().toLocaleDateString("en-GB") : "-"; }
function money(n) { return (Number(n) || 0).toLocaleString("en-US") + " BDT"; }
function link(parent, href, text) { const a = el("a", text); a.href = href; parent.appendChild(a); return a; }
function section(parent, title) { const s = el("div", null, "box"); s.appendChild(el("h2", title)); parent.appendChild(s); return s; }
function table(parent, heads) {
  const wrap = el("div", null, "scroll");
  const t = el("table", null, "tariff");
  const tr = el("tr");
  heads.forEach(function (h) { const th = el("th", h); tr.appendChild(th); });
  const thead = el("thead"); thead.appendChild(tr); t.appendChild(thead);
  const tb = el("tbody"); t.appendChild(tb); wrap.appendChild(t); parent.appendChild(wrap);
  return tb;
}
function row(tb, cells) { const tr = el("tr"); cells.forEach(function (c) { const td = el("td"); if (c instanceof Node) td.appendChild(c); else td.textContent = c; tr.appendChild(td); }); tb.appendChild(tr); }

await auth.authStateReady();
const user = auth.currentUser;
if (!user) {
  location.replace("login.html");
} else {
  const token = await user.getIdTokenResult(true);
  const profile = await getProfile(user.uid);
  if (profile && profile.status === "inactive") { await signOut(auth); location.replace("login.html"); }
  const role = token.claims.role || (profile && profile.role) || "applicant";
  // Organization approval / email verification gate (legacy accounts without an organization keep working)
  if (role === "applicant") {
    let orgOk = true;
    try {
      if (profile && profile.status === "pending") orgOk = false;
      else { const gate = await import("../shared/org.js"); orgOk = await gate.orgAllowsAccess(user.uid, profile); }
    } catch (error) { orgOk = true; }
    if (!orgOk) { location.replace("/pending.html"); await new Promise(function () {}); }
  }
  box.textContent = "";
  box.appendChild(el("h2", "Welcome, " + (profile && profile.name ? profile.name : (user.displayName || user.email))));
  box.appendChild(el("p", "Email: " + user.email));
  box.appendChild(el("p", "Role: " + role));
  if (user.emailVerified) box.appendChild(el("p", "Email verified"));
  else {
    box.appendChild(el("p", "Email not verified. Open the link we sent, then log in again."));
    const resend = el("button", "Send verification email again");
    resend.onclick = async function () {
      resend.disabled = true;
      try { await sendEmailVerification(user); resend.textContent = "Sent. Check your inbox."; }
      catch (error) { resend.textContent = "Could not send. Try again later."; }
    };
    box.appendChild(resend);
  }
  const staff = ["officer", "admin", "revenue", "superadmin"].includes(role);
  if (staff) {
    const p = el("p"); box.appendChild(p);
    if (["officer", "admin", "superadmin"].includes(role)) link(p, "admin/officer.html", "Officer Dashboard");
    p.appendChild(document.createTextNode(" · "));
    if (["officer", "admin", "superadmin"].includes(role)) link(p, "admin/applications.html", "Review Applications");
    p.appendChild(document.createTextNode(" · "));
    link(p, "admin/mis.html", "MIS & Reports");
    if (["admin", "superadmin"].includes(role)) { p.appendChild(document.createTextNode(" · ")); link(p, "admin/services.html", "Service Management"); }
    if (["officer", "admin", "superadmin"].includes(role)) { p.appendChild(document.createTextNode(" · ")); link(p, "admin/organizations.html", "Organizations"); }
    if (["officer", "admin", "superadmin"].includes(role)) { p.appendChild(document.createTextNode(" · ")); link(p, "admin/vessels.html", "Vessels"); }
    p.appendChild(document.createTextNode(" · ")); link(p, "admin/search.html", "Global Search");
    p.appendChild(document.createTextNode(" · "));
    if (["revenue", "superadmin"].includes(role)) link(p, "admin/invoicing.html", "Billing & Invoicing");
    p.appendChild(document.createTextNode(" · "));
    link(p, "admin/billing.html", "Payment Records");
    if (role === "superadmin") {
      p.appendChild(document.createTextNode(" · "));
      link(p, "superadmin/users.html", "User Management");
      p.appendChild(document.createTextNode(" · "));
      link(p, "superadmin/audit-logs.html", "Audit Logs");
    }
  }
  if (!staff) {
    const p = el("p"); box.appendChild(p);
    link(p, "services.html", "Apply for a service");
    p.appendChild(document.createTextNode(" · "));
    link(p, "applicant/demand-notes.html", "My Bills & Payment (Demand Notes)");
    p.appendChild(document.createTextNode(" · "));
    link(p, "applicant/vessels.html", "My Vessels");
    p.appendChild(document.createTextNode(" · "));
    link(p, "applicant/organization.html", "Organization Profile");
  }

  try {
    await loadRegistry(db);
    const uid = user.uid;
    const q = function (name) { return getDocs(query(collection(db, name), where("ownerUid", "==", uid))); };
    const res = await Promise.all([q("applications"), q("vessels"), q("demandNotes"), q("payments"), q("mmsiAllocations"), q("documents")]);
    const list = function (snap) { return snap.docs.map(function (d) { return Object.assign({ id: d.id }, d.data()); }); };
    const apps = list(res[0]).sort(function (a, b) { return ((b.updatedAt && b.updatedAt.seconds) || 0) - ((a.updatedAt && a.updatedAt.seconds) || 0); });
    const vessels = list(res[1]);
    const dns = list(res[2]);
    const pays = list(res[3]).sort(function (a, b) { return ((b.createdAt && b.createdAt.seconds) || 0) - ((a.createdAt && a.createdAt.seconds) || 0); });
    const allocs = list(res[4]);
    const docs = list(res[5]);
    const outstanding = dns.filter(function (d) { return d.status === "Awaiting Payment"; });
    const outstandingTotal = outstanding.reduce(function (s, d) { return s + (Number(d.amount) || 0); }, 0);
    const active = apps.filter(function (a) { return !["Draft", "Completed", "Rejected", "Cancelled"].includes(a.status); });

    // Summary tiles
    dash.textContent = "";
    const tiles = el("div", null, "grid");
    dash.appendChild(tiles);
    [["Applications", apps.length + " (active: " + active.length + ")"], ["Vessels", String(vessels.length)],
     ["MMSI numbers", String(allocs.length)], ["Outstanding", money(outstandingTotal)],
     ["Uploaded documents", String(docs.length)]]
      .forEach(function (t) {
        const c = el("article", null, "svc");
        c.appendChild(el("h3", t[0]));
        c.appendChild(el("p", t[1], "total"));
        tiles.appendChild(c);
      });
    dash.hidden = false;

    // Organization verification status (Phase E)
    let orgRec = null;
    try { const gate = await import("../shared/org.js"); orgRec = await gate.getMyOrg(uid, profile); } catch (e) { orgRec = null; }
    const so = section(dash, "Organization Verification Status");
    if (orgRec) {
      const otb = table(so, ["Organization", "Organization ID", "Status", ""]);
      const olink = el("a", "Profile & documents"); olink.href = "applicant/organization.html";
      row(otb, [orgRec.name || "-", orgRec.id, orgRec.status || "-", olink]);
      link(so, "applicant/organization.html", "Organization profile, change requests & documents");
    } else {
      const op = el("p", "No organization linked yet. "); link(op, "register-organization.html", "Register your organization"); so.appendChild(op);
    }

    // Vessel verification status
    const sv = section(dash, "Vessel Verification Status");
    if (!vessels.length) { const vp = el("p", "No vessels yet. "); link(vp, "applicant/vessels.html", "Add New Vessel"); sv.appendChild(vp); }
    else {
      const vtb = table(sv, ["Vessel", "IMO", "Inmarsat-C / MES ID", "Status", ""]);
      vessels.forEach(function (v) {
        const vopen = el("a", "Open"); vopen.href = "applicant/vessels.html";
        row(vtb, [v.vesselName || "-", v.imo || "-", (v.mesIds || []).join(", ") || "-", v.status || "-", vopen]);
      });
    }

    // My Applications
    const sa = section(dash, "My Applications");
    if (!apps.length) { const p = el("p", "No applications yet. "); link(p, "services.html", "Apply for a service"); sa.appendChild(p); }
    else {
      const tb = table(sa, ["Reference", "Service", "Vessel", "Status", "Updated", ""]);
      apps.forEach(function (a) {
        const open = el("a", "Open"); open.href = "application.html?id=" + a.id;
        row(tb, [a.referenceNo || "-", SERVICES[a.serviceType] || a.serviceType || "-", a.vesselName || "-",
          statusLabel(a.status), date(a.updatedAt), open]);
      });
    }

    // My MMSI Numbers
    const sm = section(dash, "My MMSI Numbers");
    if (!allocs.length) sm.appendChild(el("p", "No MMSI number allocated yet."));
    else {
      const tb = table(sm, ["MMSI Number", "Vessel", "Allocated on"]);
      allocs.forEach(function (x) { row(tb, [x.id, x.vesselName || "-", date(x.allocatedAt)]); });
    }

    // Demand Notes / outstanding
    const sd = section(dash, "Demand Notes & Outstanding Payments");
    if (!dns.length) sd.appendChild(el("p", "No demand note issued yet."));
    else {
      const tb = table(sd, ["Demand Note", "Service", "Amount", "Status", "Due date", ""]);
      dns.forEach(function (d) {
        const pay = el("a", d.status === "Awaiting Payment" ? "Pay now" : "View"); pay.href = "applicant/demand-notes.html";
        row(tb, [d.dnNo || "-", SERVICES[d.serviceType] || d.serviceType || "-", money(d.amount), d.status, date(d.dueAt), pay]);
      });
    }

    // Payment history
    const sp = section(dash, "Payment History");
    if (!pays.length) sp.appendChild(el("p", "No payment recorded yet."));
    else {
      const tb = table(sp, ["Date", "Method", "Amount", "Result"]);
      pays.forEach(function (p) { row(tb, [date(p.createdAt), p.method || "-", money(p.amount), p.result || "-"]); });
    }

    // Security deposit information
    const ss = section(dash, "Security Deposit Information");
    const dep = apps.filter(function (a) { return FEES[a.serviceType] && FEES[a.serviceType].deposit > 0; });
    if (!dep.length) ss.appendChild(el("p", "No security deposit is applicable for your applications."));
    else {
      const tb = table(ss, ["Vessel", "Service", "Security deposit (no VAT)", "Status"]);
      dep.forEach(function (a) { row(tb, [a.vesselName || "-", SERVICES[a.serviceType], money(FEES[a.serviceType].deposit), statusLabel(a.status)]); });
      ss.appendChild(el("p", "Security deposit is not part of BTCL service revenue and does not carry VAT.", "small"));
    }

    // Uploaded documents
    const sdoc = section(dash, "Uploaded Documents");
    sdoc.appendChild(el("p", docs.length + " file(s) uploaded."));
    const dp = el("p"); sdoc.appendChild(dp);
    link(dp, "applicant/profile.html", "Profile documents");
    dp.appendChild(document.createTextNode(" · "));
    link(dp, "applicant/vessels.html", "Vessel documents");

    // Company information
    const sc = section(dash, "Profile & Company Information");
    const cSnap = await getDoc(doc(db, "applicants", uid)).catch(function () { return null; });
    if (cSnap && cSnap.exists()) {
      const c = cSnap.data();
      [["Organisation", c.organisationName || "-"], ["Type", c.applicantType || "-"], ["Contact", c.contactName || "-"],
       ["Phone", c.phone || "-"], ["Address", c.address || "-"], ["Trade licence", c.tradeLicenceNo || "-"]]
        .forEach(function (r) { sc.appendChild(el("p", r[0] + ": " + r[1])); });
    } else sc.appendChild(el("p", "Company profile is not filled yet."));
    const cp = el("p"); sc.appendChild(cp);
    link(cp, "applicant/profile.html", "Edit profile");
    cp.appendChild(document.createTextNode(" · "));
    link(cp, "applicant/settings.html", "Account settings");

    // Notifications (in-portal)
    const sn = section(dash, "Notifications");
    const nSnap = await getDocs(query(collection(db, "notifications"), where("ownerUid", "==", uid))).catch(function () { return null; });
    const notes = nSnap ? nSnap.docs.map(function (d) { return Object.assign({ id: d.id }, d.data()); })
      .sort(function (a, b) { return ((b.createdAt && b.createdAt.seconds) || 0) - ((a.createdAt && a.createdAt.seconds) || 0); }) : [];
    if (!notes.length) sn.appendChild(el("p", "No notifications yet."));
    else {
      const unread = notes.filter(function (n) { return !n.read; });
      notes.slice(0, 15).forEach(function (n) {
        const p = el("p");
        p.appendChild(el("b", (n.read ? "" : "● ") + (n.title || "Notification") + " — "));
        p.appendChild(document.createTextNode((n.text || "") + " "));
        if (n.link && /^[a-zA-Z0-9_\-./?=&]+$/.test(n.link) && n.link.slice(0, 2) !== "//") {
          const a = document.createElement("a");
          a.href = n.link.replace(/^\//, "");
          a.textContent = "Open";
          p.appendChild(a);
          p.appendChild(document.createTextNode(" "));
        }
        p.appendChild(el("span", date(n.createdAt), "small"));
        sn.appendChild(p);
      });
      if (unread.length) {
        const b = el("button", "Mark all as read");
        b.onclick = async function () {
          b.disabled = true;
          try {
            for (const n of unread) await updateDoc(doc(db, "notifications", n.id), { read: true });
            location.reload();
          } catch (error) { b.textContent = "Could not update."; b.disabled = false; }
        };
        sn.appendChild(b);
      }
    }

    // Support
    const su = section(dash, "Support & Queries");
    const sup = el("p"); su.appendChild(sup);
    link(sup, "applicant/complaints.html", "My complaints & queries");
    sup.appendChild(document.createTextNode(" · "));
    link(sup, "contact.html", "Contact BTCL");
  } catch (error) {
    dash.hidden = false;
    dash.appendChild(el("p", "Could not load your dashboard (" + (error.code || error.message) + ").", "msg"));
  }
}
