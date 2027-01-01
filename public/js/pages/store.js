// Temporary storage in this browser. Firebase will replace it later.
const SERVICES = {
  intl: { name: "International Communication (MMSI & AA)", fees: [["Application Fee", 5000], ["Number Allocation Fee", 30000], ["Security Deposit", 100000]] },
  local1: { name: "Local Communication-1 (MMSI)", fees: [["Application Fee", 4000], ["Number Allocation Fee", 20000]] },
  local2: { name: "Local Communication-2 (MMSI)", fees: [["Application Fee", 2000], ["Number Allocation Fee", 5000]] },
  inmarsat: { name: "Inmarsat Number Allocation", fees: [["Security Deposit", 100000]] }
};

function load(key) {
  try { return JSON.parse(localStorage.getItem(key)); } catch (e) { return null; }
}

function save(key, value) {
  try { localStorage.setItem(key, JSON.stringify(value)); return true; } catch (e) { return false; }
}

// Adds an element with plain text (safe against injected HTML)
function add(parent, tag, text) {
  const el = document.createElement(tag);
  el.textContent = text || "";
  parent.appendChild(el);
  return el;
}
