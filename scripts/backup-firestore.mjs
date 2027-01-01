// Firestore backup to JSON — works on the free Spark plan (no Cloud Storage, no firebase-admin needed).
// Usage: node scripts/backup-firestore.mjs [--key=<service-account.json>] [--out=<folder>]
// The service account only needs read access to Firestore (Firebase Admin SDK key works).
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";

const args = Object.fromEntries(process.argv.slice(2).map(function (a) { const m = a.match(/^--([^=]+)=(.*)$/); return m ? [m[1], m[2]] : [a.replace(/^--/, ""), true]; }));
const keyPath = args.key || process.env.GOOGLE_APPLICATION_CREDENTIALS || "D:/ITS/Projects/superadmin to Admin key/mmsibtcl-firebase-adminsdk-fbsvc-16d001f74c.json";
const key = JSON.parse(fs.readFileSync(keyPath, "utf8"));
const projectId = key.project_id;
const stamp = new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19);
const outDir = path.resolve(args.out || path.join("D:/ITS/Projects/Firebase/backups", projectId + "-" + stamp));
fs.mkdirSync(outDir, { recursive: true });

function b64url(buf) { return Buffer.from(buf).toString("base64").replace(/=/g, "").replace(/\+/g, "-").replace(/\//g, "_"); }
async function getToken() {
  const now = Math.floor(Date.now() / 1000);
  const header = b64url(JSON.stringify({ alg: "RS256", typ: "JWT" }));
  const claims = b64url(JSON.stringify({ iss: key.client_email, scope: "https://www.googleapis.com/auth/datastore", aud: key.token_uri, iat: now, exp: now + 3600 }));
  const sig = b64url(crypto.createSign("RSA-SHA256").update(header + "." + claims).sign(key.private_key));
  const res = await fetch(key.token_uri, { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body: "grant_type=urn:ietf:params:oauth:grant-type:jwt-bearer&assertion=" + header + "." + claims + "." + sig });
  const j = await res.json();
  if (!j.access_token) throw new Error("Token error: " + JSON.stringify(j));
  return j.access_token;
}
const base = "https://firestore.googleapis.com/v1/projects/" + projectId + "/databases/(default)/documents";
async function api(token, url, opts) {
  const res = await fetch(url, Object.assign({ headers: { Authorization: "Bearer " + token, "Content-Type": "application/json" } }, opts || {}));
  const text = await res.text();
  let json = {}; try { json = text ? JSON.parse(text) : {}; } catch (e) {}
  if (!res.ok) throw new Error("HTTP " + res.status + " " + url.replace(base, "") + " " + text.slice(0, 200));
  return json;
}
function plain(v) {
  if (v == null || typeof v !== "object") return v;
  if ("nullValue" in v) return null;
  if ("stringValue" in v) return v.stringValue;
  if ("booleanValue" in v) return v.booleanValue;
  if ("integerValue" in v) return Number(v.integerValue);
  if ("doubleValue" in v) return Number(v.doubleValue);
  if ("timestampValue" in v) return { __timestamp: v.timestampValue };
  if ("referenceValue" in v) return { __reference: v.referenceValue };
  if ("bytesValue" in v) return { __bytes: v.bytesValue };
  if ("geoPointValue" in v) return { lat: v.geoPointValue.latitude, lng: v.geoPointValue.longitude };
  if ("arrayValue" in v) return (v.arrayValue.values || []).map(plain);
  if ("mapValue" in v) { const o = {}; const f = v.mapValue.fields || {}; Object.keys(f).forEach(function (k) { o[k] = plain(f[k]); }); return o; }
  return v;
}
function docPlain(doc) { const o = {}; const f = doc.fields || {}; Object.keys(f).forEach(function (k) { o[k] = plain(f[k]); }); return o; }

async function listCollections(token, parentPath) {
  const url = base + (parentPath ? "/" + parentPath : "") + ":listCollectionIds?pageSize=300";
  let ids = [], next = null;
  do {
    const j = await api(token, url + (next ? "&pageToken=" + encodeURIComponent(next) : ""), { method: "POST" });
    ids = ids.concat(j.collectionIds || []);
    next = j.nextPageToken || null;
  } while (next);
  return ids;
}
async function dumpCollection(token, collectionPath, fileName) {
  let rows = [], next = null, docsRaw = [];
  do {
    const j = await api(token, base + "/" + collectionPath + "?pageSize=300" + (next ? "&pageToken=" + encodeURIComponent(next) : ""));
    (j.documents || []).forEach(function (d) { rows.push({ id: d.name.split("/").pop(), data: docPlain(d) }); docsRaw.push(d); });
    next = j.nextPageToken || null;
  } while (next);
  fs.writeFileSync(path.join(outDir, fileName), JSON.stringify(rows, null, 1));
  // one level of sub-collections
  let subCount = 0;
  for (const d of docsRaw) {
    const docPath = d.name.replace("projects/" + projectId + "/databases/(default)/documents/", "");
    let subs = [];
    try { subs = await listCollections(token, docPath); } catch (e) {}
    for (const sc of subs) {
      const rowsSub = await dumpCollection(token, docPath + "/" + sc, fileName.replace(/\.json$/, "") + "__" + d.name.split("/").pop() + "__" + sc + ".json");
      subCount += rowsSub;
    }
  }
  return rows.length;
}

const token = await getToken();
const cols = await listCollections(token, "");
console.log("Project:", projectId, "→ backup:", outDir);
console.log("Collections:", cols.join(", "));
let total = 0; const summary = {};
for (const c of cols) {
  const n = await dumpCollection(token, c, c + ".json");
  summary[c] = n; total += n;
  console.log("  " + c + ": " + n + " docs");
}
fs.writeFileSync(path.join(outDir, "_summary.json"), JSON.stringify({ project: projectId, at: new Date().toISOString(), counts: summary, total: total }, null, 2));
console.log("Done. Total documents:", total);
