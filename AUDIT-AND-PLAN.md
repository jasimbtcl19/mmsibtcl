# BTCL MMSI Portal — Audit Report & Implementation Plan (2026-12-30)

## 1. Audit of the existing project

### 1.1 Platform
- Static HTML + CSS + vanilla JS (ES modules), hosted on Firebase Hosting (`mmsibtcl.web.app`), project `mmsibtcl`.
- Firebase Auth: email/password + Google. App Check (reCAPTCHA v3) active.
- Firestore (lite SDK, vendored locally in `js/vendor/firebase.js`), rules in `firestore.rules`.
- Firebase Storage is NOT enabled (Spark plan → Storage needs Blaze). Documents are base64 inside Firestore, max 300 KB per file.
- Deploy: `firebase deploy --only hosting,firestore:rules` from the project folder. GitHub: `jasimbtcl19/mmsibtcl` (push enabled, preview-only workflow).
- CSP + security headers + cache rules in `firebase.json`. Local git history with rollback. Backup: `D:\ITS\Projects\Firebase\backups\`.

### 1.2 Files
- 26 HTML pages: public root (index, about, services, other-services, deactivation, faq, forms, contact, login, dashboard, application, demand-note, payment), `applicant/` (profile, vessels, applications, demand-notes, complaints, settings), `admin/` (applications, complaints, reports, billing, invoicing), `superadmin/` (users, audit-logs).
- JS: `js/firebase/app.js`, `js/vendor/firebase.js`, `js/shared/layout.js` (header/menu/footer), `js/applicant/*` (7), `js/admin/*` (6: applications, billing, complaints, invoicing, reports, calc), `js/pages/*` (legacy demo: apply/dashboard/demand-note/payment/login/account/users/store), `js/superadmin/audit-logs.js`.
- CSS: one file `css/base.css` (premium government theme at the end of the file overrides earlier rules).
- Rules: `firestore.rules` (default deny, per-collection field whitelists, quotas, audit logs).

### 1.3 Firestore collections (fields as used today)
| Collection | Key fields |
|---|---|
| users/{uid} | email, name, photoURL, organisationName, role (applicant/officer/admin/revenue), status (active/inactive), createdAt, lastLoginAt, createdBy. superadmin = custom claim `role` |
| applicants/{uid} | applicantType, organisationName, contactName, phone, address, tradeLicenceNo, updatedAt |
| vessels/{id} | ownerUid, vesselName, vesselType, callSign, registrationNo, lengthM, widthM, flag, status |
| applications/{id} | ownerUid, referenceNo, serviceType, vesselId, vesselName, orgName, orgType, notes, terminalInfo, status, createdAt, updatedAt, submittedAt, docRemarks, reviewNote, mmsiNumber; subcollection `history/{id}` {status, actorUid, at} |
| internalRemarks/{id} | applicationId, authorUid, authorEmail, text, createdAt |
| demandNotes/{appId} | ownerUid, applicationId, dnNo, serviceType, orgName, vesselName, amount, status (Awaiting Payment / Paid), issuedAt, dueAt, paidAt |
| payments/{id} | ownerUid, demandNoteId, method, transactionRef, amount, result (Success/Failed), simulated, createdAt |
| mmsiAllocations/{mmsiNumber} | ownerUid, applicationId, vesselId, vesselName, allocatedBy, allocatedAt |
| complaints/{id} | ownerUid, email, subject, description, status, response, createdAt, updatedAt |
| documents/{id} | ownerUid, refId, slot, name, contentType, size, data (base64), createdAt |
| billingRates, billingCharges, exchangeRates, billingFiles, invoices, counters/invoice | billing/invoicing module (international invoice calculator, OCR of foreign invoice) |
| auditLogs/{id} | actorUid, action, targetId, at |
| applicationCounts/{uid}, documentCounts/{uid} | quota counters |

### 1.4 Services and fees (hardcoded in 4 places today)
- `js/applicant/common.js` → SERVICES + FEES (application, allocation, deposit, 15% VAT on app+allocation only)
- `firestore.rules` → `fee()` totals (intl 140,250; local1 27,600; local2 8,050; inmarsat 100,000)
- `public/services.html` table; `js/applicant/application.js` → document lists (INTL/LOCAL/DEACT/OTHER)
- Services without a fee defined today: ownership, namechange, imn, otherinfo, mmsideact, termdeact → Demand Note cannot be issued ("No fee is defined").

### 1.5 Workflow today
Draft → Submitted → Under Review → (Information Required → Resubmitted) → Approved → Demand Note (Awaiting Payment) → Paid → Completed (with MMSI allocation). Also Rejected, Cancelled.

### 1.6 Roles today
superadmin (claim), admin, officer (staff, can review), revenue (billing/invoicing), applicant. Enforced in rules (admin/officer/revenue checks via users doc + claim).

### 1.7 Existing pages/features
- Applicant: profile + docs, vessels + docs, applications list/form (doc upload with per-row upload/remarks), demand notes + simulated payment, complaints, settings (name/photo/email/password).
- Admin: review applications (approve/reject/return/allocate MMSI, internal remarks, doc view, demand note issue), complaints, simple reports + CSV, billing list, invoicing (rates, charges, FX, invoice calc, OCR read of foreign invoice).
- Superadmin: user management (create users, roles, activate/deactivate, password reset), audit logs.
- Nav: Home, About, Services and Fees (dropdown: Tariff, VAS), Dashboard, Billing & Payment (dropdown), Deactivation (dropdown), Forms & Documents, Contact; login link → profile avatar when signed in.

### 1.8 Colour audit (existing, to preserve)
| Token | HEX | Usage |
|---|---|---|
| --teal / --orange | #0e7480 | primary buttons, links, accents, brand |
| --deep | #0a4650 | headings, dark teal text |
| --mint / --tint | #eaf5f7 | card/table header tint, page background |
| --ink / --text | #173a40 | body text |
| --muted | #526a70 | secondary text |
| --line | #d5e6e9 | borders |
| body background | #eaf5f7 | page background |
| hero | .hero { background: var(--mint) } | homepage hero band |

### 1.9 Gaps against the new requirements
1. Navigation structure is different (no Services dropdown with MMSI / Other Vessel / Deactivation; no Track Application link; login label not "Login / My Dashboard").
2. No visual application timeline (history subcollection exists → can build).
3. Statuses differ (no Demand Note Issued, Payment Pending, Payment Verification, Processing, Allocated, Returned for Correction, Completed statuses; no per-service step config).
4. Service/fee config is hardcoded in 4 places; no Admin service management.
5. Non-MMSI services have no fees defined.
6. No notifications, no global search, no pagination (full getDocs everywhere).
7. MIS reports are minimal (counts + CSV only; no date/category/company/MMSI/DN/payment/security-deposit/deactivation reports, no Excel/PDF/print).
8. No officer dashboard / assignment / workload.
9. No "My MMSI numbers", no certificates.
10. Roles: no separate Application Reviewer / Accounts Officer / Technical Officer / Viewer (today: officer, revenue, admin).
11. Storage not available on Spark (documents stay base64 ≤300 KB unless upgraded to Blaze).

### 1.10 What must not change
Auth users, existing collections/fields, security rules protections, App Check, CSP, colour identity (#0e7480 / #0a4650 / #eaf5f7), existing working features (application form + docs, review flow, demand note, simulated payment, invoicing), deploy process.

## 2. Proposed phases (nothing deployed without approval)

- **Phase 1 (done – this document):** audit + plan.
- **Phase 2 – Navigation & public site:** new menu (Home, About, Services ▾ [MMSI Services, Other Vessel Services, Deactivation Services], Billing & Payments, Track Application, Login/My Dashboard); three service pages with description, category, required docs, fees, Apply button; responsive.
- **Phase 3 – Customer dashboard + tracking:** dashboard tiles (applications, vessels, MMSI, demand notes, payments, documents, notifications, profile); application timeline (horizontal desktop / vertical mobile) from `applications/{id}/history` + step config per service; status set extended (Returned for Correction, Demand Note Issued, Payment Pending, Payment Verification, Processing, Allocated) — rules updated with migration plan; resubmit flow.
- **Phase 4 – Officer dashboard:** queues (awaiting verification, technical review, doc verification, returned, DN processing, payment verification, allocation, completed), officer assignment on applications, workload view, internal remarks, audit log. New role names mapped: reviewer/accounts/technical/viewer → extend role list in rules.
- **Phase 5 – Admin MIS dashboard:** overview KPIs; reports: category-wise, company-wise (searchable), MMSI allocation, demand note, payment & revenue (configurable rules: collected, security deposit, VAT, deductions %, net BTCL revenue), security deposit, deactivation; filters (date range, FY, category, company, vessel, status, payment, allocation); CSV / Excel / PDF / print; pagination + composite indexes.
- **Phase 6 – Billing & configuration:** service config in Firestore (`services/{key}` with fees, VAT, docs, workflow steps, categories, DN components) → single source; rules `fee()` reads config (or server-side totals stored); Admin service management page (add/edit/enable/disable); demand note PDF/receipt; security deposit ledger; refund/adjustment record.
- **Phase 7 – Notifications, search, exports, audit:** notifications collection + in-portal centre (+ optional email via extension only if configured); global search (application, company, vessel, IMO, MMSI, DN, payment ref, terminal/IMN); export everywhere; audit log coverage.
- **Phase 8 – Security & performance:** role model update + rules tests (dry-run / emulator unavailable → dry-run + manual tests), rules review, pagination everywhere, indexes, image optimisation, Firestore read reduction.
- **Phase 9 – Deploy + docs:** testing report, workflow doc, officer/admin guide, calculation doc, deploy + rollback instructions.

## 3. Constraints
- Storage unavailable on Spark → keep documents in Firestore (300 KB limit) unless the project upgrades to Blaze (decision needed if larger files are required).
- Rules changes must be deployed together with UI code (approval each time).
- New composite indexes → `firestore.indexes.json` (deploy with approval).
- No frameworks; keep single CSS file; keep existing colours.
