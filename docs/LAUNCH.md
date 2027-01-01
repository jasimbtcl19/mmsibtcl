# Go-live checklist (BTCL MMSI Service portal)

## 1. Content and branding (BTCL approval)
- [ ] Replace demonstration wording: privacy, terms, refund, accessibility, service charter, FAQ (English + Bangla) with BTCL-approved text.
- [ ] Confirm the fee table, VAT (15% on application processing + MMSIAF only), security deposit amounts and processing times in `services/{key}` (Admin → Service Management) or `js/shared/services.js` defaults.
- [ ] Replace the top demo banner: `public/js/firebase/firebase-config.js` → `demoNotice: ""`.
- [ ] Confirm header logos (`public/assets/gov.png`, `public/assets/btcl.png`) and footer contact details (phone, e-mail, address, office hours).

## 2. Accounts and access
- [ ] `jasimbtcl19@gmail.com` = super admin. Create officer/staff accounts (Admin → Users) and set roles.
- [ ] Delete test organizations, vessels, applications, demand notes and payments: `node scripts/cleanup-demo-data.mjs` (dry run), then add `--yes`. Keeps services, settings and users. Audit log: add `--with-audit`.
- [ ] Firebase Console → Authentication → Settings: enable the providers you use; keep "Stay signed in" default.
- [ ] Firebase Console → Firestore → Rules: deployed from `firestore.rules` (deny-by-default).
- [ ] Google Cloud Console → APIs & Services → Credentials: restrict the browser API key to the `mmsibtcl.web.app` domain + allowed APIs.
- [ ] App Check: register the web app, put `appCheckSiteKey` in `firebase-config.js`, then enforce Firestore (requires Fraud Defense — billing may apply).

## 3. Optional free extras
- [ ] E-mail notifications: deploy `docs/apps-script-notify-email.gs` as a web app and paste the `/exec` URL into `notifyWebhookUrl` (see `docs/BACKUP.md`).
- [ ] Analytics: create a GA4 property and paste `G-XXXXXXX` into `gaMeasurementId` (CSP already allows GA).
- [ ] Backups: schedule `node scripts/backup-firestore.mjs` weekly (Task Scheduler); test a restore by reading the JSON files.

## 4. Final end-to-end test (live site)
- [ ] Register an organization → admin approves → verify e-mail → status "Verified - Account Active".
- [ ] Register a vessel → admin verifies → appears in the application dropdown.
- [ ] Apply for MMSI service → auto-filled fields correct → submit → download PDF / print with signature.
- [ ] Admin: Review Applications → Open in new tab → Approve → Issue Demand Note → applicant sees it in My Bills & Payment → Pay (simulated) → admin verifies payment → allocate MMSI → QR on receipt/demand note scans correctly.
- [ ] Check Bangla mode on every page, mobile layout, print of demand note, receipt and invoice (sheet only), `/dashboard`, `/admin/mis`, `/admin/billing`, `/admin/reports`.
- [ ] Verify new-tab detail links keep the session signed in (login persistence = local).

## 5. Known limits on the free Spark plan
- No Cloud Functions → no server-side e-mail/SMS (Apps Script webhook is the free workaround), no real payment gateway, no Storage (documents are base64 in Firestore, 300 KB cap).
- TOTP MFA requires Identity Platform with billing enabled (`scripts/mfa-config.mjs --enable` once upgraded; frontend TOTP screens are not built yet).
- Firestore free quota: 50k reads / 20k writes per day, 1 GB storage — base64 documents consume storage quickly.

## 6. Rollback
- Hosting: Firebase Console → Hosting → Release history → Rollback, or `git revert` + `firebase deploy --only hosting`.
- Rules: previous version is in Firebase Console → Firestore → Rules → version history.
- Data: restore from the latest JSON backup in `D:/ITS/Projects/Firebase/backups/` (write a small importer with the same REST token approach if needed).
