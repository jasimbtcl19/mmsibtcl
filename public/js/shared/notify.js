// In-portal notification helper. A failed notification never blocks the main action.
import { addDoc, collection, serverTimestamp } from "../vendor/firebase.js?v=3";
export function notify(db, ownerUid, title, text, link, applicationId) {
  return addDoc(collection(db, "notifications"), {
    ownerUid: ownerUid,
    title: String(title).slice(0, 120),
    text: String(text).slice(0, 500),
    link: String(link || "").slice(0, 200),
    read: false,
    applicationId: String(applicationId || ""),
    createdAt: serverTimestamp()
  }).catch(function () {});
}
