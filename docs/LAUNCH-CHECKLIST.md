# Launch checklist (from the Spark demo to the official BTCL portal)

## Content (BTCL approval)
- [ ] Replace the demo text on the policy pages (Privacy, Terms, Refund, Accessibility), Service Charter, FAQ and Fee pages with BTCL-approved wording (English + Bangla).
- [ ] Confirm the fee table, 15% VAT line and security deposit amounts in `services/{key}` (admin Service Management) against the official tariff.
- [ ] Confirm the required-document lists per service (admin Service Management -> required documents).
- [ ] Remove the demo strip: `public/js/firebase/firebase-config.js` -> `demoNotice: ""`.
- [ ] If you need analytics: create a GA4 property and paste `G-XXXXXXX` into `gaMeasurementId`.
- [ ] Optional e-mail: deploy the Google Apps Script webhook (`docs/apps-script-notify-email.gs`) and paste its `/exec` URL into `notifyWebhookUrl`.

## Accounts and access
- [ ] Super admin `jasimbtcl19@gmail.com` verified; staff accounts created with the right role and organisation.
- [ ] Every demo applicant/organisation/vessel approved or removed.
- [ ] Firebase Authentication: Settings -> authorised domains (mmsibtcl.web.app + your custom domain).
- [ ] App Check for Firestore switched to "Enforce" (needs a billing account for Fraud Defense on this project).
- [ ] Google Cloud API key restricted to HTTP referrers (mmsibtcl.web.app/*, your domain/*) and the needed APIs only.
- [ ] Firestore rules re-checked and deployed together with the site (`firebase deploy --only hosting,firestore:rules`).

## Test data
- [ ] Dry run: `node scripts/cleanup-test-data.mjs`
- [ ] If the numbers look right: `node scripts/cleanup-test-data.mjs --yes`
      (deletes applications, demandNotes, payments, mmsiAllocations, complaints, notifications, auditLogs, orgUpdateRequests;
       keeps users, organizations, vessels, services, settings, signatures)
- [ ] Take a backup first: `node scripts/backup-firestore.mjs`
- [ ] After cleanup, delete the demo accounts you no longer need in Firebase Authentication.

## End-to-end check (one real pass)
- [ ] Register an organisation -> approve -> verify e-mail -> organisation page shows "Verified - Account Active".
- [ ] Register a vessel -> admin Verifies it -> vessel appears in the application dropdown.
- [ ] Apply (auto-fill from org + vessel) -> submit -> applicant downloads the PDF, signs it and prints it.
- [ ] Admin: Review -> Approve -> Issue demand note -> applicant pays -> Payment verified -> MMSI allocated -> Completed.
- [ ] Receipt QR opens the track page; demand note prints as a single sheet (print preview).

## Operations
- [ ] Enable a weekly Task Scheduler job for `scripts/backup-firestore.mjs` (see docs/BACKUP.md).
- [ ] Keep the service-account key outside the website folder (never commit it).
- [ ] Watch Firebase Console -> Usage (free Spark limits: 1 GB Firestore storage, 50k reads/day, 20k writes/day, 1 GiB hosting).
- [ ] Decide about paid features: Identity Platform (MFA), Cloud Functions (real e-mail/SMS), payment gateway.
