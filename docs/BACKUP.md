# Backups and free-plan extras

## Firestore backup (free Spark plan)
`scripts/backup-firestore.mjs` exports every collection (plus one level of sub-collections) to JSON using the
Firebase service-account key — no Cloud Storage, no Blaze.

```bash
node scripts/backup-firestore.mjs
# optional: --key=<service-account.json>  --out=<folder>
```
Default key: `D:/ITS/Projects/superadmin to Admin key/mmsibtcl-firebase-adminsdk-fbsvc-16d001f74c.json`
Default output: `D:/ITS/Projects/Firebase/backups/mmsibtcl-<timestamp>/` (`_summary.json` has the doc counts).

Tested: 18 collections / 196 documents exported.

Weekly schedule on Windows (Task Scheduler → Create Task → Weekly):
Program: `node`  Arguments: `D:\ITS\Projects\Firebase\mmsibtcl-main\mmsibtcl-main\scripts\backup-firestore.mjs`
Start in: `D:\ITS\Projects\Firebase\mmsibtcl-main\mmsibtcl-main`

The service-account key gives full Firestore access — keep it out of the website folder and never commit it.

## Free e-mail notifications (Google Apps Script)
1. Open script.google.com → New project → paste `docs/apps-script-notify-email.gs`.
2. Run once to authorise your Gmail account.
3. Deploy → New deployment → **Web app** → Execute as **Me**, Who has access **Anyone**.
4. Paste the `/exec` URL into `public/js/firebase/firebase-config.js` → `notifyWebhookUrl: "…"`.
5. Deploy the site. From then on every in-portal notification (submitted, approved, demand note, payment, vessel,
   organization, profile change) also sends an e-mail through the Apps Script (best effort; failures never block the
   application action). CSP already allows `https://script.google.com`.

## What still needs a paid plan or an account
- Real payment gateway (bKash/Nagad/SSLCommerz/ekPay) and webhook verification → needs a merchant account + Cloud Functions (Blaze).
- Cloud Functions for guaranteed e-mail/SMS delivery and true multi-factor login (Identity Platform).
- App Check enforcement without Fraud Defense billing.

## Checked on the free Spark plan (results)
- **Firestore backup** — works (see above, 18 collections / 196 docs exported).
- **TOTP MFA** — NOT possible on Spark: the Admin API answers
  `400 BILLING_NOT_ENABLED : Identity Platform feature requires billing to be enabled.`
  `scripts/mfa-config.mjs` already has the TOTP provider configured; after a billing account is attached and the
  project upgraded to Identity Platform (Firebase console → Authentication → Upgrade), run
  `node scripts/mfa-config.mjs --enable` to switch `mfa.state` to ENABLED. The frontend enrolment/sign-in challenge
  is not built yet because it cannot be tested without the upgrade.
- **GA4** — free, but the property must be created in analytics.google.com with your Google account; then paste the
  `G-XXXXXXX` id into `public/js/firebase/firebase-config.js` → `gaMeasurementId`.
- **E-mail notifications** — free through the Apps Script webhook above (deploy with your Gmail).
