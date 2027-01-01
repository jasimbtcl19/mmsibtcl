// Header, menu and footer for every page
// Web fonts load after the page is usable, so text shows immediately (faster)
if (!document.getElementById("font-loader")) {
  const fl = document.createElement("link");
  fl.id = "font-loader";
  fl.rel = "stylesheet";
  fl.href = "https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600&family=Noto+Sans+Bengali:wght@400;500;600&display=swap";
  document.head.appendChild(fl);
}
// Language switch (English / Bangla). Translations live in js/shared/i18n-bn.js (window.BN_MAP_BASE).
function lang() { try { return localStorage.getItem("lang") === "bn" ? "bn" : "en"; } catch (e) { return "en"; } }
function dict() { return window.BN_MAP_BASE || {}; }
function T(s) { return lang() === "bn" ? (dict()[s] || s) : s; }
var i18nObserver = null;
function trText(node) {
  const raw = node.nodeValue || "";
  const key = raw.trim();
  if (!key) return;
  const pn = node.parentNode && node.parentNode.nodeName;
  if (pn === "SCRIPT" || pn === "STYLE" || pn === "TEXTAREA") return;
  const bn = dict()[key];
  if (bn) node.nodeValue = raw.replace(key, bn);
}
function trEl(el) {
  if (!el) return;
  if (el.nodeType === 3) { trText(el); return; }
  if (el.nodeType !== 1) return;
  ["placeholder", "title", "aria-label"].forEach(function (a) {
    const v = el.getAttribute && el.getAttribute(a);
    if (v && dict()[v.trim()]) el.setAttribute(a, dict()[v.trim()]);
  });
  const w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT, null);
  let n; while ((n = w.nextNode())) trText(n);
}
function applyI18n() {
  document.documentElement.lang = lang() === "bn" ? "bn" : "en";
  if (lang() !== "bn") { if (i18nObserver) { i18nObserver.disconnect(); i18nObserver = null; } return; }
  trEl(document.body || document.documentElement);
  if (!i18nObserver && window.MutationObserver && (document.body || document.documentElement)) {
    i18nObserver = new MutationObserver(function (muts) {
      muts.forEach(function (m) {
        if (m.type === "characterData") trText(m.target);
        else m.addedNodes.forEach(function (n) { trEl(n); });
      });
    });
    i18nObserver.observe(document.body || document.documentElement, { childList: true, subtree: true, characterData: true });
  }
}
function setLang(l) { try { localStorage.setItem("lang", l); } catch (e) {} location.reload(); }
window.mmsiLang = { lang: lang, T: T, setLang: setLang, apply: applyI18n };

const menu = [
  ["Home", "index.html"],
  ["About", "about.html"],
  ["Services & Fees", "services.html", [["Services", "services.html"], ["Termination", "deactivation.html"], ["Fee Calculator", "fee-calculator.html"]]]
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
  '<header class="top">' +
  '<a class="brand" href="index.html" aria-label="BTCL MMSI Service"><img src="assets/gov.png" alt="Government of Bangladesh"><img src="assets/btcl.png" alt="BTCL"></a>' +
  '<nav class="main-nav" aria-label="Main">' + items + "</nav>" +
  '<div class="nav-actions">' +
  '<a href="login.html" class="nav-login">' + T("Login") + "</a>" +
  '<a href="login.html#register" class="nav-register">' + T("Register") + "</a>" +
  '<span class="bell-wrap"><button type="button" class="nav-bell" id="nav-bell" aria-label="' + T("Notifications") + '" aria-expanded="false" hidden>&#128276;<i class="bell-badge" id="bell-badge" hidden></i></button></span>' +
  '<span class="lang-switch" role="group" aria-label="Language">' +
  '<button type="button" data-lang="en" aria-pressed="' + (langNow === "en") + '">EN</button>' +
  '<button type="button" data-lang="bn" aria-pressed="' + (langNow === "bn") + '">বাংলা</button></span>' +
  "</div>" +
  '<button type="button" class="menu-btn" aria-expanded="false">Menu</button>' +
  "</header>";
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
  '<div><h3>Help</h3><a href="about.html">About</a><a href="faq.html">FAQ</a><a href="forms.html">Forms &amp; Documents</a><a href="fee-calculator.html">Fee Calculator</a><a href="contact.html">Contact</a></div>' +
  '<div><h3>Legal</h3><a href="privacy.html">Privacy Policy</a><a href="terms.html">Terms of Use</a><a href="refund.html">Refund &amp; Cancellation</a><a href="accessibility.html">Accessibility</a></div>' +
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

// Toast stack + skeleton placeholders, available on every page that loads this script
(function () {
  if (window.mmsiToast) return;
  const stack = document.createElement("div");
  stack.className = "toast-stack"; stack.id = "toast-stack"; stack.setAttribute("aria-live", "polite");
  document.body.appendChild(stack);
  window.mmsiToast = function (text, kind) {
    const t = document.createElement("div");
    t.className = "toast" + (kind === "ok" ? " ok" : kind === "err" ? " err" : kind === "info" ? " info" : "");
    const s2 = document.createElement("span"); s2.textContent = text; t.appendChild(s2);
    const x = document.createElement("button"); x.type = "button"; x.textContent = "\u00D7"; x.setAttribute("aria-label", "Dismiss");
    x.onclick = function () { t.remove(); };
    t.appendChild(x);
    stack.appendChild(t);
    setTimeout(function () { if (t.parentNode) t.remove(); }, 4200);
  };
  window.mmsiSkeleton = function (parent, cards) {
    if (!parent) return;
    parent.textContent = "";
    const wrap = document.createElement("div");
    const grid = document.createElement("div"); grid.className = "skel-grid";
    for (let i = 0; i < (cards || 4); i++) { const c2 = document.createElement("div"); c2.className = "skel skel-card"; grid.appendChild(c2); }
    wrap.appendChild(grid);
    for (let i = 0; i < 3; i++) { const l = document.createElement("div"); l.className = "skel skel-line"; l.style.width = (82 - i * 14) + "%"; wrap.appendChild(l); }
    parent.appendChild(wrap);
  };
})();

// Header notification bell with unread badge (dropdown list, mark read, view all)
let bellWired = false;
async function initBell(user) {
  const bell = document.getElementById("nav-bell"), badge = document.getElementById("bell-badge");
  if (!bell || bellWired) return;
  bellWired = true;
  try {
    const fs = await import("/js/vendor/firebase.js?v=3");
    const { db } = await import("/js/firebase/app.js");
    let items = [], panel = null;
    const load = async function () {
      const snap = await fs.getDocs(fs.query(fs.collection(db, "notifications"), fs.where("ownerUid", "==", user.uid)));
      items = snap.docs.map(function (d2) { return Object.assign({ id: d2.id }, d2.data()); })
        .sort(function (x, y) { return ((y.createdAt && y.createdAt.seconds) || 0) - ((x.createdAt && x.createdAt.seconds) || 0); });
    };
    function closePanel() { if (panel) { panel.remove(); panel = null; bell.setAttribute("aria-expanded", "false"); } }
    async function refresh() {
      await load();
      const unread = items.filter(function (n) { return !n.read; }).length;
      bell.hidden = false;
      if (unread) { badge.hidden = false; badge.textContent = unread > 9 ? "9+" : String(unread); }
      else badge.hidden = true;
    }
    function drawPanel() {
      panel = document.createElement("div"); panel.className = "bell-panel";
      const head = document.createElement("h4");
      head.appendChild(document.createTextNode("Notifications"));
      const all = document.createElement("button"); all.type = "button"; all.textContent = "Mark all read";
      all.onclick = async function () {
        for (const n of items.filter(function (x) { return !x.read; })) { try { await fs.updateDoc(fs.doc(db, "notifications", n.id), { read: true }); } catch (e) {} }
        await refresh(); closePanel();
        if (window.mmsiToast) window.mmsiToast("All notifications marked as read", "ok");
      };
      head.appendChild(all); panel.appendChild(head);
      if (!items.length) { const p2 = document.createElement("p"); p2.className = "small"; p2.textContent = "No notifications yet."; panel.appendChild(p2); }
      items.slice(0, 8).forEach(function (n) {
        const a = document.createElement("a");
        a.className = "bell-item" + (n.read ? "" : " unread");
        const link = n.link && /^[a-zA-Z0-9_\-./?=&]+$/.test(n.link) && n.link.slice(0, 2) !== "//" ? n.link.replace(/^\//, "") : "applicant/notifications.html";
        a.href = link; a.target = "_blank"; a.rel = "noopener";
        const tb = document.createElement("b"); tb.textContent = n.title || "Notification"; a.appendChild(tb);
        const tx = document.createElement("span"); tx.textContent = n.text || ""; a.appendChild(tx);
        const dt = document.createElement("small"); dt.textContent = n.createdAt && n.createdAt.toDate ? n.createdAt.toDate().toLocaleString("en-GB") : ""; a.appendChild(dt);
        a.onclick = async function () { if (!n.read) { try { await fs.updateDoc(fs.doc(db, "notifications", n.id), { read: true }); await refresh(); } catch (e) {} } };
        panel.appendChild(a);
      });
      const foot = document.createElement("div"); foot.className = "bell-foot";
      const v = document.createElement("a"); v.href = "applicant/notifications.html"; v.target = "_blank"; v.rel = "noopener"; v.textContent = "View all notifications \u2197";
      foot.appendChild(v); panel.appendChild(foot);
      const r = bell.getBoundingClientRect();
      const pw = Math.min(360, window.innerWidth - 24);
      panel.style.top = (r.bottom + 8) + "px";
      panel.style.left = Math.max(8, Math.min(r.right - pw, window.innerWidth - pw - 8)) + "px";
      document.body.appendChild(panel);
      bell.setAttribute("aria-expanded", "true");
    }
    bell.onclick = function (ev) {
      ev.stopPropagation();
      if (panel) { closePanel(); return; }
      refresh().then(drawPanel).catch(function () {});
    };
    document.addEventListener("click", function (ev) { if (panel && !panel.contains(ev.target) && ev.target !== bell) closePanel(); });
    document.addEventListener("keydown", function (ev) { if (ev.key === "Escape") closePanel(); });
    await refresh();
  } catch (e) { /* the bell is optional */ }
}

// When someone is signed in, "Log in/Register" becomes a profile menu
(async function () {
  try {
    const { auth, getProfile } = await import("../firebase/app.js");
    const { onAuthStateChanged, signOut } = await import("../vendor/firebase.js?v=3");

    onAuthStateChanged(auth, async function (user) {
      if (user) document.querySelectorAll('main a[href="login.html"]').forEach(function (a) { a.href = "/dashboard.html"; });
      const loginLink = document.querySelector(".top .nav-actions a.nav-login");
      const regLink = document.querySelector(".top .nav-actions a.nav-register");
      if (!user || !loginLink) return;
      const profile = await getProfile(user.uid).catch(function () { return null; });
      const name = (profile && profile.name) || user.displayName || user.email;

      // Keep the header exactly the same size as when signed out: same two pills (fixed width), same height.
      loginLink.href = "/dashboard.html";
      loginLink.textContent = T("Dashboard");
      loginLink.setAttribute("aria-label", "Go to my dashboard");

      if (regLink) {
        const menu = document.createElement("details");
        menu.className = "account";
        const summary = menu.appendChild(document.createElement("summary"));
        summary.className = "nav-register";
        summary.textContent = T("Account");
        summary.setAttribute("aria-label", "My account, signed in as " + name);
        const box = menu.appendChild(document.createElement("div"));
        box.className = "account-box";
        [["strong", name], ["small", user.email], ["small", T("Signed in")]].forEach(function (item) {
          box.appendChild(document.createElement(item[0])).textContent = item[1];
        });
        [["dashboard.html", "Dashboard"], ["applicant/settings.html", "Edit name, picture, email, password"], ["applicant/profile.html", "Edit mobile and address"]].forEach(function (item) {
          const a = box.appendChild(document.createElement("a"));
          a.href = "/" + item[0];
          a.textContent = T(item[1]) || item[1];
        });
        const logout = box.appendChild(document.createElement("button"));
        logout.type = "button";
        logout.textContent = T("Logout");
        logout.onclick = async function () {
          await signOut(auth);
          try { localStorage.removeItem("draft"); localStorage.removeItem("application"); } catch (e) {}
          location.href = "/login.html";
        };
        regLink.replaceWith(menu);
        document.addEventListener("click", function (event) {
          if (!menu.contains(event.target)) menu.open = false;
        });
      }
      initBell(user);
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
