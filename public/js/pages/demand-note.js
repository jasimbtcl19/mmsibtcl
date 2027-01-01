const box = document.getElementById("note");
const app = load("application");
if (!app) {
  add(box, "p", "No demand note yet. Choose a service and submit an application first.");
  add(box, "a", "View services").href = "services.html";
} else {
  const s = SERVICES[app.service];
  add(box, "p", "SAMPLE - preview only. In the real service BTCL reviews first.");
  add(box, "p", "Demand Note Number: DN-" + app.ref + "   Date: " + app.date);
  add(box, "p", "Organization Name: " + app.data.org);
  add(box, "p", "Ship/Station Name: " + app.data.ship);
  add(box, "h2", s.name);
  const table = add(box, "table");
  let total = 0;
  s.fees.concat([["Total", null]]).forEach(function (fee) {
    const row = add(table, "tr");
    add(row, "td", fee[0]);
    add(row, "td", (fee[1] === null ? total : fee[1]) + " Taka");
    total += fee[1] || 0;
  });
  add(box, "p", app.paid ? "Status: Paid (simulated)" : "Status: Awaiting payment");
  const q = document.createElement("div"); q.style.margin = "10px 0"; box.appendChild(q);
  import("../shared/qr.js").then(function (m) { return m.qrBox(q, "https://mmsibtcl.web.app/track.html", "Scan to open Track Application", 96); }).catch(function () {});
  const actions = add(box, "div");
  actions.className = "actions";
  const pdf = add(actions, "button", "Download PDF");
  pdf.onclick = function () { window.print(); };
  if (!app.paid) {
    const pay = add(actions, "a", "Pay Now");
    pay.href = "payment.html";
    pay.className = "apply";
  }
}
