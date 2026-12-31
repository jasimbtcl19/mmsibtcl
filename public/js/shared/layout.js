// Header, menu and footer for every page
// Web fonts load after the page is usable, so text shows immediately (faster)
if (!document.getElementById("font-loader")) {
  const fl = document.createElement("link");
  fl.id = "font-loader";
  fl.rel = "stylesheet";
  fl.href = "https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600&family=Noto+Sans+Bengali:wght@400;500;600&display=swap";
  document.head.appendChild(fl);
}
// Language switch (English / Bangla) — stored in localStorage; applies to nav, hero and marked labels
const BN = {
  "Home": "হোম", "About": "আমাদের সম্পর্কে", "Service & Fees": "সেবা ও ফি", "Service": "সেবা",
  "Application for Service": "সেবার আবেদন", "Deactivation": "নিষ্ক্রিয়করণ", "Billing & Payments": "বিল ও পেমেন্ট",
  "Track Application": "আবেদন ট্র্যাক করুন", "Login / My Dashboard": "লগইন / আমার ড্যাশবোর্ড",
  "BANGLADESH'S SOLE MMSI ALLOCATION AUTHORITY": "বাংলাদেশের একমাত্র MMSI বরাদ্দকারী কর্তৃপক্ষ",
  "Your Vessel. Your Identity. Our Service.": "আপনার জাহাজ। আপনার পরিচয়। আমাদের সেবা।",
  "MMSI Allocation & Accounting Authority Services": "MMSI বরাদ্দ ও অ্যাকাউন্টিং অথরিটি সেবা",
  "A dedicated digital platform for MMSI applications, number allocation to Bangladesh-flagged vessels, and Accounting Authority services.": "MMSI আবেদন, বাংলাদেশি পতাকাবাহী জাহাজে নম্বর বরাদ্দ ও অ্যাকাউন্টিং অথরিটি সেবার জন্য একটি নিবেদিত ডিজিটাল প্ল্যাটফর্ম।",
  "Apply for MMSI": "MMSI-এর জন্য আবেদন করুন", "Apply for Service": "সেবার জন্য আবেদন করুন",
  "Services": "সেবা", "Help": "সহায়তা", "Get in touch": "যোগাযোগ",
  "Our MMSI Services": "আমাদের MMSI সেবা", "Choose the appropriate service for your vessel.": "আপনার জাহাজের জন্য উপযুক্ত সেবা বেছে নিন।",
  "Apply Now": "এখনই আবেদন করুন", "Required documents": "প্রয়োজনীয় কাগজপত্র"
};
function lang() { try { return localStorage.getItem("lang") === "bn" ? "bn" : "en"; } catch (e) { return "en"; } }
function T(s) { return lang() === "bn" ? (BN[s] || s) : s; }
function applyI18n() {
  document.documentElement.lang = lang() === "bn" ? "bn" : "en";
  document.querySelectorAll("[data-i18n]").forEach(function (el) {
    const k = el.getAttribute("data-i18n");
    el.textContent = T(k);
  });
}
function setLang(l) { try { localStorage.setItem("lang", l); } catch (e) {} location.reload(); }
window.mmsiLang = { lang: lang, T: T, setLang: setLang };

const menu = [
  ["Home", "index.html"],
  ["About", "about.html"],
  ["Service & Fees", "services.html", [["Service", "services.html"], ["Application for Service", "application.html"], ["Deactivation", "deactivation.html"]]],
  ["Billing & Payments", "applicant/demand-notes.html"],
  ["Track Application", "track.html"]
];

const current = location.pathname.split("/").pop().replace(".html", "") || "index";
function link(item) {
  const here = item[1].split("#")[0].replace(".html", "") === current ? ' aria-current="page"' : "";
  return '<a href="' + item[1] + '"' + here + ">" + T(item[0]) + "</a>";
}
const items = menu.map(function (m) {
  if (!m[2]) return link(m);
  return '<div class="drop"><button type="button" aria-expanded="false">' + T(m[0]) + ' ▾</button><div class="sub">' + m[2].map(link).join("") + "</div></div>";
}).join("");

const langNow = lang();
document.getElementById("site-header").innerHTML =
  '<p class="demo">Demonstration website. Not an official BTCL service yet.</p>' +
  '<header class="top"><a class="brand" href="index.html" aria-label="BTCL MMSI Service"><img src="assets/gov.png" alt="Government of Bangladesh"><img src="assets/btcl.png" alt="BTCL"></a>' +
  '<button type="button" class="menu-btn" aria-expanded="false">Menu</button>' +
  '<nav aria-label="Main">' + items + '<a href="login.html" class="nav-login">' + T("Login / My Dashboard") + "</a>" +
  '<span class="lang-switch" role="group" aria-label="Language">' +
  '<button type="button" data-lang="en" aria-pressed="' + (langNow === "en") + '">EN</button>' +
  '<button type="button" data-lang="bn" aria-pressed="' + (langNow === "bn") + '">বাংলা</button></span></nav></header>';
document.querySelectorAll(".lang-switch button").forEach(function (b) {
  b.onclick = function () { setLang(b.getAttribute("data-lang")); };
});
applyI18n();

const menuButton = document.querySelector(".menu-btn");
menuButton.onclick = function () {
  menuButton.setAttribute("aria-expanded", menuButton.parentElement.classList.toggle("open"));
};

document.querySelectorAll(".drop > button").forEach(function (button) {
  button.onclick = function () {
    const open = button.parentElement.classList.toggle("open");
    button.setAttribute("aria-expanded", open);
  };
});

document.getElementById("site-footer").innerHTML =
  '<footer><div class="wrap cols"><div><h3>MMSI Service</h3><p>Bangladesh Telecommunications Company Limited</p></div>' +
  '<div><h3>Services</h3><a href="services.html">MMSI Services</a><a href="other-services.html">Other Vessel Services</a><a href="deactivation.html">Deactivation Services</a><a href="track.html">Track Application</a></div>' +
  '<div><h3>Help</h3><a href="about.html">About</a><a href="faq.html">FAQ</a><a href="forms.html">Forms &amp; Documents</a><a href="contact.html">Contact</a></div>' +
  '<div><h3>Get in touch</h3><p>37/E, Telejogajog Bhaban, Eskaton Garden, Dhaka-1000</p><a href="tel:02226669998">02226669998</a><a href="https://wa.me/8801550151862" target="_blank" rel="noopener">WhatsApp: 01550151862</a><a href="mailto:mngr.its2@btcl.gov.bd">mngr.its2@btcl.gov.bd</a><a href="https://btcl.gov.bd">btcl.gov.bd</a></div></div></footer>';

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
    const { onAuthStateChanged, signOut } = await import("../vendor/firebase.js?v=3");

    onAuthStateChanged(auth, async function (user) {
      if (user) document.querySelectorAll('main a[href="login.html"]').forEach(function (a) { a.href = "/dashboard.html"; });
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

// Contact page: prepare an email from the form
const contactForm = document.getElementById("contact-form");
if (contactForm) {
  contactForm.onsubmit = function (event) {
    event.preventDefault();
    const value = function (id) { return document.getElementById("c-" + id).value.trim(); };
    const body = "Name: " + value("name") + "\nOrganization: " + value("org") + "\nEmail: " + value("email") +
      "\nMobile: " + value("phone") + "\n\n" + value("message");
    location.href = "mailto:mngr.its2@btcl.gov.bd?subject=" + encodeURIComponent(value("subject")) + "&body=" + encodeURIComponent(body);
  };
}

// Home page service tabs
document.querySelectorAll("[data-tab]").forEach(function (tab) {
  tab.onclick = function () {
    document.querySelectorAll("[data-tab]").forEach(function (other) {
      other.setAttribute("aria-selected", other === tab);
      document.getElementById(other.dataset.tab).hidden = other !== tab;
    });
  };
});

// Billing menu: show staff entries only to the people who may use them
(async function () {
  const staffLinks = {
    "admin/invoicing.html": ["superadmin", "revenue"],
    "admin/billing.html": ["superadmin", "admin", "officer"]
  };
  const links = Object.keys(staffLinks).map(function (href) { return document.querySelector('.sub a[href="' + href + '"]'); });
  links.forEach(function (a) { if (a) a.style.display = "none"; });
  try {
    const { auth, getProfile } = await import("../firebase/app.js");
    await auth.authStateReady();
    const user = auth.currentUser;
    if (!user) return;
    const token = await user.getIdTokenResult();
    const profile = await getProfile(user.uid);
    const role = token.claims.role || (profile && profile.status === "active" && profile.role);
    links.forEach(function (a) { if (a && staffLinks[a.getAttribute("href")].includes(role)) a.style.display = ""; });
  } catch (error) {
    console.error(error);
  }
})();
