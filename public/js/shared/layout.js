// Draws the same header and footer on every page.
const links = [
  ["index.html", "Home"],
  ["dashboard.html", "Dashboard"],
  ["services.html", "Services"],
  ["login.html", "Log in/Register"]
];

const current = location.pathname.split("/").pop().replace(".html", "") || "index";

const menu = links.map(function (link) {
  const active = link[0].replace(".html", "") === current ? ' aria-current="page"' : "";
  return '<a href="' + link[0] + '"' + active + ">" + link[1] + "</a>";
}).join("");

document.getElementById("site-header").innerHTML =
  '<p class="demo">Demonstration website. Not an official BTCL service yet.</p>' +
  '<header class="top"><a class="brand" href="index.html"><img src="assets/gov.png" alt=""><img src="assets/btcl.png" alt="BTCL"> MMSI Service</a>' +
  '<nav aria-label="Main">' + menu + "</nav></header>";

document.getElementById("site-footer").innerHTML =
  '<footer><div class="wrap split"><p><a href="about.html">About</a> | <a href="faq.html">FAQ</a> | <a href="contact.html">Contact Us</a></p>' +
  '<address>MMSI Service<br>Bangladesh Telecommunications Company Limited<br>37/E, Telejogajog Bhaban, Eskaton Garden, Dhaka-1000<br>' +
  'Contact number: 02226669998<br><a href="https://btcl.gov.bd">btcl.gov.bd</a></address></div></footer>';

// Search box on the FAQ page
const search = document.getElementById("faq-search");
if (search) {
  search.addEventListener("input", function () {
    const word = search.value.trim().toLowerCase();
    let found = 0;
    document.querySelectorAll(".faq").forEach(function (item) {
      const match = item.textContent.toLowerCase().includes(word);
      item.hidden = !match;
      if (match) found++;
    });
    document.getElementById("no-result").hidden = found > 0;
  });
}
// Show a profile icon and Logout when someone is signed in
(async function () {
  try {
    const { auth } = await import("../firebase/app.js");
    const { onAuthStateChanged, signOut } = await import("https://www.gstatic.com/firebasejs/13.2.0/firebase-auth.js");

    onAuthStateChanged(auth, function (user) {
      const loginLink = document.querySelector('.top nav a[href="login.html"]');
      if (!user || !loginLink) return;

      const profile = document.createElement("a");
      profile.href = "applicant/profile.html";
      profile.className = "profile";
      profile.title = user.displayName || user.email;
      profile.setAttribute("aria-label", "My Profile");
      profile.innerHTML = '<svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor" aria-hidden="true"><circle cx="12" cy="8" r="4"/><path d="M4 21c0-4.4 3.6-7 8-7s8 2.6 8 7z"/></svg>';

      const logout = document.createElement("button");
      logout.type = "button";
      logout.textContent = "Logout";
      logout.onclick = async function () {
        await signOut(auth);
        try { localStorage.removeItem("draft"); localStorage.removeItem("application"); } catch (e) {}
        location.href = "/login.html";
      };

      loginLink.replaceWith(profile, logout);
    });
  } catch (error) {
    console.error(error);
  }
})();
