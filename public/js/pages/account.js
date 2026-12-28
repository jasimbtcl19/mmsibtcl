// Shows the logged-in user on the dashboard and handles logout
import { auth } from "../firebase/app.js";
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
  box.textContent = "";
  add("h2", "Welcome, " + (user.displayName || user.email));
  add("p", "Email: " + user.email);
    const token = await user.getIdTokenResult(true);
  add("p", "Role: " + (token.claims.role || "applicant"));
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
