// Clears demonstration data from Firestore before go-live. DRY RUN by default — nothing is deleted without --yes.
// Keeps: services, settings, users (accounts). Removes: applications, demandNotes, payments, vessels,
// organizations, organizationDocuments, orgUpdateRequests, notifications, complaints, signatures, mmsiAllocations
// and (only with --with-audit) auditLogs.
// Usage: node scripts/cleanup-demo-data.mjs [--yes] [--with-audit] [--key=<service-account.json>]
import crypto from "node:crypto";
import fs from "node:fs";
const args = Object.fromEntries(process.argv.slice(2).map(function (a) { const m = a.match(/^--([^=]+)=(.*)$/); return m ? [m[1], m[2]] : [a.replace(/^--/, ""), true]; }));
const keyPath = args.key || process.env.GOOGLE_APPLICATION_CREDENTIALS || "D:/ITS/Projects/superadmin to Admin key/mmsibtcl-firebase-adminsdk-fbsvc-16d001f74c.json";
const key = JSON.parse(fs.readFileSync(keyPath, "utf8"));
const projectId = key.project_id;
const cols = ["applications", "demandNotes", "payments", "vessels", "organizations", "organizationDocuments", "orgUpdateRequests", "notifications", "complaints", "signatures", "mmsiAllocations"];
if (args["with-audit"]) cols.push("auditLogs");
function b64url(b) { return Buffer.from(b).toString("base64").replace(/=/g, "").replace(/\+/g, "-").replace(/\//g, "_"); }
const now = Math.floor(Date.now() / 1000);
const h = b64url(JSON.stringify({ alg: "RS256", typ: "JWT" }));
const c = b64url(JSON.stringify({ iss: key.client_email, scope: "https://www.googleapis.com/auth/datastore", aud: key.token_uri, iat: now, exp: now + 3600 }));
const sig = b64url(crypto.createSign("RSA-SHA256").update(h + "." + c).sign(key.private_key));
const tr = await (await fetch(key.token_uri, { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body: "grant_type=urn:ietf:params:oauth:grant-type:jwt-bearer&assertion=" + h + "." + c + "." + sig })).json();
const tk = tr.access_token;
if (!tk) throw new Error("No access token: " + JSON.stringify(tr));
const base = "https://firestore.googleapis.com/v1/projects/" + projectId + "/databases/(default)/documents";
async function api(url, method, body) {
  const r = await fetch(url, { method: method || "GET", headers: { Authorization: "Bearer " + tk, "Content-Type": "application/json" }, body: body ? JSON.stringify(body) : undefined });
  if (r.status === 404) return {};
  const t = await r.text(); let j = {}; try { j = t ? JSON.parse(t) : {}; } catch (e) {}
  if (!r.ok) throw new Error("HTTP " + r.status + " " + url.replace(base, "") + " " + t.slice(0, 160));
  return j;
}
async function listIds(parent) { let ids = [], next = null; do { const j = await api(base + (parent ? "/" + parent : "") + ":listCollectionIds?pageSize=300" + (next ? "&pageToken=" + encodeURIComponent(next) : ""), "POST"); ids = ids.concat(j.collectionIds || []); next = j.nextPageToken || null; } while (next); return ids; }
async function listDocs(colPath) { let docs = [], next = null; do { const j = await api(base + "/" + colPath + "?pageSize=300" + (next ? "&pageToken=" + encodeURIComponent(next) : "")); (j.documents || []).forEach(function (d) { docs.push(d.name.replace("projects/" + projectId + "/databases/(default)/documents/", "")); }); next = j.nextPageToken || null; } while (next); return docs; }
async function deleteDoc(path) {
  for (const sc of await listIds(path)) for (const dp of await listDocs(path + "/" + sc)) await deleteDoc(dp);
  await api(base + "/" + path, "DELETE");
}
let total = 0;
for (const col of cols) {
  const docs = await listDocs(col);
  total += docs.length;
  console.log((args.yes ? "DELETING " : "WOULD DELETE ") + col + ": " + docs.length + " docs");
  if (args.yes) for (const d of docs) await deleteDoc(d);
}
console.log(args.yes ? "Done. Deleted " + total + " documents." : "DRY RUN — nothing deleted. Re-run with --yes to delete " + total + " documents.");
