// Shared dashboard widgets: clickable stat cards, bar list and donut chart (no libraries)
function h(tag, text, cls) { const n = document.createElement(tag); if (text != null) n.textContent = text; if (cls) n.className = cls; return n; }

// Clickable summary card. If o.href is given the card is a link that opens the details page in a new tab.
export function statCard(o) {
  const c = h(o.href ? "a" : "article", null, "stat-card" + (o.tone ? " tone-" + o.tone : ""));
  if (o.href) { c.href = o.href; c.target = "_blank"; c.rel = "noopener"; }
  const top = h("div", null, "stat-top");
  const ic = h("span", o.icon || "\u2022", "stat-ico"); ic.setAttribute("aria-hidden", "true");
  top.appendChild(ic);
  const tx = h("div", null, "stat-tx");
  tx.appendChild(h("span", o.label, "stat-label"));
  tx.appendChild(h("strong", o.value, "stat-value" + (String(o.value).length > 10 ? " small" : "")));
  top.appendChild(tx);
  c.appendChild(top);
  if (o.sub) c.appendChild(h("span", o.sub, "stat-sub"));
  if (o.href) { const go = h("span", "\u2197", "stat-go"); go.setAttribute("aria-hidden", "true"); c.appendChild(go); }
  return c;
}

// Horizontal bars for a count per label
export function barList(parent, rows) {
  const box = h("div", null, "bar-list");
  const max = Math.max.apply(null, [1].concat(rows.map(function (r) { return r.count; })));
  rows.forEach(function (r) {
    const line = h("div", null, "bar-row");
    line.appendChild(h("span", r.label, "bar-label"));
    const track = h("div", null, "bar-track");
    const fill = h("i");
    fill.style.width = Math.round(r.count * 100 / max) + "%";
    if (r.color) fill.style.background = r.color;
    track.appendChild(fill);
    line.appendChild(track);
    line.appendChild(h("b", String(r.count), "bar-count"));
    box.appendChild(line);
  });
  parent.appendChild(box);
  return box;
}

// Donut chart with a legend
export function donut(parent, o) {
  const wrap = h("div", null, "donut-wrap");
  const d = h("div", null, "donut");
  const pct = Math.max(0, Math.min(100, Math.round(o.pct || 0)));
  d.style.background = "conic-gradient(" + (o.color || "#0a9d92") + " 0 " + pct + "%, #e3ecec " + pct + "% 100%)";
  d.appendChild(h("span", pct + "%", "donut-val"));
  wrap.appendChild(d);
  const leg = h("div", null, "donut-legend");
  leg.appendChild(h("b", o.label || ""));
  if (o.value) leg.appendChild(h("span", o.value, "stat-value small"));
  if (o.sub) leg.appendChild(h("span", o.sub, "stat-sub"));
  wrap.appendChild(leg);
  parent.appendChild(wrap);
  return wrap;
}
