// Service catalogue and fees. Defaults below are used only when the Firestore
// `services` collection is empty; otherwise admin-managed values override them in place.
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
  intl: { application: 5000, allocation: 30000, deposit: 100000 },
  local1: { application: 4000, allocation: 20000, deposit: 0 },
  local2: { application: 2000, allocation: 5000, deposit: 0 },
  inmarsat: { application: 0, allocation: 0, deposit: 100000 },
  // Value Added Services — application fee FREE
  ownership: { application: 0, allocation: 0, deposit: 0 },
  namechange: { application: 0, allocation: 0, deposit: 0 },
  otherinfo: { application: 0, allocation: 0, deposit: 0 },
  imn: { application: 0, allocation: 0, deposit: 0 }
};

export const CATEGORY = {
  intl: "MMSI", local1: "MMSI", local2: "MMSI",
  inmarsat: "Other", ownership: "Other", namechange: "Other", imn: "Other", otherinfo: "Other",
  mmsideact: "Deactivation", termdeact: "Deactivation"
};

export const DESCRIPTIONS = {
  intl: "For ocean-going vessels that need an MMSI number and an Accounting Authority (AA) for international satellite communication.",
  local1: "For vessels operating in local / coastal areas under Local Communication-1 tariff.",
  local2: "For vessels operating in local / inland waters under Local Communication-2 tariff.",
  inmarsat: "Additional Inmarsat Mobile Number (IMN) for an existing MMSI holder.",
  ownership: "For changing the ownership of an MS/MES, the existing and new owners jointly apply to the Managing Director, BTCL with joint signatures and supporting documents (updated Certificate of Registry, Bill of Sale/Transfer Agreement, and others).",
  namechange: "For changing the name of an MS/MES, the customer applies to the Managing Director, BTCL with an explanation and supporting documents (name-change approval, updated Certificate of Registry, and others).",
  imn: "If additional IMNs are required, the customer applies to the Managing Director, BTCL specifying the reason, installed/proposed SAT-C terminals and the number of additional IMNs required.",
  otherinfo: "For changing any other information related to an MS/MES, the customer applies to the Managing Director, BTCL with an explanation and supporting documents.",
  mmsideact: "Deactivate the MMSI number of a vessel that is sold, scrapped or withdrawn from service.",
  termdeact: "Deactivate a single Inmarsat terminal / IMN of a vessel while keeping the MMSI."
};

export const ENABLED = {};
export const VAT_RATE = 0.15;
export function vatOf(f) { return Math.round((f.application + f.allocation) * VAT_RATE); }
export function totalOf(f) { return f.application + f.allocation + vatOf(f) + f.deposit; }
export function isServiceEnabled(key) { return ENABLED[key] !== false; }

// Loads the admin-managed `services` collection and merges it into the objects above.
export async function loadRegistry(db) {
  try {
    const m = await import("../vendor/firebase.js?v=3");
    const snap = await m.getDocs(m.collection(db, "services"));
    snap.forEach(function (d) {
      const s = d.data() || {};
      if (s.name) SERVICES[d.id] = s.name;
      if (s.category) CATEGORY[d.id] = s.category;
      if (s.description) DESCRIPTIONS[d.id] = s.description;
      if (s.fees) {
        FEES[d.id] = {
          application: Number(s.fees.application) || 0,
          allocation: Number(s.fees.allocation) || 0,
          deposit: Number(s.fees.deposit) || 0,
          handling: s.fees.handling || undefined
        };
      }
      ENABLED[d.id] = s.enabled !== false;
    });
  } catch (error) { /* keep defaults */ }
}
