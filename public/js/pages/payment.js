const box = document.getElementById("pay");
const app = load("application");

function receipt() {
  box.textContent = "";
  add(box, "h2", "Simulated receipt");
  add(box, "p", "Transaction: " + app.paid.ref);
  add(box, "p", "Method: " + app.paid.method);
  add(box, "p", "Amount: " + app.paid.amount + " Taka (no real money)");
  const q = document.createElement("div"); q.style.margin = "10px 0"; box.appendChild(q);
  import("../shared/qr.js").then(function (m) { return m.qrBox(q, "https://mmsibtcl.web.app/track.html", "Scan to open Track Application", 96); }).catch(function () {});
  const btn = add(box, "button", "Print receipt");
  btn.onclick = function () { window.print(); };
}

if (!app) {
  add(box, "p", "There is nothing to pay.");
} else if (app.paid) {
  receipt();
} else {
  const amount = SERVICES[app.service].fees.reduce(function (sum, f) { return sum + f[1]; }, 0);
  add(box, "p", "Demand Note DN-" + app.ref + ": " + amount + " Taka");
  const select = add(add(box, "label", "Payment method"), "select");
  ["Simulated bKash", "Simulated Card", "Simulated SSLCommerz", "Simulated ekpay"].forEach(function (m) { add(select, "option", m); });
  const msg = add(box, "p");
  msg.className = "msg";
  const actions = add(box, "div");
  actions.className = "actions";
  add(actions, "button", "Test a failed payment").onclick = function () {
    msg.textContent = "Payment failed (simulated). You can try again.";
  };
  const ok = add(actions, "button", "Pay");
  ok.className = "primary";
  ok.onclick = function () {
    app.paid = { ref: "SIM-" + Date.now(), method: select.value, amount: amount };
    if (save("application", app)) receipt();
  };
}
