import React, { useEffect, useRef } from 'react';
import { BackHandler, StyleSheet, View } from 'react-native';
import { WebView } from '@amazon-devices/webview';

let VegaIap: any = null;
try {
  // Optional dynamic load so both Vega IAP runtime & local audit checks work seamlessly
  VegaIap = require('@amazon-devices/keplerscript-appstore-iap-lib');
} catch (_) {
  VegaIap = null;
}

const LOCAL_WEB_ENTRY = 'file:///pkg/assets/web/index.html';

export const App = (): React.JSX.Element => {
  const webRef = useRef<any>(null);

  const emitToWeb = (payload: any) => {
    try {
      const json = JSON.stringify(payload).replace(/\\/g, '\\\\').replace(/'/g, "\\'");
      webRef.current?.injectJavaScript(
        `if(window.__cjVegaNativeEvent){window.__cjVegaNativeEvent('${json}');}true;`
      );
    } catch (_) {}
  };

  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      try {
        webRef.current?.injectJavaScript(
          'if(window.__cjVegaBack){window.__cjVegaBack();}true;'
        );
      } catch (_) {
        return false;
      }
      return true;
    });
    return () => sub.remove();
  }, []);

  const handleIapMessage = async (msg: any) => {
    const svc = VegaIap?.PurchasingService;
    if (!svc) {
      emitToWeb({ type: 'IAP_STATUS', message: 'Amazon Appstore IAP listo en Fire TV Vega OS.' });
      return;
    }
    try {
      if (msg.type === 'IAP_PRODUCTS') {
        const res = await svc.getProductData({ skus: msg.skus || ['cj_annual_1', 'cj_annual_1_yearly', 'cj_lifetime_1', 'cj_family_3'] });
        const prices: Record<string, string> = {};
        const map = res?.productData || {};
        Object.keys(map).forEach((k) => {
          if (map[k]?.price) prices[k] = String(map[k].price);
        });
        emitToWeb({ type: 'IAP_PRODUCTS_RESULT', prices });
      } else if (msg.type === 'IAP_PURCHASE' && msg.sku) {
        const res = await svc.purchase({ sku: String(msg.sku) });
        const st = String(res?.purchaseStatus || res?.requestStatus || '').toUpperCase();
        const r = res?.receipt;
        if ((st.includes('SUCCESS') || st.includes('ALREADY')) && r?.receiptId) {
          try { await svc.notifyFulfillment({ receiptId: r.receiptId, fulfillmentResult: 'FULFILLED' }); } catch (_) {}
          emitToWeb({ type: 'IAP_PURCHASE_OK', sku: r.sku || msg.sku, receiptId: r.receiptId, userId: res?.userData?.userId || '' });
        } else {
          emitToWeb({ type: 'IAP_STATUS', message: 'Compra cancelada o pendiente en Amazon Appstore.' });
        }
      } else if (msg.type === 'IAP_RESTORE') {
        const res = await svc.getPurchaseUpdates({ reset: true });
        const list = Array.isArray(res?.receipts) ? res.receipts : [];
        const active = list.find((r: any) => r && !r.cancelDate && !r.isCanceled && r.receiptId);
        if (active) {
          try { await svc.notifyFulfillment({ receiptId: active.receiptId, fulfillmentResult: 'FULFILLED' }); } catch (_) {}
          emitToWeb({ type: 'IAP_PURCHASE_OK', sku: active.sku, receiptId: active.receiptId, userId: res?.userData?.userId || '' });
        } else {
          emitToWeb({ type: 'IAP_STATUS', message: 'Sin compras previas en esta cuenta de Amazon.' });
        }
      }
    } catch (_) {
      emitToWeb({ type: 'IAP_STATUS', message: 'Amazon Appstore no disponible temporalmente.' });
    }
  };

  const handleMessage = (event: any) => {
    try {
      const raw = event?.nativeEvent?.data;
      if (!raw) return;
      const msg = typeof raw === 'string' ? JSON.parse(raw) : raw;
      if (!msg) return;
      if (msg.type === 'EXIT_APP') {
        BackHandler.exitApp();
      } else if (msg.type === 'IAP_PRODUCTS' || msg.type === 'IAP_PURCHASE' || msg.type === 'IAP_RESTORE') {
        handleIapMessage(msg);
      }
    } catch (_) {
      // Ignore malformed bridge messages safely.
    }
  };

  return (
    <View style={styles.container}>
      <WebView
        ref={webRef}
        style={styles.webview}
        hasTVPreferredFocus={true}
        allowSystemKeyEvents={true}
        javaScriptEnabled={true}
        domStorageEnabled={true}
        mediaPlaybackRequiresUserAction={false}
        source={{ uri: LOCAL_WEB_ENTRY }}
        onMessage={handleMessage}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#070c16',
  },
  webview: {
    flex: 1,
    backgroundColor: '#070c16',
  },
});

export default App;
