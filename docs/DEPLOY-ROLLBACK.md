# Deploy & Rollback Instructions

## Project facts
- Firebase project: `mmsibtcl` (site: https://mmsibtcl.web.app)
- Local folder: `D:\ITS\Projects\Firebase\mmsibtcl-main\mmsibtcl-main`
- GitHub: https://github.com/jasimbtcl19/mmsibtcl (branch `main`)
- Deploy: Firebase CLI logged in as `jasimbtcl19@gmail.com` on this PC (no password needed)

## Deploy (normal)
```bash
cd "D:/ITS/Projects/Firebase/mmsibtcl-main/mmsibtcl-main"
firebase deploy --only "hosting,firestore:rules" --project mmsibtcl
```
Then hard refresh the site (`Ctrl+Shift+R`).

Check the rules first (safe, no change):
```bash
firebase deploy --only firestore:rules --project mmsibtcl --dry-run
```

## GitHub backup
```bash
git add -A
git commit -m "your message"
git push origin main
```

## Rollback
### 1. Website only (instant, no code changes)
Firebase Console → Hosting → **Release history** → pick the previous release → **Rollback**.
Or: check out the last good commit and redeploy hosting:
```bash
git log --oneline            # find the good commit
git revert <bad-commit>      # or: git checkout <good-commit> -- public firebase.json
firebase deploy --only hosting --project mmsibtcl
```

### 2. Rules
`git checkout <good-commit> -- firestore.rules` then
`firebase deploy --only firestore:rules --project mmsibtcl`.
(Every rules change in this project was deployed only after a dry-run compile.)

### 3. Whole project folder
A full copy from before the security work is at
`D:\ITS\Projects\Firebase\backups\mmsibtcl-main_2026-12-30_1120`.
Earlier ZIPs also exist under `D:\ITS\Projects\Firebase\*.zip`.

### 4. Data
Firestore rules are additive — no existing collection or field was renamed or deleted by any phase.
Documents uploaded before the 300 KB change still open (stored base64 `data` field unchanged).
Demand notes issued before the VAT fix keep their stored amount (breakdown hidden for those).

## Console one-time tasks (if not done)
1. **App Check** → Firestore → Enforce (after verifying metrics show Verified). Civic: site key is in `public/js/firebase/firebase-config.js` (`appCheckSiteKey`).
2. **API key restriction**: Google Cloud Console → Credentials → browser key → Websites: `https://mmsibtcl.web.app/*`, `https://mmsibtcl.firebaseapp.com/*`; API restrictions: Identity Toolkit, Token Service, Cloud Firestore, Firebase Storage, App Check, Installations.
3. **Service Management → Load default services** (admin page) to seed `services` collection.

## After deploying new phases
- After JS changes that touch the vendor bundle: bump the `?v=3` query in import paths and `modulepreload` links (cache-buster).
- `firebase.json` headers: HTML/JS/CSS no-cache; `assets/**` 7 days; `js/vendor/**` 1 day.
- The GitHub Actions workflow only deploys a preview channel on pull requests — nothing goes live automatically.
