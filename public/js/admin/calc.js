// Billing arithmetic. Money is rounded to 2 decimals.
export function round(n) { return Math.round((n + Number.EPSILON) * 100) / 100; }

export function calculate(ships, fx, charges) {
  const lines = ships.map(function (s) {
    const perUsd = round(s.usd / s.terminals);
    return Object.assign({}, s, { perUsd: perUsd, perBdt: round(s.usd / s.terminals * fx), bdt: round(s.usd * fx) });
  });
  const sum = function (list, key) { return round(list.reduce(function (t, x) { return t + x[key]; }, 0)); };
  const terminals = sum(lines, "terminals");
  const subtotal = sum(lines, "bdt");
  let running = subtotal;
  // Charges based on "Total Amount" come last, so they include the others
  const applied = charges.slice().sort(function (a, b) { return (a.basis === "Total Amount") - (b.basis === "Total Amount"); })
    .map(function (c) {
      let amount;
      if (c.type === "Percentage") amount = (c.basis === "Total Amount" ? running : subtotal) * c.value / 100;
      else amount = c.value * (c.currency === "USD" ? fx : 1) * (c.basis === "Per Terminal" ? terminals : c.basis === "Per Ship" ? lines.length : 1);
      amount = round(amount);
      running = round(running + amount);
      return { name: c.name, type: c.type, value: c.value, basis: c.basis, currency: c.currency, amountBdt: amount };
    });
  return { ships: lines, charges: applied, terminals: terminals, totalUsd: sum(lines, "usd"), subtotalBdt: subtotal, totalBdt: running };
}
