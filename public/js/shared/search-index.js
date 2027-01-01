// Static search index for the public portal (used by the header search overlay and /search.html)
export const SEARCH_INDEX = [
  { t: "MMSI International service", p: "/services.html", k: "international deep sea mmsi apply fee 5000 30000 100000 vat documents" },
  { t: "Local Communication-1 (MMSI)", p: "/services.html", k: "local-1 coastal domestic apply fee 4000 20000 documents" },
  { t: "Local Communication-2 (MMSI)", p: "/services.html", k: "local-2 domestic apply fee 2000 5000" },
  { t: "Services & Fees tariff table", p: "/services.html", k: "tariff price fee vat security deposit mmsiaf" },
  { t: "Fee Calculator", p: "/fee-calculator.html", k: "calculate total demand note vat deposit terminals" },
  { t: "Vessel Ownership Change", p: "/other-services.html", k: "ownership transfer vas apply" },
  { t: "Vessel Name Change", p: "/other-services.html", k: "rename vessel vas apply" },
  { t: "Additional IMN Allotment", p: "/other-services.html", k: "inmarsat number additional imn vas" },
  { t: "Other Relevant Information Change", p: "/other-services.html", k: "update information change vas" },
  { t: "MMSI Deactivation (Termination)", p: "/deactivation.html", k: "deactivation termination cancel mmsi" },
  { t: "Terminal / IMN Deactivation", p: "/deactivation.html", k: "terminal deactivation termination imn" },
  { t: "Track Application", p: "/track.html", k: "status progress track reference APP" },
  { t: "Forms and Documents", p: "/forms.html", k: "download appendix undertaking application form pdf" },
  { t: "About MMSI", p: "/about.html", k: "what is mmsi solas itur m585 accounting authority" },
  { t: "Uses of MMSI", p: "/about.html#uses", k: "ais gmdss identification safety" },
  { t: "FAQ", p: "/faq.html", k: "questions answers who can apply how many vessels time fee" },
  { t: "Contact BTCL MMSI Service", p: "/contact.html", k: "phone email whatsapp address eskaton" },
  { t: "Privacy Policy", p: "/privacy.html", k: "data personal information firebase" },
  { t: "Terms of Use", p: "/terms.html", k: "rules terms account fees" },
  { t: "Refund & Cancellation Policy", p: "/refund.html", k: "refund security deposit cancel" },
  { t: "Accessibility Statement", p: "/accessibility.html", k: "keyboard screen reader access" },
  { t: "Service Charter / processing time", p: "/service-charter.html", k: "sla processing time days step responsibilities" },
  { t: "Register your organization", p: "/register-organization.html", k: "company registration new organization account" },
  { t: "Apply for a service", p: "/services.html", k: "new application apply now" }
];

export function searchSite(q) {
  const w = String(q || "").trim().toLowerCase();
  if (!w) return [];
  const words = w.split(/\s+/);
  return SEARCH_INDEX.filter(function (item) {
    const hay = (item.t + " " + (item.k || "") + " " + item.p).toLowerCase();
    return words.every(function (x) { return hay.includes(x); });
  }).slice(0, 12);
}
