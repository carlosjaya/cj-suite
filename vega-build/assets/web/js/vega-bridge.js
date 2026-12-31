(function (global) {
  'use strict';
  global.CJ_VEGA_OS = true;
  global.CJ_STORE_DISTRIBUTION = true;

  var iapListeners = [];
  var iapPrices = {};

  function postNative(payload) {
    try {
      if (global.ReactNativeWebView && typeof global.ReactNativeWebView.postMessage === 'function') {
        global.ReactNativeWebView.postMessage(JSON.stringify(payload));
        return true;
      }
    } catch (_) {}
    return false;
  }

  function exitApp() {
    if (!postNative({ type: 'EXIT_APP' })) {
      try { global.close(); } catch (_) {}
    }
  }

  function onIapEvent(fn) {
    if (typeof fn === 'function') iapListeners.push(fn);
  }

  function iapQueryProducts() {
    return postNative({ type: 'IAP_PRODUCTS', skus: ['cj_annual_1', 'cj_annual_1_yearly', 'cj_lifetime_1', 'cj_family_3'] });
  }

  function iapPurchase(sku) {
    return postNative({ type: 'IAP_PURCHASE', sku: String(sku || '') });
  }

  function iapRestore() {
    return postNative({ type: 'IAP_RESTORE' });
  }

  global.__cjVegaNativeEvent = function (msg) {
    try {
      var data = typeof msg === 'string' ? JSON.parse(msg) : msg;
      if (!data) return;
      if (data.type === 'IAP_PRODUCTS_RESULT' && data.prices && typeof data.prices === 'object') {
        Object.keys(data.prices).forEach(function (k) {
          if (data.prices[k]) iapPrices[k] = String(data.prices[k]);
        });
      }
      iapListeners.slice().forEach(function (fn) {
        try { fn(data); } catch (_) {}
      });
    } catch (_) {}
  };

  global.CJVegaBridge = {
    isVega: true,
    isStoreDistribution: true,
    postNative: postNative,
    exitApp: exitApp,
    iapPrices: function () { return iapPrices; },
    iapQueryProducts: iapQueryProducts,
    iapPurchase: iapPurchase,
    iapRestore: iapRestore,
    onIapEvent: onIapEvent
  };

  global.__cjVegaBack = function () {
    try {
      var ev = new KeyboardEvent('keydown', {
        key: 'Escape',
        code: 'Escape',
        keyCode: 27,
        which: 27,
        bubbles: true,
        cancelable: true
      });
      try { Object.defineProperty(ev, 'keyCode', { value: 27 }); } catch (_) {}
      try { Object.defineProperty(ev, 'which', { value: 27 }); } catch (_) {}
      document.dispatchEvent(ev);
    } catch (_) {
      exitApp();
    }
  };
})(typeof window !== 'undefined' ? window : globalThis);
