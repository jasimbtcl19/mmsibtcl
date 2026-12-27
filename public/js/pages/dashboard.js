const box = document.getElementById("dash");
const app = load("application");
const draft = load("draft");
function link(text, href) { add(add(box, "p"), "a", text).href = href; }

if (app) {
  add(box, "h2", "Application " + app.ref);
  add(box, "p", SERVICES[app.service].name);
  add(box, "p", app.paid ? "Bill: Paid (simulated)" : "Bill: Pending");
  link("Open Demand Note", "demand-note.html");
} else {
  add(box, "p", "No submitted application.");
}
if (draft) link("Continue your draft", "application.html?service=" + draft.service);
link("Start a new application", "services.html");
