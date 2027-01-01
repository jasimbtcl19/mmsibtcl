# Testing Report (automated + manual checklist)

## Automated checks run before each deploy (no Java → emulator unavailable)
- `node --check` on every changed JS module (ESM syntax).
- `firebase deploy --only firestore:rules --dry-run` → rules compile (RPC validation, no deployment).
- `node -e JSON.parse(firebase.json)` → hosting config valid.
- Live smoke tests with a headless browser:
  - `/login` loads, reCAPTCHA loads, fake login returns "Wrong email or password." (auth + Firestore + App Check bundle OK)
  - `/services` renders 3 service cards + 7 tariff rows from the registry
  - `/track` (logged out) → shows "Please log in first to track your application."
  - `/dashboard`, `/applicant/applications`, `/admin/officer.html`, `/admin/mis.html`, `/admin/search.html` redirect when logged out (modules resolve, auth guard works)
  - headless checks of headers: CSP, X-Frame-Options, X-Content-Type-Options, Referrer-Policy, Permissions-Policy, HSTS, no-cache.
- Timeline logic unit-tested with node (Under Review → 2 done + current; Completed → all 10 done).
- `curl` checks after deploys: services page VAT rows, /application table markup, cache headers.

## Manual checklist (please run after login)
### Customer
- [ ] Register → verify email → dashboard loads all sections
- [ ] Add vessel → upload document (≤300 KB) → "Attached done." and stays on the row
- [ ] Upload >300 KB → red inline message "File is too large (X KB). Maximum is 300 KB."
- [ ] Apply (intl) → fee table with VAT row → submit → timeline shows Submitted done, Verification current
- [ ] Dashboard notification "Application submitted" appears; Mark all as read works
- [ ] Track Application with the reference number → info + timeline
- [ ] When DN issued: demand note shows breakdown, total 140,250; Pay Now (simulated) → receipt; Print works
### Officer
- [ ] Officer Dashboard tiles count correctly; click tile filters
- [ ] Open application → Start review → Return for correction (message required) → applicant sees "Returned for Correction" + message
- [ ] Assign to another officer → workload count changes; audit log entry created
- [ ] Internal remark saved and listed
### Admin
- [ ] Review Applications: Approve → Issue Demand Note (total from catalogue) → after payment Allocate MMSI (405XXXXXX) → Completed, applicant gets notifications
- [ ] MIS & Reports: all 8 tabs render, filters narrow the counts, CSV/Excel/Print export
- [ ] Revenue tab: collected = paid DNs, deposit/VAT separated, deduction % saved and applied
- [ ] Security Deposit tab: Refund/adjustment recorded and listed; column updates
- [ ] Service Management: Load defaults → edit a fee → new demand note uses the new total (old notes keep old amount)
- [ ] Global Search finds application / DN / payment / MMSI / vessel
### Superadmin
- [ ] Users list, role change, activate/deactivate, password reset; Audit logs show actions

## Known limitations
- Firebase Storage requires the Blaze plan; documents are stored in Firestore as base64 (≤300 KB).
- Staff report pages load collections client-side (no server pagination) — fine for hundreds/thousands of records; revisit with Firestore `limit`/`startAfter` if the dataset grows.
- Real email/SMS notifications are not connected (in-portal only).
- App Check enforcement: add the reCAPTCHA site key is done; enforcement should be switched on in the console once verified healthy (see SECURITY-FIXES.md).
- No Firestore composite indexes are required by current queries.


## Manual checklist — organization → vessel → application (Phases A–E)
- [ ] `/register-organization`: all 9 fields validated, each document checks type (PDF/JPG/PNG) and 300 KB limit, Preview/Remove works, submit shows "Registration submitted"
- [ ] Logging in before approval → `/pending` (dashboard blocked); `/admin/organizations` shows the pending row
- [ ] Reject with remark → customer sees the remark and can "Update and resubmit"; Request additional information behaves the same
- [ ] Approve → customer login → verification email arrives → link → "I have verified" → status "Verified - Account Active" → dashboard opens
- [ ] `/applicant/organization`: change request appears under "Pending change request", old values still used; admin "Approve change" updates the profile; history + notification
- [ ] `/applicant/vessels`: add a vessel with 2 Inmarsat-C serials (+ Add Another), see status Pending Verification; edit allowed; admin `/admin/vessels` Verify → form locks
- [ ] `/application.html`: only Verified vessels listed for an organization account; auto-fill panel shows org + vessel; terminal prefilled with MES IDs; "Reuse" copies a previous upload
- [ ] Admin Review Applications: Approve → Issue Demand Note; applicant My Bills & Payment → Open → Pay Now; admin Allocate MMSI → Completed
- [ ] Global Search finds the organization, vessel and application

## Known limitations (Spark/free plan)
- No Firebase Storage (Blaze required) — organization/vessel documents are base64 in Firestore (300 KB each).
- No Cloud Functions — approval e-mails are sent by the Firebase client SDK on the /pending page or next login (Firebase Email Verification); never a password.
- App Check: the code is wired with the reCAPTCHA v3 site key but registration/enforcement in the console was skipped (reCAPTCHA Classic deprecation pushes Cloud Fraud Defense, which needs billing). Firestore rules, CSP/security headers and the API key restriction provide the protection.
- Legacy accounts (no organization record) keep working without the organization/vessel gates.
