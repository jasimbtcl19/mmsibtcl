// Service names and fee table, shared by applicant pages, dashboard and service pages.
// 15% VAT applies ONLY to the application processing fee and the MMSI number allocation
// fee (MMSIAF) — never to the security deposit.
export const SERVICES = {
  intl: "MMSI - International Communication",
  local1: "MMSI - Local Communication-1",
  local2: "MMSI - Local Communication-2",
  inmarsat: "Inmarsat Number Allocation",
  ownership: "Vessel Ownership Change",
  namechange: "Vessel Name Change",
  imn: "Additional IMN Allotment",
  otherinfo: "Other Relevant Information Change",
  mmsideact: "MMSI Deactivation",
  termdeact: "Terminal/IMN Deactivation"
};

export const FEES = {
  intl: { application: 5000, allocation: 30000, deposit: 100000, handling: "25% of Satellite Invoice" },
  local1: { application: 4000, allocation: 20000, deposit: 0 },
  local2: { application: 2000, allocation: 5000, deposit: 0 },
  inmarsat: { application: 0, allocation: 0, deposit: 100000 }
};
export const VAT_RATE = 0.15;
export function vatOf(f) { return Math.round((f.application + f.allocation) * VAT_RATE); }
export function totalOf(f) { return f.application + f.allocation + vatOf(f) + f.deposit; }
