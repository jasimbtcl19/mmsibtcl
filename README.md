# BTCL MMSI Service Portal

Demonstration website (not an official BTCL service until approved by BTCL).
Live: https://mmsibtcl.web.app — Firebase project `mmsibtcl`.

- `main` — published website · `dev` — daily work
- Stack: static HTML + CSS + vanilla JS (ES modules), Firebase Auth, Firestore, Firebase Hosting
- No frameworks, no build step; the Firebase SDK is bundled once into `public/js/vendor/firebase.js`

## Documentation (docs/)
| File | Content |
|---|---|
| `AUDIT-AND-PLAN.md` (root) | audit of the original project + phased plan |
| `docs/WORKFLOW.md` | roles, statuses, timeline steps, collections, service catalogue, rules overview |
| `docs/USER-GUIDE.md` | customer, officer, admin guide (dashboards, MIS, service management, search) |
| `docs/CALCULATIONS.md` | fee/VAT/demand-note/revenue formulas, deposit refunds |
| `docs/TESTING.md` | automated checks + manual test checklist + known limitations |
| `docs/DEPLOY-ROLLBACK.md` | deploy commands, GitHub push, rollback steps, console tasks |
| `SECURITY-FIXES.md` | security hardening summary (headers, rules, quotas, App Check) |

## Quick start
```bash
firebase deploy --only "hosting,firestore:rules" --project mmsibtcl
```
Admin one-time steps: Service Management → **Load default services**; App Check → Enforce; API key restriction (see docs/DEPLOY-ROLLBACK.md).
