// In-portal notification helper. A failed notification never blocks the main action.
// Optional e-mail: when firebase-config.js has notifyWebhookUrl (Google Apps Script web app), it also posts the
// notification so the customer gets an e-mail — best effort, errors are swallowed.
import { addDoc, collection, doc, getDoc, serverTimestamp } from "../vendor/firebase.js?v=3";
import { firebaseConfig } from "../firebase/app.js";

async function sendEmail(payload) {
  const url = firebaseConfig && firebaseConfig.notifyWebhookUrl;
  if (!url) return;
  try {
    await fetch(url, { method: "POST", mode: "no-cors", headers: { "Content-Type": "text/plain;charset=utf-8" }, body: JSON.stringify(payload) });
  } catch (e) { /* e-mail is best effort */ }
}

export function notify(db, ownerUid, title, text, link, applicationId) {
  return addDoc(collection(db, "notifications"), {
    ownerUid: ownerUid,
    title: String(title).slice(0, 120),
    text: String(text).slice(0, 500),
    link: String(link || "").slice(0, 200),
    read: false,
    applicationId: String(applicationId || ""),
    createdAt: serverTimestamp()
  }).then(async function () {
    let email = "", name = "";
    try { const u = await getDoc(doc(db, "users", ownerUid)); if (u.exists()) { email = u.data().email || ""; name = u.data().name || ""; } } catch (e) {}
    if (email) sendEmail({ to: email, name: name, title: String(title).slice(0, 120), text: String(text).slice(0, 500), link: "https://mmsibtcl.web.app/" + String(link || "").replace(/^\//, ""), at: new Date().toISOString() });
  }).catch(function () {});
}
