// One-off: update service names in Firestore services/{intl,local1,local2}
// Usage: node scripts/update-service-names.mjs [--dry-run]
import crypto from "node:crypto";
import fs from "node:fs";

const DRY = process.argv.includes("--dry-run");
const keyPath = "D:/ITS/Projects/superadmin to Admin key/mmsibtcl-firebase-adminsdk-fbsvc-16d001f74c.json";
const key = JSON.parse(fs.readFileSync(keyPath, "utf8"));
const projectId = key.project_id;
const b64 = (b) => Buffer.from(b).toString("base64").replace(/=/g, "").replace(/\+/g, "-").replace(/\//g, "_");
const now = Math.floor(Date.now() / 1000);
const header = b64(JSON.stringify({ alg: "RS256", typ: "JWT" }));
const claims = b64(JSON.stringify({ iss: key.client_email, scope: "https://www.googleapis.com/auth/datastore", aud: key.token_uri, iat: now, exp: now + 3600 }));
const sig = b64(crypto.createSign("RSA-SHA256").update(header + "." + claims).sign(key.private_key));
const res = await fetch(key.token_uri, { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body: "grant_type=urn:ietf:params:oauth:grant-type:jwt-bearer&assertion=" + header + "." + claims + "." + sig });
const { access_token } = await res.json();
if (!access_token) throw new Error("token error");

const names = {
  intl: "International Communication (MMSI & AA)",
  local1: "Local Communication-1 (MMSI)",
  local2: "Local Communication-2 (MMSI)"
};
const base = `https://firestore.googleapis.com/v1/projects/${projectId}/databases/(default)/documents/services/`;
for (const [id, name] of Object.entries(names)) {
  if (DRY) { console.log("would update", id, "->", name); continue; }
  const r = await fetch(base + id + "?updateMask.fieldPaths=name", {
    method: "PATCH",
    headers: { Authorization: "Bearer " + access_token, "Content-Type": "application/json" },
    body: JSON.stringify({ fields: { name: { stringValue: name } } })
  });
  const j = await r.json();
  console.log(id, r.status, j.error ? JSON.stringify(j.error).slice(0, 160) : (j.fields && j.fields.name && j.fields.name.stringValue));
}
