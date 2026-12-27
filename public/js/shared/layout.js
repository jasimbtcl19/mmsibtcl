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
