// Runs in CI after `npx cap add android`. Small, defensive edits to the generated project:
//  - app colours (status bar matches the app header)
//  - solid-colour launch screen instead of the big default logo, so it opens instantly
//  - portrait only
// Each edit logs whether it matched. A missing file is an error; a missing pattern is only a warning.
const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '..', 'android', 'app', 'src', 'main');

function edit(rel, fn) {
  const f = path.join(root, rel);
  if (!fs.existsSync(f)) throw new Error('Missing ' + rel + ' (did `npx cap add android` run?)');
  const before = fs.readFileSync(f, 'utf8');
  const after = fn(before);
  console.log((after !== before ? 'patched  ' : 'WARNING: no change in ') + rel);
  fs.writeFileSync(f, after);
}

edit('res/values/colors.xml', s => {
  s = s.replace(/(<color name="colorPrimary">)[^<]*(<\/color>)/, '$1#0F5C4D$2');
  s = s.replace(/(<color name="colorPrimaryDark">)[^<]*(<\/color>)/, '$1#0F5C4D$2');
  s = s.replace(/(<color name="colorAccent">)[^<]*(<\/color>)/, '$1#0F5C4D$2');
  return s;
});

edit('res/values/styles.xml', s => s.replace(/@drawable\/splash/g, '@color/colorPrimaryDark'));

edit('AndroidManifest.xml', s =>
  /screenOrientation/.test(s) ? s : s.replace('<activity', '<activity\n            android:screenOrientation="portrait"'));
