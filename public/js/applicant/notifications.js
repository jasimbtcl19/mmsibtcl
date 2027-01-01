// Notifications detail page (the dashboard shows only the unread count, this page lists every notification)
import { db } from "../firebase/app.js";
import { $, requireUser } from "./common.js";
import { collection, query, where, getDocs, doc, updateDoc } from "../vendor/firebase.js?v=3";

const user = await requireUser();

function dstr(ts) { return ts && ts.toDate ? ts.toDate().toLocaleString("en-GB") : "-"; }
function safeLink(link) { return link && /^[a-zA-Z0-9_\-./?=&]+$/.test(link) && link.slice(0, 2) !== "//" ? link.replace(/^\//, "") : ""; }

let notes = [];

async function load() {
  const snap = await getDocs(query(collection(db, "notifications"), where("ownerUid", "==", user.uid)));
  notes = snap.docs.map(function (d) { return Object.assign({ id: d.id }, d.data()); })
    .sort(function (a, b) { return ((b.createdAt && b.createdAt.seconds) || 0) - ((a.createdAt && a.createdAt.seconds) || 0); });
  render();
}

function render() {
  const list = $("list"); list.textContent = "";
  const f = $("nfilter") ? $("nfilter").value : "";
  const shown = notes.filter(function (n) { return !f || (f === "unread" ? !n.read : n.read); });
  if (!shown.length) { const p = document.createElement("p"); p.textContent = notes.length ? "No " + f + " notifications." : "No notifications yet."; list.appendChild(p); }
  shown.forEach(function (n) {
    const card = document.createElement("div");
    card.className = "box";
    card.style.borderLeft = "5px solid " + (n.read ? "#cfd8da" : "#e08a00");
    const h = document.createElement("p");
    const b = document.createElement("b"); b.textContent = (n.read ? "" : "● ") + (n.title || "Notification");
    h.appendChild(b);
    const s = document.createElement("span"); s.className = "small"; s.textContent = " · " + dstr(n.createdAt);
    h.appendChild(s);
    card.appendChild(h);
    const p2 = document.createElement("p"); p2.textContent = n.text || ""; card.appendChild(p2);
    const href = safeLink(n.link);
    if (href) {
      const a = document.createElement("a"); a.href = href; a.target = "_blank"; a.rel = "noopener"; a.textContent = "Open details ↗";
      a.onclick = async function () { if (!n.read) { try { await updateDoc(doc(db, "notifications", n.id), { read: true }); } catch (e) {} } };
      card.appendChild(a);
    }
    if (!n.read) {
      const mk = document.createElement("button"); mk.type = "button"; mk.textContent = "Mark as read"; mk.style.marginLeft = "10px";
      mk.onclick = async function () { try { await updateDoc(doc(db, "notifications", n.id), { read: true }); await load(); } catch (e) { $("msg").textContent = "Could not update (" + e.code + ")."; } };
      card.appendChild(mk);
    }
    list.appendChild(card);
  });
  const unread = notes.filter(function (n) { return !n.read; }).length;
  $("markall").hidden = !unread;
  $("panel").hidden = false;
  $("msg").textContent = "";
}

$("markall").onclick = async function () {
  $("markall").disabled = true;
  try {
    for (const n of notes.filter(function (x) { return !x.read; })) await updateDoc(doc(db, "notifications", n.id), { read: true });
    await load();
    if (window.mmsiToast) window.mmsiToast("All notifications marked as read", "ok");
  } catch (e) { $("msg").textContent = "Could not update (" + e.code + ")."; }
  $("markall").disabled = false;
};

$("nfilter").onchange = render;
if (window.mmsiSkeleton) { $("panel").hidden = false; window.mmsiSkeleton($("list"), 2); $("markall").hidden = true; }
try { await load(); } catch (e) { $("msg").textContent = "Could not load (" + (e.code || e.message) + ")."; }
