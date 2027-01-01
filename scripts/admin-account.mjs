// Inspect (and with --grant, fix) the admin account's role.
// Usage: node scripts/admin-account.mjs [--email=jasimbtcl19@gmail.com] [--grant]
import crypto from "node:crypto";
import fs from "node:fs";
const args = Object.fromEntries(process.argv.slice(2).map(function (a) { const m = a.match(/^--([^=]+)=(.*)$/); return m ? [m[1], m[2]] : [a.replace(/^--/, ""), true]; }));
const email = args.email || "jasimbtcl19@gmail.com";
const key = JSON.parse(fs.readFileSync(args.key || "D:/ITS/Projects/superadmin to Admin key/mmsibtcl-firebase-adminsdk-fbsvc-16d001f74c.json", "utf8"));
const pid = key.project_id;
function b64url(b) { return Buffer.from(b).toString("base64").replace(/=/g, "").replace(/\+/g, "-").replace(/\//g, "_"); }
const now = Math.floor(Date.now() / 1000);
function jwt(scope) { const h = b64url(JSON.stringify({ alg: "RS256", typ: "JWT" })); const c = b64url(JSON.stringify({ iss: key.client_email, scope: scope, aud: key.token_uri, iat: now, exp: now + 3600 })); const sig = b64url(crypto.createSign("RSA-SHA256").update(h + "." + c).sign(key.private_key)); return h + "." + c + "." + sig; }
async function tok(scope) { const r = await fetch(key.token_uri, { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body: "grant_type=urn:ietf:params:oauth:grant-type:jwt-bearer&assertion=" + jwt(scope) }); const j = await r.json(); if (!j.access_token) throw new Error(JSON.stringify(j)); return j.access_token; }
const tkAuth = await tok("https://www.googleapis.com/auth/identitytoolkit");
const tkDb = await tok("https://www.googleapis.com/auth/datastore");
const look = await (await fetch("https://identitytoolkit.googleapis.com/v1/projects/" + pid + "/accounts:lookup", { method: "POST", headers: { Authorization: "Bearer " + tkAuth, "Content-Type": "application/json" }, body: JSON.stringify({ email: email }) })).json();
if (!look.users || !look.users.length) { console.log("No auth account for", email); process.exit(1); }
const u = look.users[0];
console.log("Auth account:", u.localId, "| email:", u.email, "| verified:", !!u.emailVerified, "| disabled:", !!u.disabled, "| claims:", u.customAttributes || "(none)");
const dbBase = "https://firestore.googleapis.com/v1/projects/" + pid + "/databases/(default)/documents";
const docUrl = dbBase + "/users/" + u.localId;
const g = await fetch(docUrl, { headers: { Authorization: "Bearer " + tkDb } });
const doc = await g.json();
console.log("users/" + u.localId + ":", g.status === 404 ? "(no document)" : JSON.stringify(Object.keys(doc.fields || {})) + " role=" + (doc.fields && doc.fields.role ? doc.fields.role.stringValue : "?" ) + " status=" + (doc.fields && doc.fields.status ? doc.fields.status.stringValue : "?"));
if (args.grant) {
  const up = await fetch("https://identitytoolkit.googleapis.com/v1/projects/" + pid + "/accounts:update", { method: "POST", headers: { Authorization: "Bearer " + tkAuth, "Content-Type": "application/json" }, body: JSON.stringify({ localId: u.localId, customAttributes: JSON.stringify({ role: "superadmin" }) }) });
  console.log("custom claims set:", up.status);
  const fields = { role: { stringValue: "superadmin" }, status: { stringValue: "active" } };
  const patch = await fetch(docUrl + "?updateMask.fieldPaths=role&updateMask.fieldPaths=status", { method: "PATCH", headers: { Authorization: "Bearer " + tkDb, "Content-Type": "application/json" }, body: JSON.stringify({ fields: fields }) });
  console.log("users doc updated:", patch.status);
  if (!u.emailVerified) { const v = await fetch("https://identitytoolkit.googleapis.com/v1/projects/" + pid + "/accounts:update", { method: "POST", headers: { Authorization: "Bearer " + tkAuth, "Content-Type": "application/json" }, body: JSON.stringify({ localId: u.localId, emailVerified: true }) }); console.log("email verified set:", v.status); }
}
