# MMSI Service Portal — Workflow & Data Model

## Roles
| Role | Where set | What they can do |
|---|---|---|
| applicant | `users.role` (self-registration) | own applications, vessels, documents, demand notes, payments, complaints, notifications |
| officer | `users.role` (set by superadmin) | Officer Dashboard, Review Applications (status moves), assignment, internal remarks; read MIS/search |
| admin | `users.role` (set by superadmin) | everything officer can + allocate MMSI, issue demand notes, MIS reports, Service Management, settings |
| revenue | `users.role` (set by superadmin) | Billing & Invoicing module, payment records, MIS reports, refund/adjustment records |
| superadmin | Auth custom claim `role=superadmin` | all of the above + user management + audit logs |

## Application statuses (stored on `applications.status`)
`Draft` → `Submitted` → `Under Review` → (`Information Required` → `Resubmitted`) → `Approved` → `Completed` (+ `mmsiNumber`), or `Rejected`, or `Cancelled` (by applicant while Draft).
- `Information Required` is shown to the applicant as **Returned for Correction** (UI label only; stored value unchanged for compatibility).
- Demand note is stored in `demandNotes/{applicationId}` with `status` `Awaiting Payment` → `Paid`.
- Scope objects: `documents/{id}` (base64 ≤ 300 KB), `payments/{id}`, `mmsiAllocations/{mmsiNumber}`, `internalRemarks/{id}`, `auditLogs/{id}`, `notifications/{id}`, `adjustments/{id}`, `services/{key}`, `settings/mis`, quota counters `applicationCounts/{uid}`, `documentCounts/{uid}`, plus the billing collections (`invoices`, `billingRates`, `billingCharges`, `exchangeRates`, `billingFiles`, `counters/invoice`).

## Progress timeline (derived, no extra fields)
`js/shared/timeline.js` builds the visual timeline from real records:
- `applications/{id}.status`, `submittedAt`, `updatedAt`, `mmsiNumber`
- `applications/{id}/history` entries (`status`, `actorUid`, `actorName`, `at`) — written on every status change
- `demandNotes/{appId}` (issuedAt, paidAt, status)
- `mmsiAllocations/{mmsiNumber}` (allocatedAt)

Step sets by category:
- MMSI services (intl, local1, local2): 10 steps — Submitted, Document Verification, Technical Review, Administrative Approval, Demand Note Issued, Payment Completed, Payment Verification, MMSI Allocation, Certificate / Final Delivery, Completed.
- Other vessel services: 9 steps (… Payment Verification, Processing, Completed).
- Deactivation: 8 steps (… Payment Verification, Deactivation Completed).
Shown on the application page and on Track Application (login required, own applications only).

## Service catalogue (single source of fees)
`services/{key}` documents (public read, admin/superadmin write):
`{ key, name, category, description, fees:{application, allocation, deposit, handling}, vatPercent, total, enabled }`.
- Rules `fee(key)` returns `services/{key}.total` (fallback map only when the collection is empty).
- Client registry `js/shared/services.js` (`loadRegistry(db)`) merges the catalogue into `SERVICES`/`FEES` before pages render.
- Seed with **Admin → Service Management → Load default services**.

## Security rules overview
- Default deny (`match /{document=**}`); every collection has explicit field/size checks.
- Staff checks read `users/{uid}` (`status=active` + role) or the `superadmin` claim.
- dvanced protections: per-user document/application quotas, 300 KB document cap, 8‑char min password (Firebase), email verification required to submit, App Check (reCAPTCHA v3) wired, CSP + security headers, audit logs for sensitive actions.


## Organization / Vessel registration (Phases A–E)

### Statuses
- Organization (`organizations/{ORG-id}.status`): `Pending Admin Approval` → `Approved - Email Verification Pending` → `Verified - Account Active` (or `Additional Information Required`, `Rejected`).
- Vessel (`vessels/{id}.status`): `Pending Verification`, `Under Review`, `Verified`, `Information Required`, `Rejected`.
- Three separate approvals: organization ≠ vessel ≠ service application.

### Collections added
- `organizations/{ORG-id}` (+ `history/{entryId}`), `organizationDocuments/{id}` (base64 docs, ≤300 KB, kinds: incorporation, trade, tin, bin, moa, aoa, other), `orgUpdateRequests/{id}` (profile changes awaiting admin re-verification).
- `vessels/{id}` now has `orgId`, `orgName`, `imo`, `callSign`, `mesIds[]`, `remarks`, `internalRemarks`, plus `history/{entryId}` subcollection.
- `applications/{id}` now also stores `orgId` and `auto` (snapshot of the org + vessel profile used when applying).

### Flow
1. Registration (`/register-organization`) → Auth account + `users` doc role applicant, `status: pending`, `orgId`; org doc `Pending Admin Approval`; documents; history; notification. Account is blocked (dashboard redirects to `/pending`).
2. Admin `/admin/organizations` → View → Approve / Request additional information / Reject (remarks + internal remarks) → history + audit `ORGANIZATION_*` + notification. Approve also flips `users.status` to `active`; the organization stays gated until the email is verified.
3. Customer logs in → redirected to `/pending`: Firebase verification email is sent automatically; "I have verified" refreshes the token and (with `email_verified == true`, enforced in rules) sets `Verified - Account Active` → dashboard opens.
4. Profile changes: `/applicant/organization` → change request (`orgUpdateRequests`, Pending) → current verified values stay in use → admin Approves (fields applied to `organizations`, history, audit, notification) or Rejects with a remark. Documents can be previewed/downloaded/replaced/removed here.
5. Vessels: `/applicant/vessels` (org name prefilled from the profile, IMO, call sign, multiple Inmarsat-C serials with + Add Another / Remove) → admin `/admin/vessels` (Start review / Verify / Request information / Reject + remarks + history). Owner can edit again only in Pending/Information Required/Rejected and resubmitting sets Pending Verification; Verified vessels are locked.
6. Applications: vessel dropdown lists only `Verified` vessels for organization users (rules `vesselOk()` enforce it too); selecting a vessel shows the auto-filled org + vessel panel, prefills `terminalInfo` with the MES IDs and stores the snapshot in `auto`. Previously uploaded documents are offered as "Reuse: <file>" when a row is empty.
7. Email: no Cloud Functions (Spark) — the Firebase verification mail is sent from the /pending page / next login after admin approval. No passwords are ever emailed.


## Online Application Form (Appendix-1 fields integrated into /application.html)
- Apply Now opens /application.html?service=<key>; the form now carries the Appendix-1 parts: A) organization (name, type, address, contact person, designation, phone, mobile, e-mail), B) vessel/station (station type, sub-class, call sign, IMO, GRT, PSA activation, IMN count, purpose of use multi-select, MES serial numbers), E) declaration checkbox + applicant name/designation/date.
- Auto-fill: Part A from organizations/{orgId} (or legacy applicants profile), vessel fields + MES serials from vessels/{id}; all editable per application without changing the verified profile (the `auto` snapshot is still stored on the application).
- Per-service requirements: service kind "mmsi" (intl, local1, local2, inmarsat) requires station type, PSA, IMN count, purpose (>=1); "vas" (ownership, namechange, otherinfo, imn) hides those and requires change details in Remarks; "deact" hides them and requires Reason for deactivation + terminal number. Contact type is derived from the service (International / Domestic-1 / Domestic-2).
- Saved fields (rules extended on create + applicant update): addr, contactName, designation, phone, mobile, email, stationType, subclass, callSign, imo, grt, psa, imnCount, purpose[], decl, declName, declDesig, declDate.
- Application submission still goes to the same `applications` collection (admin Review Applications unchanged; review screen now lists contact person, station type, call sign/IMO and purpose).
