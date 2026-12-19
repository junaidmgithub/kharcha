// Runs in CI after `npx cap add android`. Small, defensive edits to the generated project:
//  - status bar + launch screen use the app's teal (no big default logo, so it opens instantly)
//  - portrait only
// The template layout differs between Capacitor versions, so nothing here assumes a file exists
// except the manifest. Everything else is best effort and logs what it did.
const fs = require('fs');
const path = require('path');
const main = path.join(__dirname, '..', 'android', 'app', 'src', 'main');
const values = path.join(main, 'res', 'values');
const TEAL = '#0F5C4D';

fs.mkdirSync(values, { recursive: true });
console.log('res/values contains:', fs.readdirSync(values).join(', ') || '(empty)');

// 1) our own colour in our own file: cannot clash with anything in the template
fs.writeFileSync(path.join(values, 'kharcha_colors.xml'),
  `<?xml version="1.0" encoding="utf-8"?>\n<resources>\n    <color name="kharcha_teal">${TEAL}</color>\n</resources>\n`);
console.log('created  res/values/kharcha_colors.xml');

// 2) styles: solid launch background, teal status bar on every AppTheme style
const stylesFile = path.join(values, 'styles.xml');
if (fs.existsSync(stylesFile)) {
  const before = fs.readFileSync(stylesFile, 'utf8');
  let after = before.replace(/@drawable\/splash/g, '@color/kharcha_teal');
  after = after.replace(/(<style\s+name="AppTheme[^"]*"[^>]*>)/g, (m) => m + '\n        <item name="android:statusBarColor">@color/kharcha_teal</item>');
  console.log(after !== before ? 'patched  res/values/styles.xml' : 'WARNING: no change in res/values/styles.xml');
  fs.writeFileSync(stylesFile, after);
} else {
  console.log('WARNING: res/values/styles.xml not found, skipping theme patch');
}

// 3) portrait only
const manifest = path.join(main, 'AndroidManifest.xml');
if (!fs.existsSync(manifest)) throw new Error('AndroidManifest.xml missing (did `npx cap add android` run?)');
const m = fs.readFileSync(manifest, 'utf8');
if (/screenOrientation/.test(m)) console.log('manifest already portrait');
else {
  fs.writeFileSync(manifest, m.replace('<activity', '<activity\n            android:screenOrientation="portrait"'));
  console.log('patched  AndroidManifest.xml');
}
