(function (global) {
  'use strict';
  global.CJ_VEGA_OS = true;
  global.CJ_STORE_DISTRIBUTION = true;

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

  global.CJVegaBridge = {
    isVega: true,
    isStoreDistribution: true,
    postNative: postNative,
    exitApp: exitApp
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
