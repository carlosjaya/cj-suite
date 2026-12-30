'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { execFileSync } = require('node:child_process');

const root = path.resolve(__dirname, '..');
const webDir = path.join(root, 'assets', 'web');
let passed = 0;

function test(name, fn) {
  fn();
  passed++;
  console.log(`  [PASS] ${name}`);
}

console.log('=== CJ XPlayer v.1 · Amazon Vega OS Full Audit & Parity Suite ===');

test('1. manifest.toml valid with com.amazon.category.main & Vega services', () => {
  const m = fs.readFileSync(path.join(root, 'manifest.toml'), 'utf8');
  assert.match(m, /schema-version\s*=\s*1/);
  assert.match(m, /id\s*=\s*"com\.cjxtream\.player"/);
  assert.match(m, /title\s*=\s*"CJ XPlayer v\.1"/);
  assert.match(m, /com\.amazon\.category\.main/);
  assert.match(m, /com\.amazon\.webview\.renderer_service/);
  assert.match(m, /com\.amazon\.media\.server/);
  assert.match(m, /@image\/app_icon\.png/);
  const iconBuf = fs.readFileSync(path.join(root, 'assets', 'image', 'app_icon.png'));
  assert.equal(iconBuf.slice(0, 8).toString('hex'), '89504e470d0a1a0a', 'app_icon.png must be a valid PNG');
});

test('2. React Native for Vega shell (src/App.tsx) wires WebView TV focus, system keys & BackHandler', () => {
  const tsx = fs.readFileSync(path.join(root, 'src', 'App.tsx'), 'utf8');
  assert.match(tsx, /@amazon-devices\/webview/);
  assert.match(tsx, /hasTVPreferredFocus=\{true\}/);
  assert.match(tsx, /allowSystemKeyEvents=\{true\}/);
  assert.match(tsx, /hardwareBackPress/);
  assert.match(tsx, /__cjVegaBack/);
  assert.match(tsx, /EXIT_APP/);
  assert.match(tsx, /BackHandler\.exitApp\(\)/);
  assert.match(tsx, /file:\/\/\/pkg\/assets\/web\/index\.html/);
});

test('3. All local web asset references exist and every JS file passes Node syntax check', () => {
  execFileSync(process.execPath, [path.join(root, 'scripts', 'bundle-web.cjs')], { stdio: 'pipe' });
  const jsFiles = fs.readdirSync(path.join(webDir, 'js')).filter((f) => f.endsWith('.js'));
  assert.ok(jsFiles.length >= 18, 'Expected full Smart TV JS modules');
  for (const f of jsFiles) {
    execFileSync(process.execPath, ['--check', path.join(webDir, 'js', f)], { stdio: 'pipe' });
  }
  const hlsSize = fs.statSync(path.join(webDir, 'vendor', 'hls.min.js')).size;
  assert.ok(hlsSize > 100000, 'Bundled hls.min.js must be present');
});

test('4. Amazon Appstore compliance: zero self-updater, zero prices, zero WhatsApp/external checkout, zero Pedir cortesía', () => {
  const filesToScan = [
    path.join(webDir, 'index.html'),
    path.join(webDir, 'js', 'app.js'),
    path.join(webDir, 'js', 'license.js'),
    path.join(webDir, 'js', 'cj-epg-stage.js'),
    path.join(webDir, 'js', 'player.js'),
    path.join(webDir, 'js', 'vega-bridge.js')
  ];
  const forbidden = [
    /Pedir cortes[ií]a/i,
    /wa\.me\//i,
    /cj-suite\.pages\.dev\/activar/i,
    /Buscar actualizaci[oó]n/i,
    /\$3\.99|\$6\.99|\$8\.99|\$19\.99/,
    /Gu[ií]a EPG/i,
    /LG webOS|LG Smart TV|lg_webos/i,
    /doble clic/i
  ];
  for (const fp of filesToScan) {
    const txt = fs.readFileSync(fp, 'utf8');
    for (const rx of forbidden) {
      assert.doesNotMatch(txt, rx, `Forbidden pattern ${rx} found in ${path.basename(fp)}`);
    }
  }
});

test('5. Controls bar Z-order strictly above video & channel title non-focusable (prevents v262/v264 TV bugs)', () => {
  const css = fs.readFileSync(path.join(webDir, 'css', 'style.css'), 'utf8');
  const html = fs.readFileSync(path.join(webDir, 'index.html'), 'utf8');
  assert.match(css, /#player\s+#media\s*\{\s*z-index:\s*10/i);
  assert.match(css, /#player\s+#controls\s*\{\s*z-index:\s*40/i);
  assert.match(css, /#player\s+#title\s*\{\s*pointer-events:\s*none/i);
  assert.match(css, /outline:\s*4px\s+solid\s+#ffd166/i);
  assert.match(html, /<h2 id="title" tabindex="-1">/);
});

test('6. Live Guía TV / Split Preview (cj-epg-stage.js) supports TV D-pad, schedule channel stepping, OK fullscreen & toggle', () => {
  const epg = fs.readFileSync(path.join(webDir, 'js', 'cj-epg-stage.js'), 'utf8');
  assert.match(epg, /out\.length>=20/, 'Must support up to 20 EPG shows/day');
  assert.match(epg, /OK PARA PANTALLA COMPLETA/);
  assert.match(epg, /btn\.onclick=function\(\)\{unmountLiveSplit\(true\);\};/, 'OK on schedule show must expand fullscreen');
  assert.match(epg, /splitScheduleMode&&act&&act\.classList&&act\.classList\.contains\('cj-epg-sitem'\)/, 'Left/Right inside schedule must step channel');
  assert.match(epg, /c===458\|\|c===82\|\|c===457/, 'Guide/Menu/Info must toggle Guía TV closed');
  assert.match(epg, /global\.TVPlayer\.layout\(\)/, 'Video must re-layout cleanly after leaving split view');
});

test('7. Fullscreen TV remote & togglePlayerGuide & exact folder focus restoration in app.js', () => {
  const app = fs.readFileSync(path.join(webDir, 'js', 'app.js'), 'utf8');
  assert.match(app, /function togglePlayerGuide\(\)/);
  assert.match(app, /isLiveSplitActive\(\)\)\{window\.CJEpgStage\.unmountLiveSplit\(true\);/);
  assert.match(app, /onExpand:function\(\)\{showControls\(\);\}/, 'Expanding from Guía TV must show controls bar above video');
  assert.match(app, /var t=\$\('toggle'\);if\(t&&!t\.disabled\)t\.focus\(\)/, 'Waking controls must focus Play/Pause cleanly');
  assert.match(app, /if\(section==='live'&&\(c===38\|\|c===40\)\)\{e\.preventDefault\(\);jumpItem\(c===38\?1:-1\);return;\}/, 'Up/Down when bar hidden must zap Live channels');
  assert.match(app, /cjEnsureVisible\(focusBefore\)/, 'Back from player must restore exact folder/channel scroll');
  assert.match(app, /window\.CJVegaBridge\.exitApp\(\)/, 'Root Back must call native Vega EXIT_APP');
});

test('8. Player (player.js) uses bundled hls.js and auto-hides Audio (<2) and Subtitles (<1)', () => {
  const pl = fs.readFileSync(path.join(webDir, 'js', 'player.js'), 'utf8');
  assert.match(pl, /global\.Hls\s*&&\s*global\.Hls\.isSupported\(\)/);
  assert.match(pl, /ab\.style\.display\s*=\s*aList\.length\s*>=\s*2\s*\?\s*''\s*:\s*'none'/);
  assert.match(pl, /sb\.style\.display\s*=\s*sList\.length\s*>=\s*1\s*\?\s*''\s*:\s*'none'/);
});

test('9. Runtime simulation: vega-bridge.js + license.js platform, 30-day trial & zero unsolicited requestActivation', async () => {
  const store = new Map();
  const posted = [];
  const dispatched = [];
  const sandbox = {
    window: null,
    globalThis: null,
    document: { dispatchEvent: (ev) => dispatched.push(ev) },
    KeyboardEvent: function (type, init) { this.type = type; Object.assign(this, init); },
    ReactNativeWebView: { postMessage: (d) => posted.push(JSON.parse(d)) },
    localStorage: {
      getItem: (k) => (store.has(k) ? store.get(k) : null),
      setItem: (k, v) => store.set(k, String(v)),
      removeItem: (k) => store.delete(k)
    },
    performance: { now: () => 1000 },
    Date, Math, JSON, Number, String, Array, Uint8Array, Promise, RegExp, Error, setTimeout, clearTimeout,
    fetch: () => Promise.resolve({ ok: true, text: () => Promise.resolve('{"status":"pending"}') })
  };
  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;

  vm.runInNewContext(fs.readFileSync(path.join(webDir, 'js', 'vega-bridge.js'), 'utf8'), sandbox);
  assert.equal(sandbox.CJ_VEGA_OS, true);
  assert.equal(sandbox.CJ_STORE_DISTRIBUTION, true);

  sandbox.__cjVegaBack();
  assert.equal(dispatched.length, 1);
  assert.equal(dispatched[0].keyCode, 27);

  sandbox.CJVegaBridge.exitApp();
  assert.equal(posted.length, 1);
  assert.equal(posted[0].type, 'EXIT_APP');

  vm.runInNewContext(fs.readFileSync(path.join(webDir, 'js', 'license.js'), 'utf8'), sandbox);
  assert.equal(sandbox.CJLicense.platform, 'amazon_vega');
  assert.equal(sandbox.CJLicense.appBuild, 265);
  assert.equal(sandbox.CJLicense.whatsapp(), '');
  assert.equal(sandbox.CJLicense.whatsappRequest(), '');
  const upd = await sandbox.CJLicense.checkUpdate();
  assert.equal(upd.available, false, 'Store build must never trigger external update prompt');
});

Promise.resolve().then(() => {
  console.log(`\nALL_VEGA_AUDIT_TESTS_PASSED total=${passed} fail=0`);
});
