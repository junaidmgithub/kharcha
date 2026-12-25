// Runs in CI after `npx cap add android`. Small, defensive edits to the generated project:
//  - dark launch screen + status bar (no flash of white)
//  - portrait only
//  - permissions: notifications, boot (reminders survive restart), vibrate (haptics)
//  - TTS_SERVICE <queries> so the speech engine is visible on Android 11+
// Only the manifest is required to exist; every other step logs what it did.
const fs = require('fs');
const path = require('path');
const main = path.join(__dirname, '..', 'android', 'app', 'src', 'main');
const values = path.join(main, 'res', 'values');
const INK = '#0B1120';

fs.mkdirSync(values, { recursive: true });
console.log('res/values contains:', fs.readdirSync(values).join(', ') || '(empty)');
fs.writeFileSync(path.join(values, 'app_colors.xml'),
  `<?xml version="1.0" encoding="utf-8"?>\n<resources>\n    <color name="app_ink">${INK}</color>\n</resources>\n`);
console.log('created  res/values/app_colors.xml');

const stylesFile = path.join(values, 'styles.xml');
if (fs.existsSync(stylesFile)) {
  const before = fs.readFileSync(stylesFile, 'utf8');
  let after = before.replace(/@drawable\/splash/g, '@color/app_ink');
  after = after.replace(/(<style\s+name="AppTheme[^"]*"[^>]*>)/g, (m) => m + '\n        <item name="android:statusBarColor">@color/app_ink</item>');
  console.log(after !== before ? 'patched  res/values/styles.xml' : 'WARNING: no change in res/values/styles.xml');
  fs.writeFileSync(stylesFile, after);
} else {
  console.log('WARNING: res/values/styles.xml not found, skipping theme patch');
}

const manifest = path.join(main, 'AndroidManifest.xml');
if (!fs.existsSync(manifest)) throw new Error('AndroidManifest.xml missing (did `npx cap add android` run?)');
let m = fs.readFileSync(manifest, 'utf8');
if (!/screenOrientation/.test(m)) m = m.replace('<activity', '<activity\n            android:screenOrientation="portrait"');
['android.permission.POST_NOTIFICATIONS', 'android.permission.RECEIVE_BOOT_COMPLETED', 'android.permission.VIBRATE'].forEach((p) => {
  if (!m.includes(p)) m = m.replace('<application', `<uses-permission android:name="${p}" />\n    <application`);
});
if (!m.includes('TTS_SERVICE')) {
  m = m.replace('<application', '<queries>\n        <intent>\n            <action android:name="android.intent.action.TTS_SERVICE" />\n        </intent>\n    </queries>\n    <application');
}
fs.writeFileSync(manifest, m);
console.log('patched  AndroidManifest.xml (portrait, permissions, TTS queries)');
