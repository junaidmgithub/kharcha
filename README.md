# ServiceBook

Offline-first maintenance and service log for vehicles and home appliances.
Timeline, documents (photos / PDFs of RC, insurance, PUC, loan papers), and date- or km-based reminders.
No account, no ads, no network. Plain JavaScript + Capacitor.

- `www/logic.js`  dates, reminder status, notification plan (pure, tested: `npm test`)
- `www/app.js`    UI, storage (localStorage for records, IndexedDB for document files), backup
- `.github/workflows/build.yml`  builds a signed APK on every push to `main`

Signing key lives in GitHub Secrets (`KEYSTORE_BASE64`, `KEYSTORE_PASSWORD`), never in the repo.
Keep a copy of both: without them, a new APK cannot update the installed app.
