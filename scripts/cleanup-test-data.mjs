// Deletes demo/transactional records before going official. Keeps users, organizations, vessels,
// services, settings and signatures so accounts keep working.
// Usage: node scripts/cleanup-test-data.mjs            (dry run, shows what would be deleted)
//        node scripts/cleanup-test-data.mjs --yes      (actually deletes)
//        node scripts/cleanup-test-data.mjs --yes --collections=applications,demandNotes
import crypto from "node:crypto";
import fs from "node:fs";

const args = Object.fromEntries(process.argv.slice(2).map(function (a) { const m = a.match(/^--([^=]+)=(.*)$/); return m ? [m[1], m[2]] : [a.replace(/^--/, ""), true]; }));
const keyPath = args.key || process.env.GOOGLE_APPLICATION_CREDENTIALS || "D:/ITS/Projects/superadmin to Admin key/mmsibtcl-firebase-adminsdk-fbsvc-16d001f74c.json";
const key = JSON.parse(fs.readFileSync(keyPath, "utf8"));
const projectId = key.project_id;
const DEFAULT_COLS = ["applications", "demandNotes", "payments", "mmsiAllocations", "complaints", "notifications", "auditLogs", "orgUpdateRequests"];
const cols = args.collections ? String(args.collections).split(",").map(function (s) { return s.trim(); }).filter(Boolean) : DEFAULT_COLS;

function b64url(buf) { return Buffer.from(buf).toString("base64").replace(/=/g, "").replace(/\+/g, "-").replace(/\//g, "_"); }
async function token() {
  const now = Math.floor(Date.now() / 1000);
  const h = b64url(JSON.stringify({ alg: "RS256", typ: "JWT" }));
  const c = b64url(JSON.stringify({ iss: key.client_email, scope: "https://www.googleapis.com/auth/datastore", aud: key.token_uri, iat: now, exp: now + 3600 }));
  const sig = b64url(crypto.createSign("RSA-SHA256").update(h + "." + c).sign(key.private_key));
  const res = await fetch(key.token_uri, { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body: "grant_type=urn:ietf:params:oauth:grant-type:jwt-bearer&assertion=" + h + "." + c + "." + sig });
  const j = await res.json(); if (!j.access_token) throw new Error(JSON.stringify(j)); return j.access_token;
}
const tk = await token();
const base = "https://firestore.googleapis.com/v1/projects/" + projectId + "/databases/(default)/documents";
async function req(url, opts) {
  const res = await fetch(url, Object.assign({ headers: { Authorization: "Bearer " + tk, "Content-Type": "application/json" } }, opts || {}));
  const text = await res.text(); let json = {}; try { json = text ? JSON.parse(text) : {}; } catch (e) {}
  if (!res.ok && res.status !== 404) throw new Error("HTTP " + res.status + " " + text.slice(0, 160));
  return json;
}
async function listSubs(docPath) {
  const j = await req(base + "/" + docPath + ":listCollectionIds?pageSize=300", { method: "POST" });
  return j.collectionIds || [];
}
async function listDocs(colPath) {
  let out = [], next = null;
  do {
    const j = await req(base + "/" + colPath + "?pageSize=300" + (next ? "&pageToken=" + encodeURIComponent(next) : ""));
    (j.documents || []).forEach(function (d) { out.push(d.name.replace("projects/" + projectId + "/databases/(default)/documents/", "")); });
    next = j.nextPageToken || null;
  } while (next);
  return out;
}
async function del(docPath) {
  for (const sc of await listSubs(docPath)) {
    for (const child of await listDocs(docPath + "/" + sc)) await del(child);
  }
  await req(base + "/" + docPath, { method: "DELETE" });
}

const apply = !!args.yes;
console.log((apply ? "DELETING" : "DRY RUN — no changes") + " in project " + projectId);
let grand = 0;
for (const col of cols) {
  const docs = await listDocs(col);
  console.log("  " + col + ": " + docs.length + " document(s)");
  grand += docs.length;
  if (apply) for (const d of docs) await del(d);
}
console.log((apply ? "Deleted " : "Would delete ") + grand + " document(s)." + (apply ? "" : " Re-run with --yes to delete."));
