import { db } from "../firebase/app.js";
import { $, requireUser } from "./common.js";
import { collection, addDoc, getDocs, query, where, serverTimestamp } from "https://www.gstatic.com/firebasejs/13.2.0/firebase-firestore.js";

const user = await requireUser();
// A service page can pre-fill the subject of a request
$("subject").value = (new URLSearchParams(location.search).get("subject") || "").slice(0, 150);

async function load() {
  const snap = await getDocs(query(collection(db, "complaints"), where("ownerUid", "==", user.uid)));
  $("list").textContent = snap.empty ? "No complaints yet." : "";
  snap.docs.map(function (d) { return d.data(); })
    .sort(function (a, b) { return b.createdAt.seconds - a.createdAt.seconds; })
    .forEach(function (c) {
      const box = document.createElement("div");
      box.className = "box";
      [c.subject + " (" + c.status + ")", c.createdAt.toDate().toLocaleDateString("en-GB"), c.description, "BTCL response: " + (c.response || "not yet")]
        .forEach(function (t) { box.appendChild(document.createElement("p")).textContent = t; });
      $("list").appendChild(box);
    });
}

$("form").onsubmit = async function (event) {
  event.preventDefault();
  const submit = event.submitter;
  submit.disabled = true;
  try {
    await addDoc(collection(db, "complaints"), {
      ownerUid: user.uid, email: user.email, subject: $("subject").value.trim(), description: $("description").value.trim(),
      status: "Open", response: "", createdAt: serverTimestamp(), updatedAt: serverTimestamp()
    });
    event.target.reset();
    $("msg").textContent = "Complaint submitted.";
    await load();
  } catch (error) {
    $("msg").textContent = "Could not submit (" + error.code + ").";
  }
  submit.disabled = false;
};

try {
  await load();
  $("panel").hidden = false;
  $("msg").textContent = "";
} catch (error) {
  $("msg").textContent = "Could not load. Check the Firestore rules.";
}
