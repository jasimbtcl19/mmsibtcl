const form = document.getElementById("app-form");
const msg = document.getElementById("msg");
const draft = load("draft");
const key = new URLSearchParams(location.search).get("service") || (draft && draft.service) || "intl";
const service = SERVICES[key] ? key : "intl";
let changed = false;
document.getElementById("service-name").textContent = "Service: " + SERVICES[service].name;

if (draft) {
  Object.keys(draft.data).forEach(function (name) {
    if (form.elements[name]) form.elements[name].value = draft.data[name];
  });
}
form.oninput = function () { changed = true; };

function collect() {
  return { service: service, data: Object.fromEntries(new FormData(form)) };
}
document.getElementById("save").onclick = function () {
  const ok = save("draft", collect());
  if (ok) changed = false;
  msg.textContent = ok ? "Draft saved in this browser." : "Could not save the draft.";
};
document.getElementById("cancel").onclick = function () {
  if (!changed || confirm("Leave without saving your changes?")) location.href = "index.html";
};
form.onsubmit = function (event) {
  event.preventDefault();
  if (!confirm("Submit this application?")) return;
  const application = collect();
  application.ref = "DEMO-" + Date.now().toString().slice(-8);
  application.date = new Date().toLocaleDateString("en-GB");
  if (!save("application", application)) { msg.textContent = "Could not submit in this browser."; return; }
  try { localStorage.removeItem("draft"); } catch (e) {}
  location.href = "demand-note.html";
};
