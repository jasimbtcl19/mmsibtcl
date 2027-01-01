// Public site search page (uses the shared static index)
import { searchSite } from "../shared/search-index.js";
const input = document.getElementById("q"), out = document.getElementById("results"), msg = document.getElementById("msg");
function run() {
  out.textContent = "";
  const q = input.value;
  if (!q.trim()) { msg.textContent = "Type a word to search — e.g. fee, deactivation, deposit, privacy"; return; }
  const list = searchSite(q);
  msg.textContent = list.length ? list.length + " result(s)" : "No results for “" + q + "”";
  list.forEach(function (it) { const a = document.createElement("a"); a.className = "search-hit"; a.href = it.p; a.textContent = it.t; out.appendChild(a); });
}
input.oninput = run;
const init = new URLSearchParams(location.search).get("q");
if (init) input.value = init;
run();
