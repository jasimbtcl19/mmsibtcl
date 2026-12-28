import { auth, db, getProfile } from "../firebase/app.js";
import { $, button } from "../applicant/common.js";
import { collection, doc, getDocs, updateDoc, serverTimestamp } from "https://www.gstatic.com/firebasejs/13.2.0/firebase-firestore.js";

async function load() {
  const snap = await getDocs(collection(db, "complaints"));
  $("list").textContent = snap.empty ? "No complaints." : "";
  snap.forEach(function (d) {
    const c = d.data();
    const box = document.createElement("div");
    box.className = "box";
    [c.subject + " (" + c.status + ")", "From: " + c.email, c.description].forEach(function (t) { box.appendChild(document.createElement("p")).textContent = t; });
    const reply = box.appendChild(document.createElement("input"));
    reply.value = c.response;
    reply.maxLength = 1000;
    reply.setAttribute("aria-label", "Officer response");
    const status = box.appendChild(document.createElement("select"));
    status.setAttribute("aria-label", "Complaint status");
    ["Open", "In Progress", "Resolved"].forEach(function (s) { status.add(new Option(s, s, false, s === c.status)); });
    button(box, "Save response", async function () {
      try {
        await updateDoc(doc(db, "complaints", d.id), { response: reply.value.trim(), status: status.value, updatedAt: serverTimestamp() });
        $("msg").textContent = "Saved.";
        await load();
      } catch (error) {
        $("msg").textContent = "Could not save (" + error.code + ").";
      }
    });
    $("list").appendChild(box);
  });
}

await auth.authStateReady();
const user = auth.currentUser;
const token = user ? await user.getIdTokenResult(true) : null;
const profile = user ? await getProfile(user.uid) : null;
const staff = token && (token.claims.role === "superadmin" || (profile && profile.status === "active" && ["admin", "officer"].includes(profile.role)));

if (!staff) {
  location.replace("/dashboard.html");
} else {
  try {
    await load();
    $("panel").hidden = false;
    $("msg").textContent = "";
  } catch (error) {
    $("msg").textContent = "Could not load. Check the Firestore rules.";
  }
}
