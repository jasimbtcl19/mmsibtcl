// Customer dashboard: applications, progress, vessels, MMSI numbers, demand notes, payments, documents
import { auth, db, getProfile } from "../firebase/app.js";
import { collection, getDocs, query, where, doc, getDoc, updateDoc } from "../vendor/firebase.js?v=3";
import { signOut, sendEmailVerification } from "../vendor/firebase.js?v=3";
import { SERVICES, FEES, loadRegistry } from "../shared/services.js";
import { statusLabel } from "../shared/timeline.js";
import { statCard, barList, donut } from "../shared/dash.js";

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
  // Legacy white welcome card removed — the colored dashboard hero carries the greeting and links.
  box.textContent = ""; box.hidden = true;

  try {
    await loadRegistry(db);
    const uid = user.uid;
    if (window.mmsiSkeleton) { dash.hidden = false; window.mmsiSkeleton(dash, 4); }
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

    // ---------- Infographic dashboard: summary + statistics only; each card opens its details page in a new tab ----------
    dash.textContent = "";
    const nSnap = await getDocs(query(collection(db, "notifications"), where("ownerUid", "==", uid))).catch(function () { return null; });
    const notes = nSnap ? nSnap.docs.map(function (d) { return Object.assign({ id: d.id }, d.data()); }) : [];
    const unreadN = notes.filter(function (n) { return !n.read; }).length;
    const paid = dns.filter(function (d) { return d.status === "Paid"; });
    const paidTotal = pays.reduce(function (s2, p2) { return s2 + (Number(p2.amount) || 0); }, 0);
    const verifiedVessels = vessels.filter(function (v) { return v.status === "Verified"; }).length;
    const submitted = apps.filter(function (a2) { return a2.status !== "Draft"; }).length;
    const completed = apps.filter(function (a2) { return a2.status === "Completed"; }).length;
    let orgRec = null;
    try { const gate = await import("../shared/org.js"); orgRec = await gate.getMyOrg(uid, profile); } catch (e) { orgRec = null; }

    // ---- Dashboard template: greeting hero with highlights ----
    const hero = el("div", null, "dash-hero");
    const hleft = el("div", null, "dash-hero-left");
    hleft.appendChild(el("span", "My Dashboard", "dash-hero-tag"));
    const pName = (orgRec && orgRec.contactName) || (profile && profile.name) || user.displayName || "User";
    const pDesig = (orgRec && (orgRec.contactDesignation || orgRec.designation)) || (profile && profile.designation) || "";
    const pOrg = (orgRec && orgRec.name) || (profile && (profile.orgName || profile.organization)) || "";
    const pLine = [pDesig, pOrg].filter(Boolean).join(" \u00B7 ");
    hleft.appendChild(el("h2", pName));
    hleft.appendChild(el("p", pLine || (["officer", "admin", "revenue", "superadmin"].includes(role) ? "Staff workspace \u2014 pending work and shortcuts." : "A quick summary of your MMSI applications, vessels and payments."), "dash-hero-sub"));
    hero.appendChild(hleft);
    const badges = el("div", null, "dash-badges");
    badges.appendChild(el("span", "Role: " + (role === "applicant" ? "Applicant" : role), "dash-badge"));
    if (orgRec) badges.appendChild(el("span", (orgRec.status === "Verified - Account Active" ? "\u2713 " : "\u25CF ") + orgRec.status, "dash-badge " + (orgRec.status === "Verified - Account Active" ? "ok" : "warn")));
    badges.appendChild(el("span", (user.emailVerified ? "\u2713 " : "\u25CF ") + (user.emailVerified ? "Email verified" : "Email not verified"), "dash-badge " + (user.emailVerified ? "ok" : "warn")));
    if (!user.emailVerified) {
      const resend = el("button", "Resend verification email", "dash-badge dash-hero-resend");
      resend.type = "button";
      resend.onclick = async function () {
        resend.disabled = true;
        try { await sendEmailVerification(user); resend.textContent = "Sent \u2713 check your inbox"; }
        catch (error) { resend.disabled = false; resend.textContent = "Could not send \u2014 try later"; }
      };
      badges.appendChild(resend);
    }
    hero.appendChild(badges);
    const hl = el("div", null, "dash-hero-stats");
    const staffRoles = ["officer", "admin", "revenue", "superadmin"].includes(role);
    const heroChips = staffRoles ? [
      ["Officer Dashboard \u2192", "admin/officer.html"], ["Review Applications \u2192", "admin/applications.html"],
      ["Organizations \u2192", "admin/organizations.html"], ["Vessels \u2192", "admin/vessels.html"],
      ["MIS & Reports \u2192", "admin/mis.html"], ["Payment Records \u2192", "admin/billing.html"],
      ["Global Search \u2192", "admin/search.html"]
    ].concat(["admin", "superadmin"].includes(role) ? [["Service Management \u2192", "admin/services.html"]] : [])
     .concat(role === "superadmin" ? [["Users \u2192", "superadmin/users.html"], ["Audit Logs \u2192", "superadmin/audit-logs.html"]] : [])
     .concat(["revenue", "superadmin"].includes(role) ? [["Billing & Invoicing \u2192", "admin/invoicing.html"]] : [])
    : [["Apply for a service \u2192", "services.html"], ["My Bills & Payment \u2192", "applicant/demand-notes.html"], ["Track an application \u2192", "track.html"], ["My vessels \u2192", "applicant/vessels.html"]];
    heroChips.forEach(function (x) {
      const a3 = el("a", x[0], "dash-hero-stat dash-hero-link"); a3.href = x[1]; a3.target = "_blank"; a3.rel = "noopener"; hl.appendChild(a3);
    });
    hero.appendChild(hl);
    dash.appendChild(hero);
    const pageH1 = document.querySelector("main h1"); if (pageH1) pageH1.hidden = true;
    dash.hidden = false;

    if (staffRoles) {
      // ---- Staff workspace: pending work + admin shortcuts (not the applicant view) ----
      dash.appendChild(el("h3", "Staff overview", "dash-sec-title"));
      const sg = el("div", null, "stat-grid"); dash.appendChild(sg);
      async function countBy(name, fn) {
        try { const snap = await getDocs(collection(db, name)); return snap.docs.map(function (dc) { return dc.data(); }).filter(fn || function () { return true; }).length; }
        catch (e) { return null; }
      }
      const pendOrg = await countBy("organizations", function (o) { return o.status === "Pending Admin Approval"; });
      const pendVes = await countBy("vessels", function (v) { return v.status === "Pending Verification" || v.status === "Under Review"; });
      const pendApp = await countBy("applications", function (a) { return ["Submitted", "Under Review", "Resubmitted"].indexOf(a.status) !== -1; });
      const pendDn = await countBy("demandNotes", function (n) { return n.status !== "Paid"; });
      const pendCom = await countBy("complaints", function (c) { return c.status !== "Closed" && c.status !== "Resolved"; });
      const paidPay = await countBy("payments", function (p) { return p.result === "Success"; });
      const v = function (n) { return n == null ? "\u2014" : String(n); };
      [
        { icon: "\uD83C\uDFE2", label: "Organizations pending", value: v(pendOrg), sub: "Awaiting admin approval", href: "admin/organizations.html", tone: "blue" },
        { icon: "\uD83D\uDEA2", label: "Vessels to verify", value: v(pendVes), sub: "Pending Verification / Under Review", href: "admin/vessels.html", tone: "green" },
        { icon: "\uD83D\uDCC4", label: "Applications to review", value: v(pendApp), sub: "Submitted / Under Review / Resubmitted", href: "admin/applications.html", tone: "purple" },
        { icon: "\uD83E\uDDFE", label: "Demand notes unpaid", value: v(pendDn), sub: "Awaiting payment or verification", href: "admin/billing.html", tone: "orange" },
        { icon: "\uD83D\uDCAC", label: "Open complaints", value: v(pendCom), sub: "Not closed/resolved", href: "admin/complaints.html", tone: "red" },
        { icon: "\u2705", label: "Successful payments", value: v(paidPay), sub: "All time", href: "admin/billing.html", tone: "grey" }
      ].forEach(function (c) { sg.appendChild(statCard(c)); });
      dash.appendChild(el("h3", "Admin shortcuts", "dash-sec-title"));
      const qd = el("div", null, "box");
      const qg2 = el("div", null, "quick-grid"); qd.appendChild(qg2);
      heroChips.forEach(function (x) {
        const a2 = el("a", null, "quick-link"); a2.href = x[1]; a2.target = "_blank"; a2.rel = "noopener";
        a2.appendChild(document.createTextNode(x[0].replace(" \u2192", " \u2197")));
        qg2.appendChild(a2);
      });
      dash.appendChild(qd);
    } else {
    dash.appendChild(el("h3", "Overview", "dash-sec-title"));
    const grid = el("div", null, "stat-grid");
    dash.appendChild(grid);
    [
      { icon: "\uD83D\uDCC4", label: "Applications", value: String(apps.length), sub: active.length + " active \u00B7 " + completed + " completed", href: "applicant/applications.html", tone: "blue" },
      { icon: "\uD83D\uDEA2", label: "Vessels", value: String(vessels.length), sub: verifiedVessels + " verified", href: "applicant/vessels.html", tone: "green" },
      { icon: "\uD83D\uDCE1", label: "MMSI numbers", value: String(allocs.length), sub: allocs.length ? "Allocated to your vessels" : "No allocation yet", href: "applicant/applications.html", tone: "purple" },
      { icon: "\uD83D\uDCB0", label: "Outstanding", value: money(outstandingTotal), sub: outstanding.length + " demand note(s) awaiting payment", href: "applicant/demand-notes.html", tone: outstandingTotal ? "orange" : "grey" },
      { icon: "\uD83E\uDDFE", label: "Payments made", value: money(paidTotal), sub: pays.length + " payment record(s)", href: "applicant/demand-notes.html", tone: "green" },
      { icon: "\uD83D\uDCCE", label: "Uploaded documents", value: String(docs.length), sub: "Across applications", href: "applicant/organization.html", tone: "grey" },
      { icon: "\uD83D\uDD14", label: "Notifications", value: String(unreadN), sub: unreadN ? "unread" : "all read", href: "applicant/notifications.html", tone: unreadN ? "orange" : "grey" }
    ].forEach(function (c) { grid.appendChild(statCard(c)); });

    dash.appendChild(el("h3", "Insights", "dash-sec-title"));
    const charts = el("div", null, "dash-charts");
    dash.appendChild(charts);
    const c1 = el("div", null, "chart-card"); c1.appendChild(el("h3", "Applications by status"));
    const counts = {};
    apps.forEach(function (a2) { counts[a2.status || "Unknown"] = (counts[a2.status || "Unknown"] || 0) + 1; });
    const rows2 = Object.keys(counts).map(function (k) { return { label: statusLabel(k), count: counts[k] }; });
    if (rows2.length) barList(c1, rows2); else c1.appendChild(el("p", "No applications yet.", "small"));
    charts.appendChild(c1);
    const c2 = el("div", null, "chart-card"); c2.appendChild(el("h3", "Demand notes paid"));
    donut(c2, { pct: dns.length ? Math.round(paid.length * 100 / dns.length) : (paidTotal ? 100 : 0), value: money(paidTotal), label: paid.length + " of " + dns.length + " notes paid", sub: active.length + " active application(s)" });
    charts.appendChild(c2);
    const c3 = el("div", null, "chart-card"); c3.appendChild(el("h3", "Submission progress"));
    barList(c3, [{ label: "Submitted", count: submitted }, { label: "Active", count: active.length }, { label: "Completed", count: completed }, { label: "Draft", count: Math.max(0, apps.length - submitted) }]);
    charts.appendChild(c3);

    dash.appendChild(el("h3", "Verification status", "dash-sec-title"));
    const chips = el("div", null, "chip-row");
    dash.appendChild(chips);
    const v1 = el("a", null, "vchip " + (orgRec && orgRec.status === "Verified - Account Active" ? "" : "warn"));
    v1.href = orgRec ? "applicant/organization.html" : "register-organization.html"; v1.target = "_blank"; v1.rel = "noopener";
    v1.appendChild(el("span", null, "dot"));
    v1.appendChild(document.createTextNode("Organization: " + (orgRec ? orgRec.status : "not registered") + " \u2197"));
    chips.appendChild(v1);
    const v2 = el("a", null, "vchip " + (vessels.length && verifiedVessels === vessels.length ? "" : "warn"));
    v2.href = "applicant/vessels.html"; v2.target = "_blank"; v2.rel = "noopener";
    v2.appendChild(el("span", null, "dot"));
    v2.appendChild(document.createTextNode("Vessels: " + verifiedVessels + " verified of " + vessels.length + " \u2197"));
    chips.appendChild(v2);

    dash.appendChild(el("h3", "Quick actions", "dash-sec-title"));
    const det = el("div", null, "box");
    const qg = el("div", null, "quick-grid");
    det.appendChild(qg);
    [["\uD83D\uDCC4", "My applications", "applicant/applications.html"], ["\uD83D\uDEA2", "My vessels", "applicant/vessels.html"],
     ["\uD83D\uDCB0", "My Bills & Payment", "applicant/demand-notes.html"], ["\uD83C\uDFE2", "Organization profile", "applicant/organization.html"],
     ["\uD83D\uDD14", "Notifications", "applicant/notifications.html"], ["\uD83D\uDC64", "Profile", "applicant/profile.html"],
     ["\u2699\uFE0F", "Account settings", "applicant/settings.html"], ["\uD83D\uDCAC", "Complaints & queries", "applicant/complaints.html"],
     ["\uD83D\uDCDE", "Contact BTCL", "contact.html"]].forEach(function (q2) {
      const a2 = el("a", null, "quick-link"); a2.href = q2[2]; a2.target = "_blank"; a2.rel = "noopener";
      a2.appendChild(el("span", q2[0], "i")); a2.appendChild(document.createTextNode(q2[1] + " \u2197"));
      qg.appendChild(a2);
    });
    dash.appendChild(det);

    // ---- Recent notifications (compact) ----
    const rec = el("div", null, "box dash-recent");
    const rh = el("div", null, "dash-recent-head");
    rh.appendChild(el("h2", "Recent notifications"));
    const allA = el("a", "View all \u2197"); allA.href = "applicant/notifications.html"; allA.target = "_blank"; allA.rel = "noopener"; rh.appendChild(allA);
    rec.appendChild(rh);
    const recNotes = notes.slice(0, 3);
    if (!recNotes.length) rec.appendChild(el("p", "No notifications yet.", "small"));
    recNotes.forEach(function (n) {
      const row = el("a", null, "dash-recent-item" + (n.read ? "" : " unread"));
      row.href = n.link && /^[a-zA-Z0-9_\-./?=&]+$/.test(n.link) && n.link.slice(0, 2) !== "//" ? n.link.replace(/^\//, "") : "applicant/notifications.html";
      row.target = "_blank"; row.rel = "noopener";
      row.appendChild(el("b", (n.read ? "" : "\u25CF ") + (n.title || "Notification")));
      row.appendChild(el("span", n.text || "", "small"));
      rec.appendChild(row);
    });
    dash.appendChild(rec);
    }
  } catch (error) {
    dash.hidden = false;
    dash.appendChild(el("p", "Could not load your dashboard (" + (error.code || error.message) + ").", "msg"));
  }
}
