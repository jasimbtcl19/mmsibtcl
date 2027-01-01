// Reads (and with --enable, turns on) TOTP multi-factor authentication for the Firebase project.
// Requires the project to be on Identity Platform (Firebase console → Authentication → Settings → upgrade).
// Usage: node scripts/mfa-config.mjs [--enable] [--key=<service-account.json>]
import crypto from "node:crypto";
import fs from "node:fs";
const args = Object.fromEntries(process.argv.slice(2).map(function (a) { const m = a.match(/^--([^=]+)=(.*)$/); return m ? [m[1], m[2]] : [a.replace(/^--/, ""), true]; }));
const keyPath = args.key || process.env.GOOGLE_APPLICATION_CREDENTIALS || "D:/ITS/Projects/superadmin to Admin key/mmsibtcl-firebase-adminsdk-fbsvc-16d001f74c.json";
const key = JSON.parse(fs.readFileSync(keyPath, "utf8"));
const projectId = key.project_id;
function b64url(buf) { return Buffer.from(buf).toString("base64").replace(/=/g, "").replace(/\+/g, "-").replace(/\//g, "_"); }
async function token() {
  const now = Math.floor(Date.now() / 1000);
  const h = b64url(JSON.stringify({ alg: "RS256", typ: "JWT" }));
  const c = b64url(JSON.stringify({ iss: key.client_email, scope: "https://www.googleapis.com/auth/cloud-platform", aud: key.token_uri, iat: now, exp: now + 3600 }));
  const sig = b64url(crypto.createSign("RSA-SHA256").update(h + "." + c).sign(key.private_key));
  const res = await fetch(key.token_uri, { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body: "grant_type=urn:ietf:params:oauth:grant-type:jwt-bearer&assertion=" + h + "." + c + "." + sig });
  const j = await res.json();
  if (!j.access_token) throw new Error(JSON.stringify(j));
  return j.access_token;
}
const tk = await token();
const url = "https://identitytoolkit.googleapis.com/admin/v2/projects/" + projectId + "/config";
const get = await fetch(url, { headers: { Authorization: "Bearer " + tk } });
const cfg = await get.json();
console.log("GET config:", get.status);
if (cfg.error) console.log(" ", cfg.error.message, cfg.error.status);
else console.log("  signIn.email:", JSON.stringify((cfg.signIn || {}).email || {}), "\n  mfa:", JSON.stringify(cfg.mfa || cfg.multiFactorConfig || null).slice(0, 300));
if (args.enable) {
  const body = { mfa: { state: "ENABLED", providerConfigs: [{ state: "ENABLED", totpProviderConfig: { adjacentIntervals: 5 } }] } };
  const patch = await fetch(url + "?updateMask=mfa", { method: "PATCH", headers: { Authorization: "Bearer " + tk, "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const out = await patch.json();
  console.log("PATCH:", patch.status, out.error ? (out.error.message + " (" + out.error.status + ")") : JSON.stringify(out.mfa || out.multiFactorConfig || {}).slice(0, 300));
}
if (args.upgrade) {
  const initUrl = "https://identitytoolkit.googleapis.com/v2/projects/" + projectId + "/identityPlatform:initializeAuth";
  const r1 = await fetch(initUrl, { method: "POST", headers: { Authorization: "Bearer " + tk, "Content-Type": "application/json" }, body: "{}" });
  const t1 = await r1.text();
  console.log("UPGRADE initializeAuth:", r1.status, t1.slice(0, 300));
}
