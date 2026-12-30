# Security fixes — what changed and what to do in the console

## Changed in the code

1. **GitHub Actions** (`.github/workflows/firebase-hosting.yml`): pull requests now get a
   temporary preview URL only. Nothing goes live automatically.
2. **Security headers** (`firebase.json`): CSP, X-Frame-Options, X-Content-Type-Options,
   Referrer-Policy, Permissions-Policy. HTML/CSS/JS are sent with `no-cache`.
3. **Documents** (`js/applicant/common.js`, `js/applicant/application.js`, `firestore.rules`):
   files stay in Firestore as base64 (Firebase Storage needs the Blaze plan since Sep 2024,
   so it was reverted). Size limit is now 300 KB per file, checked on the server as well.
4. **Invoice status transitions** (`firestore.rules`): only the allowed steps
   (Draft → Pending Review → Approved → Issued → Paid …) can happen, and `paidBdt` must
   match the new status.
5. **Billing collections** (`firestore.rules`): `billingRates`, `exchangeRates`,
   `billingCharges`, `billingFiles` now check their fields and sizes. Only the
   Active/Inactive switch can change after creation.
6. **Per-user limits** (`firestore.rules`, client code): max 30 applications and max 200
   document uploads per account, enforced with counters that can only go up by one.

## Console steps only you can do

### A. App Check (reCAPTCHA v3)
1. Open https://console.firebase.google.com/project/mmsibtcl/appcheck
2. **Apps** → your web app → **Register** → reCAPTCHA v3 → follow the link to create a
   site key (add `mmsibtcl.web.app` to the domains).
3. Copy the **site key** into `public/js/firebase/firebase-config.js` → `appCheckSiteKey: "..."`.
4. Deploy, test the site, then come back and set **Firestore → Enforce**.

### B. Restrict the browser API key
1. https://console.cloud.google.com/apis/credentials?project=mmsibtcl
2. Open the browser key → **Application restrictions** → Websites → add
   `https://mmsibtcl.web.app/*` and `https://mmsibtcl.firebaseapp.com/*`
   (add `http://localhost:*` while testing).
3. **API restrictions** → restrict to the APIs the site uses
   (Identity Toolkit, Token Service, Cloud Firestore, Firebase Storage, Firebase App Check,
   Firebase Installations).
4. Save. If the site stops logging in, remove one restriction and re-check.
