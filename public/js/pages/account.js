// Shows the logged-in user on the dashboard and handles logout
import { auth, getProfile } from "../firebase/app.js";
import { signOut, sendEmailVerification } from "https://www.gstatic.com/firebasejs/13.2.0/firebase-auth.js";

const box = document.getElementById("account");

function add(tag, text) {
  const el = document.createElement(tag);
  el.textContent = text;
  box.appendChild(el);
  return el;
}

await auth.authStateReady();
const user = auth.currentUser;

if (!user) {
  location.replace("login.html");
} else {
  const token = await user.getIdTokenResult(true);
  const profile = await getProfile(user.uid);
  if (profile && profile.status === "inactive") {
    await signOut(auth);
    location.replace("login.html");
  }
  const role = token.claims.role || (profile && profile.role) || "applicant";
  box.textContent = "";
  add("h2", "Welcome, " + (user.displayName || user.email));
  add("p", "Email: " + user.email);
  add("p", "Role: " + role);
  if (role === "superadmin") add("p", "").appendChild(Object.assign(document.createElement("a"), { href: "superadmin/users.html", textContent: "Open User Management" }));
  [["applicant/profile.html", "My Profile"], ["applicant/vessels.html", "My Vessels"], ["applicant/applications.html", "My Applications"], ["applicant/demand-notes.html", "Demand Notes"]].forEach(function (item) {
    add("p", "").appendChild(Object.assign(document.createElement("a"), { href: item[0], textContent: item[1] }));
  });
  if (role !== "applicant") add("p", "").appendChild(Object.assign(document.createElement("a"), { href: "admin/applications.html", textContent: "Review Applications" }));
  add("p", user.emailVerified ? "Email verified" : "Email not verified. Open the link we sent, then log in again.");
  if (!user.emailVerified) {
    const resend = add("button", "Send verification email again");
    resend.onclick = async function () {
      resend.disabled = true;
      try {
        await sendEmailVerification(user);
        resend.textContent = "Sent. Check your inbox.";
      } catch (error) {
        resend.textContent = "Could not send. Try again later.";
      }
    };
  }
  add("button", "Logout").onclick = async function () {
    await signOut(auth);
    // Remove preview data so the next person on this computer cannot see it
    try { localStorage.removeItem("draft"); localStorage.removeItem("application"); } catch (e) {}
    location.href = "login.html";
  };
}
