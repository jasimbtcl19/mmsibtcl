// Service management: admin-managed catalogue in Firestore `services/{key}`
import { auth, db, getProfile } from "../firebase/app.js";
import { $, SERVICES, FEES } from "../applicant/common.js";
import { CATEGORY, DESCRIPTIONS, docsFor, DEFAULT_DOCS } from "../shared/services.js";
import { collection, doc, getDocs, setDoc, serverTimestamp } from "../vendor/firebase.js?v=3";

let user = null, rows = [], editing = "";

function el(tag, text, cls) { const n = document.createElement(tag); if (text != null) n.textContent = text; if (cls) n.className = cls; return n; }
function money(n) { return Math.round(Number(n) || 0).toLocaleString("en-US"); }
function totalOf(app, alloc, dep, vatPct) { return Math.round(Number(app) || 0) + Math.round(Number(alloc) || 0) + Math.round((Number(app) + Number(alloc)) * (Number(vatPct) || 0) / 100) + Math.round(Number(dep) || 0); }

await auth.authStateReady();
user = auth.currentUser;
if (!user) location.replace("/login.html");
const token = user ? await user.getIdTokenResult(true) : null;
const profile = user ? await getProfile(user.uid).catch(function () { return null; }) : null;
const role = (token && token.claims.role) || (profile && profile.role) || "";
if (!user || !["admin", "superadmin"].includes(role)) location.replace("/dashboard.html");

async function load() {
  const snap = await getDocs(collection(db, "services"));
  rows = snap.docs.map(function (d) { return Object.assign({ key: d.id }, d.data()); }).sort(function (a, b) { return (a.key || "").localeCompare(b.key || ""); });
  $("seed-wrap").hidden = rows.length > 0;
  $("panel").hidden = false;
  $("msg").textContent = "";
  draw();
}

function draw() {
  const tb = $("rows");
  tb.textContent = "";
  if (!rows.length) { const tr = el("tr"); const td = el("td", "No services stored in Firestore yet."); td.colSpan = 10; tr.appendChild(td); tb.appendChild(tr); return; }
  rows.forEach(function (s) {
    const f = s.fees || {};
    const vatPct = Number(s.vatPercent) || 0;
    const vat = Math.round((Number(f.application) + Number(f.allocation)) * vatPct / 100);
    const tr = el("tr");
    [s.key, s.name || "-", s.category || "-", money(f.application), money(f.allocation), money(f.deposit), money(vat), money(s.total), s.enabled === false ? "Disabled" : "Enabled"]
      .forEach(function (c) { tr.appendChild(el("td", c)); });
    const act = el("td");
    const edit = el("button", "Edit"); edit.type = "button"; edit.onclick = function () { fill(s); };
    const tog = el("button", s.enabled === false ? "Enable" : "Disable"); tog.type = "button";
    tog.onclick = async function () {
      try {
        await setDoc(doc(db, "services", s.key), { enabled: s.enabled === false, updatedAt: serverTimestamp(), updatedBy: user.uid }, { merge: true });
        $("msg").textContent = s.key + " is now " + (s.enabled === false ? "enabled" : "disabled") + ".";
        await load();
      } catch (error) { $("msg").textContent = "Could not change (" + error.code + ")."; }
    };
    act.appendChild(edit); act.appendChild(document.createTextNode(" ")); act.appendChild(tog);
    tr.appendChild(act);
    tb.appendChild(tr);
  });
}

function fill(s) {
  editing = s.key;
  $("form-title").textContent = "Edit service: " + s.key;
  $("f-key").value = s.key;
  $("f-key").disabled = true;
  $("f-name").value = s.name || SERVICES[s.key] || "";
  $("f-cat").value = s.category || CATEGORY[s.key] || "Other";
  $("f-desc").value = s.description || DESCRIPTIONS[s.key] || "";
  $("f-docs").value = docsFor(s.key).map(function (d) { return d[0] + (d[1] ? " *" : ""); }).join("\n");
  const f = s.fees || FEES[s.key] || {};
  $("f-app").value = Number(f.application) || 0;
  $("f-alloc").value = Number(f.allocation) || 0;
  $("f-dep").value = Number(f.deposit) || 0;
  $("f-handling").value = f.handling || "";
  $("f-vat").value = s.vatPercent == null ? 15 : Number(s.vatPercent);
  $("f-enabled").checked = s.enabled !== false;
  scrollTo(0, document.getElementById("svc-form").offsetTop - 40);
}

function resetForm() {
  editing = "";
  $("form-title").textContent = "Add a service";
  $("svc-form").reset();
  $("f-key").disabled = false;
  $("f-vat").value = 15;
  $("f-docs").value = "";
  $("f-enabled").checked = true;
}

$("new-btn").onclick = resetForm;

$("svc-form").onsubmit = async function (event) {
  event.preventDefault();
  const key = $("f-key").value.trim().toLowerCase();
  if (!/^[a-z0-9_]+$/.test(key)) { $("msg").textContent = "Service key: use lowercase letters, numbers and _ only."; return; }
  if (!editing && rows.some(function (r) { return r.key === key; })) { $("msg").textContent = "This service key already exists. Press Edit on the list instead."; return; }
  const app = Number($("f-app").value) || 0, alloc = Number($("f-alloc").value) || 0, dep = Number($("f-dep").value) || 0;
  const vatPct = Math.max(0, Math.min(100, Number($("f-vat").value) || 0));
  const data = {
    key: key, name: $("f-name").value.trim(), category: $("f-cat").value, description: $("f-desc").value.trim(),
    fees: { application: app, allocation: alloc, deposit: dep, handling: $("f-handling").value.trim() || "" },
    vatPercent: vatPct, total: totalOf(app, alloc, dep, vatPct), enabled: $("f-enabled").checked,
    docs: $("f-docs").value.split("\n").map(function (l) { return l.trim(); }).filter(Boolean).map(function (l) { const m = l.match(/^(.*?)\s*\*$/); return m ? { label: m[1].trim(), mandatory: true } : { label: l, mandatory: false }; }),
    updatedAt: serverTimestamp(), updatedBy: user.uid
  };
  try {
    await setDoc(doc(db, "services", key), data, { merge: true });
    $("msg").textContent = "Saved service " + key + " (demand note total " + money(data.total) + " BDT).";
    resetForm();
    await load();
  } catch (error) { $("msg").textContent = "Could not save (" + error.code + ")."; }
};

$("seed").onclick = async function () {
  $("msg").textContent = "Loading defaults…";
  try {
    const keys = Object.keys(SERVICES);
    for (const k of keys) {
      const f = FEES[k] || { application: 0, allocation: 0, deposit: 0 };
      const vatPct = 15;
      await setDoc(doc(db, "services", k), {
        key: k, name: SERVICES[k], category: CATEGORY[k] || "Other", description: DESCRIPTIONS[k] || "",
        fees: { application: f.application, allocation: f.allocation, deposit: f.deposit, handling: f.handling || "" },
        vatPercent: vatPct, total: totalOf(f.application, f.allocation, f.deposit, vatPct), enabled: true,
        docs: (DEFAULT_DOCS[k] || []).map(function (d) { return { label: d[0], mandatory: !!d[1] }; }),
        updatedAt: serverTimestamp(), updatedBy: user.uid
      }, { merge: true });
    }
    $("msg").textContent = "Default services loaded (" + keys.length + ").";
    await load();
  } catch (error) { $("msg").textContent = "Could not load defaults (" + error.code + ")."; }
};

try { await load(); } catch (error) { $("msg").textContent = "Could not load services (" + (error.code || error.message) + ")."; }
