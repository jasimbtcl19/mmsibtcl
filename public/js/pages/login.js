function show(name) {
  ["login", "register"].forEach(function (n) {
    document.getElementById(n + "-form").hidden = n !== name;
    document.getElementById("tab-" + n).setAttribute("aria-pressed", n === name);
  });
  document.getElementById("msg").textContent = "";
}
document.getElementById("tab-login").onclick = function () { show("login"); };
document.getElementById("tab-register").onclick = function () { show("register"); };

function notReady(event) {
  event.preventDefault();
  const pw = document.getElementById("pw");
  const msg = document.getElementById("msg");
  if (event.target.id === "register-form" && pw.value !== document.getElementById("pw2").value) {
    msg.textContent = "The two passwords do not match.";
    return;
  }
  event.target.reset();
  msg.textContent = "Accounts are not active yet. Login will work after Firebase is connected.";
}
document.getElementById("login-form").onsubmit = notReady;
document.getElementById("register-form").onsubmit = notReady;
