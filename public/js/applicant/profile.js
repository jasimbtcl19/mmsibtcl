import { db } from "../firebase/app.js";
import { $, requireUser, showDocuments } from "./common.js";
import { doc, getDoc, setDoc, serverTimestamp } from "https://www.gstatic.com/firebasejs/13.2.0/firebase-firestore.js";

const FIELDS = ["applicantType", "organisationName", "contactName", "phone", "address", "tradeLicenceNo"];
const user = await requireUser();
const ref = doc(db, "applicants", user.uid);

try {
  const snap = await getDoc(ref);
  if (snap.exists()) FIELDS.forEach(function (f) { $(f).value = snap.data()[f]; });
  await showDocuments(user.uid, "profile");
  $("panel").hidden = false;
  $("msg").textContent = "";
} catch (error) {
  $("msg").textContent = "Could not load. Check the Firestore rules.";
}

$("form").onsubmit = async function (event) {
  event.preventDefault();
  const data = { updatedAt: serverTimestamp() };
  FIELDS.forEach(function (f) { data[f] = $(f).value.trim(); });
  try {
    await setDoc(ref, data);
    $("msg").textContent = "Profile saved.";
  } catch (error) {
    $("msg").textContent = "Could not save (" + error.code + ").";
  }
  scrollTo(0, 0);
};
