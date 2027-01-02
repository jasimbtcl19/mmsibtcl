// Update services/imn fees: security deposit 100,000 BDT per terminal (Application & allocation stay 0)
// Usage: node scripts/update-imn-fee.mjs [--dry-run]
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

const url = `https://firestore.googleapis.com/v1/projects/${projectId}/databases/(default)/documents/services/imn?updateMask.fieldPaths=fees&updateMask.fieldPaths=total`;
const body = {
  fields: {
    fees: { mapValue: { fields: {
      application: { integerValue: "0" },
      allocation: { integerValue: "0" },
      handling: { stringValue: "" },
      deposit: { integerValue: "100000" }
    } } },
    total: { integerValue: "100000" }
  }
};
if (DRY) { console.log("would PATCH services/imn:", JSON.stringify(body)); process.exit(0); }
const r = await fetch(url, { method: "PATCH", headers: { Authorization: "Bearer " + access_token, "Content-Type": "application/json" }, body: JSON.stringify(body) });
const j = await r.json();
console.log("services/imn:", r.status, j.error ? JSON.stringify(j.error).slice(0, 200) : JSON.stringify(j.fields && { fees: j.fields.fees, total: j.fields.total }));
