// Draws the same header and footer on every page.
const links = [
  ["index.html", "Home"],
  ["services.html", "Services & Fees"],
  ["other-services.html", "Other Services (VAS)"],
  ["deactivation.html", "Terminal & MMSI Deactivation"],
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
  '<footer><div class="wrap cols"><div><h3>MMSI Service</h3><p>Bangladesh Telecommunications Company Limited</p></div>' +
  '<div><h3>Services</h3><a href="services.html">Services &amp; Fees</a><a href="other-services.html">Other Services (VAS)</a><a href="deactivation.html">Deactivation</a></div>' +
  '<div><h3>Help</h3><a href="about.html">About</a><a href="faq.html">FAQ</a><a href="contact.html">Contact Us</a></div>' +
  '<div><h3>Get in touch</h3><p>37/E, Telejogajog Bhaban, Eskaton Garden, Dhaka-1000</p><a href="tel:02226669998">02226669998</a><a href="https://btcl.gov.bd">btcl.gov.bd</a></div></div></footer>';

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

// When someone is signed in, "Log in/Register" becomes a profile menu
(async function () {
  try {
    const { auth, getProfile } = await import("../firebase/app.js");
    const { onAuthStateChanged, signOut } = await import("https://www.gstatic.com/firebasejs/13.2.0/firebase-auth.js");

    onAuthStateChanged(auth, async function (user) {
      const loginLink = document.querySelector('.top nav a[href="login.html"]');
      if (!user || !loginLink) return;
      const profile = await getProfile(user.uid).catch(function () { return null; });
      const name = (profile && profile.name) || user.displayName || user.email;
      const picture = (profile && profile.photoURL) || user.photoURL;

      const menu = document.createElement("details");
      menu.className = "account";
      const summary = menu.appendChild(document.createElement("summary"));
      summary.className = "avatar";
      summary.setAttribute("aria-label", "My account, signed in as " + name);
      if (picture) {
        const img = summary.appendChild(document.createElement("img"));
        img.referrerPolicy = "no-referrer";
        img.alt = "";
        img.src = picture;
      } else {
        summary.textContent = name.charAt(0).toUpperCase();
      }

      const box = menu.appendChild(document.createElement("div"));
      box.className = "account-box";
      [["strong", name], ["small", user.email], ["small", "Signed in"]].forEach(function (item) {
        box.appendChild(document.createElement(item[0])).textContent = item[1];
      });
      [["dashboard.html", "Dashboard"], ["applicant/settings.html", "Edit name, picture, email, password"], ["applicant/profile.html", "Edit mobile and address"]].forEach(function (item) {
        const a = box.appendChild(document.createElement("a"));
        a.href = item[0];
        a.textContent = item[1];
      });
      const logout = box.appendChild(document.createElement("button"));
      logout.type = "button";
      logout.textContent = "Logout";
      logout.onclick = async function () {
        await signOut(auth);
        try { localStorage.removeItem("draft"); localStorage.removeItem("application"); } catch (e) {}
        location.href = "/login.html";
      };

      loginLink.replaceWith(menu);
      document.addEventListener("click", function (event) {
        if (!menu.contains(event.target)) menu.open = false;
      });
    });
  } catch (error) {
    console.error(error);
  }
})();
