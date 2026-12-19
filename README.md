# Kharcha

Offline spending tracker for salaried people in India. Plain JavaScript + Capacitor. No backend, no login; data stays on the phone.

- `www/logic.js`  all the maths and "smart" bits (pure, tested: `npm test`)
- `www/app.js`    UI and storage (localStorage)
- `www/style.css` look and feel
- `.github/workflows/build.yml` builds a signed APK on every push to `main`
- Signing key lives in GitHub Secrets (`KEYSTORE_BASE64`, `KEYSTORE_PASSWORD`), never in the repo. Keep a copy of both: losing them means future APKs cannot update the installed app.

Change the look: edit `www/style.css` on github.com, commit, wait for the build, install the new APK from Releases.
