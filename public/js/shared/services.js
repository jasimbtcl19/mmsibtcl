// Service catalogue and fees. Defaults below are used only when the Firestore
// `services` collection is empty; otherwise admin-managed values override them in place.
// 15% VAT applies ONLY to the application processing fee and the MMSI number allocation
// fee (MMSIAF) — never to the security deposit.
export const SERVICES = {
  intl: "International Communication (MMSI & AA)",
  local1: "Local Communication-1 (MMSI)",
  local2: "Local Communication-2 (MMSI)",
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
  imn: { application: 0, allocation: 0, deposit: 100000 }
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
// Required-document lists: built-in defaults, overridable by admin (services/{key}.docs)
export const REG_DOCS = {};
export function docsFor(key) { return REG_DOCS[key] || DEFAULT_DOCS[key] || DEFAULT_DOCS.other; }
export const DEFAULT_DOCS = {};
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
      if (Array.isArray(s.docs) && s.docs.length) {
        REG_DOCS[d.id] = s.docs.map(function (x) {
          if (Array.isArray(x)) return [String(x[0] || ""), !!x[1]];
          return [String(x.label || ""), !!x.mandatory];
        }).filter(function (x) { return x[0]; });
      }
    });
  } catch (error) { /* keep defaults */ }
}

// Built-in required-document lists (used when services/{key}.docs is not set)
const INTL = [
  ["MMSI Service Application Form", true],
  ["Signed MMSI Application", true],
  ["Certificate of Provisional Registry", true],
  ["Continuous Synopsis Record and or Bill of Sale/Transfer Agreement", false],
  ["Newspaper Advertisement regarding change of name", false],
  ["Safety Equipment Certificate (SEC), Safety Radio Certificate (SRC), and Safety Construction Certificate (SCC).", false],
  ["Updated Trade Licence, Income Tax Certificate/Attestation, TIN Certificate, BIN Certificate, and a copy of the applicant's National Identity Card", false],
  ["Call Sign Allocation/Renewal Certificate.", true],
  ["Duly completed and signed updated Inmarsat SARF.", true],
  ["UNDERTAKING CUM GUARANTEE, on BDT 300 non-judicial stamp", true],
  ["Supporting organizational documents (as applicable)", false, [
    "(a) For jointly owned entities/limited companies: Company Registration Certificate, Memorandum of Association and Articles of Association.",
    "(b) For autonomous/statutory bodies/government organizations: Statutory Order, Act or Ordinance establishing the organization.",
    "(c) For projects: Approval letter from the project implementing office/organization."
  ]],
  ["Updated NOC of Due", false]
];
const LOCAL = INTL.filter(function (d, i) { return i !== 8; });
const DEACT = [
  ["Certificate confirming payment of all outstanding dues to BTCL against the relevant MS/MES, including adjustment of the security deposit, issued by the relevant BTCL Billing Section.", true],
  ["Certificate issued by the relevant authority regarding the sale/scrapping of the MS/MES, where applicable.", false],
  ["Continuous Synopsis Record issued by the relevant authority.", true],
  ["Certificate regarding cancellation of MS/MES registration issued by the relevant authority.", true]
];
const OTHER = [["Supporting document. The required list is to be confirmed by BTCL.", false]];
const OWNERSHIP = [
  ["Updated Certificate of Registry.", true],
  ["Continuous Synopsis Record.", false],
  ["Bill of Sale/Transfer Agreement.", true],
  ["Newspaper Advertisement Regarding Ownership Change", false],
  ["Safety Equipment Certificate (SEC), Safety Radio Certificate (SRC) and Safety Construction Certificate (SCC).", false],
  ["New Customer's Company Documents (MOA, AOA, Trade Licence, Income Tax Certificate/Attestation, TIN and BIN)", false],
  ["Updated and Signed Inmarsat SARF", true],
  ["Updated Undertaking Cum Guarantee (Tk. 300 Non-Judicial Stamp)", true],
  ["BTCL MMSI Outstanding Dues Clearance Certificate", true]
];
const NAMECHANGE = [
  ["Approval Letter for Vessel Name Change", true],
  ["Updated Certificate of Registry with New Vessel Name", true],
  ["Newspaper Advertisement Regarding Vessel Name Change", false],
  ["Previous MMSI Allocation Letter", false],
  ["BTCL MMSI Outstanding Dues Clearance Certificate", true]
];
const OTHERINFO = [["Updated and Signed Inmarsat SARF", true], ["BTCL MMSI Outstanding Dues Clearance Certificate", true]];
const IMN = [["Properly Completed and Signed Inmarsat SARF", true], ["BTCL MMSI Outstanding Dues Clearance Certificate", true]];
const DOCS = { intl: INTL, local1: LOCAL, local2: LOCAL, mmsideact: DEACT, termdeact: DEACT, ownership: OWNERSHIP, namechange: NAMECHANGE, otherinfo: OTHERINFO, imn: IMN };

Object.assign(DEFAULT_DOCS, { intl: INTL, local1: LOCAL, local2: LOCAL, mmsideact: DEACT, termdeact: DEACT, ownership: OWNERSHIP, namechange: NAMECHANGE, otherinfo: OTHERINFO, imn: IMN, other: OTHER });
