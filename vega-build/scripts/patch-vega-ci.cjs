'use strict';
const fs = require('node:fs');

// 1. Patch generated App.tsx / App.js to add TV focus, BackHandler EXIT_APP, and Amazon Vega IAP bridge
const appFile = fs.existsSync('src/App.tsx') ? 'src/App.tsx' : 'src/App.js';
let src = fs.readFileSync(appFile, 'utf8');
if (!src.includes('allowSystemKeyEvents')) {
  src = src.replace(/<WebView\b/, '<WebView\n        allowSystemKeyEvents={true}\n        hasTVPreferredFocus={true}');
}
if (!src.includes('IAP_PURCHASE')) {
  const iapBridge = `
let __cjVegaIap: any = null;
try { __cjVegaIap = require('@amazon-devices/keplerscript-appstore-iap-lib'); } catch (_) {}
const __cjHandleMsg = async (ev: any, webRef: any) => {
  try {
    const raw = ev?.nativeEvent?.data;
    if (!raw) return;
    const msg = typeof raw === 'string' ? JSON.parse(raw) : raw;
    if (msg?.type === 'EXIT_APP') { BackHandler.exitApp(); return; }
    const emit = (p: any) => {
      try {
        const j = JSON.stringify(p).replace(/\\\\/g, '\\\\\\\\').replace(/'/g, "\\\\'");
        webRef?.current?.injectJavaScript("if(window.__cjVegaNativeEvent){window.__cjVegaNativeEvent('" + j + "');}true;");
      } catch (_) {}
    };
    const svc = __cjVegaIap?.PurchasingService;
    if (!svc) return;
    if (msg?.type === 'IAP_PRODUCTS') {
      const r = await svc.getProductData({ skus: msg.skus || ['cj_annual_1', 'cj_annual_1_yearly', 'cj_lifetime_1', 'cj_family_3'] });
      const prices: any = {};
      Object.keys(r?.productData || {}).forEach((k) => { if (r.productData[k]?.price) prices[k] = String(r.productData[k].price); });
      emit({ type: 'IAP_PRODUCTS_RESULT', prices });
    } else if (msg?.type === 'IAP_PURCHASE' && msg.sku) {
      const r = await svc.purchase({ sku: String(msg.sku) });
      const st = String(r?.purchaseStatus || r?.requestStatus || '').toUpperCase();
      if ((st.includes('SUCCESS') || st.includes('ALREADY')) && r?.receipt?.receiptId) {
        try { await svc.notifyFulfillment({ receiptId: r.receipt.receiptId, fulfillmentResult: 'FULFILLED' }); } catch (_) {}
        emit({ type: 'IAP_PURCHASE_OK', sku: r.receipt.sku || msg.sku, receiptId: r.receipt.receiptId, userId: r?.userData?.userId || '' });
      } else {
        emit({ type: 'IAP_STATUS', message: 'Compra cancelada o pendiente en Amazon Appstore.' });
      }
    } else if (msg?.type === 'IAP_RESTORE') {
      const r = await svc.getPurchaseUpdates({ reset: true });
      const active = (r?.receipts || []).find((x: any) => x && !x.cancelDate && !x.isCanceled && x.receiptId);
      if (active) {
        try { await svc.notifyFulfillment({ receiptId: active.receiptId, fulfillmentResult: 'FULFILLED' }); } catch (_) {}
        emit({ type: 'IAP_PURCHASE_OK', sku: active.sku, receiptId: active.receiptId, userId: r?.userData?.userId || '' });
      } else {
        emit({ type: 'IAP_STATUS', message: 'Sin compras previas en esta cuenta de Amazon.' });
      }
    }
  } catch (_) {}
};
`;
  if (!src.includes('BackHandler')) {
    src = 'import { BackHandler } from "react-native";\n' + src;
  }
  const refMatch = /ref=\{([a-zA-Z0-9_]+)\}/.exec(src);
  const refName = refMatch ? refMatch[1] : 'null';
  src = src.replace(/export\s+(const|default|function)/, iapBridge + '\nexport $1');
  src = src.replace(/<WebView\b/, `<WebView\n        onMessage={(ev: any) => __cjHandleMsg(ev, ${refName})}`);
}
fs.writeFileSync(appFile, src, 'utf8');
console.log('=== Patched ' + appFile + ' ===');

// 2. Patch manifest.toml (version 1.0.3, title CJ XPlayer v.1, icon, media/network/IAP privileges)
let m = fs.readFileSync('manifest.toml', 'utf8');
m = m.replace(/title\s*=\s*"[^"]*"/, 'title = "CJ XPlayer v.1"');
m = m.replace(/version\s*=\s*"[^"]*"/, 'version = "1.0.3"');
if (/icon\s*=/.test(m)) {
  m = m.replace(/icon\s*=\s*"[^"]*"/, 'icon = "@image/app_icon.png"');
} else {
  m = m.replace(/(\[package\][^\[]*)/, '$1icon = "@image/app_icon.png"\n');
}
const services = [
  'com.amazon.media.server',
  'com.amazon.audio.control',
  'com.amazon.audio.stream',
  'com.amazon.network.service',
  'com.amazon.iap.core.service'
];
if (!/\[wants\]/.test(m)) m += '\n[wants]\n';
for (const s of services) {
  if (!m.includes(s)) m += `\n[[wants.service]]\nid = "${s}"\n`;
}
if (!m.includes('/com.amazon.iap.core@IIAPCoreUI')) {
  m += `\n[[wants.module]]\nid = "/com.amazon.iap.core@IIAPCoreUI"\n`;
}
if (!m.includes('IAppstoreIAPPurchaseCoreService')) {
  if (!/\[needs\]/.test(m)) m += '\n[needs]\n';
  m += `\n[[needs.module]]\nid = "/com.amazon.kepler.appstore.iap.purchase.core@IAppstoreIAPPurchaseCoreService"\n`;
}
fs.writeFileSync('manifest.toml', m, 'utf8');

// 3. Patch package.json (version 1.0.3 + Vega IAP package)
const pkg = JSON.parse(fs.readFileSync('package.json', 'utf8'));
pkg.version = '1.0.3';
pkg.dependencies = pkg.dependencies || {};
pkg.dependencies['@amazon-devices/keplerscript-appstore-iap-lib'] = '~2.13.0';
fs.writeFileSync('package.json', JSON.stringify(pkg, null, 2));
console.log('=== Patched manifest.toml & package.json (v1.0.3) ===');
