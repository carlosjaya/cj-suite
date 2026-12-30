'use strict';
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const webDir = path.join(root, 'assets', 'web');
const indexPath = path.join(webDir, 'index.html');

if (!fs.existsSync(indexPath)) {
  throw new Error('Missing assets/web/index.html');
}

const html = fs.readFileSync(indexPath, 'utf8');
const refs = [...html.matchAll(/(?:src|href)="([^"#?]+)(?:\?[^"]*)?"/g)]
  .map((m) => m[1])
  .filter((u) => !/^https?:\/\//i.test(u) && !u.startsWith('data:'));

const missing = [];
for (const rel of refs) {
  const full = path.join(webDir, rel);
  if (!fs.existsSync(full)) missing.push(rel);
}
if (missing.length) {
  throw new Error('Missing local web references in index.html: ' + missing.join(', '));
}

const iconPath = path.join(root, 'assets', 'image', 'app_icon.png');
if (!fs.existsSync(iconPath)) {
  throw new Error('Missing assets/image/app_icon.png');
}

console.log(`VEGA_WEB_BUNDLE_OK refs=${refs.length} icon=${fs.statSync(iconPath).size}B`);
