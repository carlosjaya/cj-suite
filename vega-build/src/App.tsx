import React, { useEffect, useRef } from 'react';
import { BackHandler, StyleSheet, View } from 'react-native';
import { WebView } from '@amazon-devices/webview';

const LOCAL_WEB_ENTRY = 'file:///pkg/assets/web/index.html';

export const App = (): React.JSX.Element => {
  const webRef = useRef<any>(null);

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

  const handleMessage = (event: any) => {
    try {
      const raw = event?.nativeEvent?.data;
      if (!raw) return;
      const msg = typeof raw === 'string' ? JSON.parse(raw) : raw;
      if (msg && msg.type === 'EXIT_APP') {
        BackHandler.exitApp();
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
