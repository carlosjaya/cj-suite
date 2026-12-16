'use strict';
const { app, BrowserWindow, shell, ipcMain, powerSaveBlocker } = require('electron');
const path = require('node:path');
const { start } = require('./gateway.cjs');
const { createMpvEngine } = require('./mpv_engine.cjs');

let server, win, mpvEngine, wakeBlockerId = null;
function setKeepAwake(on) {
  try {
    if (on) {
      if (wakeBlockerId === null || !powerSaveBlocker.isStarted(wakeBlockerId)) {
        wakeBlockerId = powerSaveBlocker.start('prevent-display-sleep');
      }
    } else if (wakeBlockerId !== null) {
      if (powerSaveBlocker.isStarted(wakeBlockerId)) powerSaveBlocker.stop(wakeBlockerId);
      wakeBlockerId = null;
    }
  } catch {}
}
ipcMain.on('cj:keep-awake', (_ev, on) => setKeepAwake(Boolean(on)));
ipcMain.on('cj:focus-window', () => {
  try {
    if (win && !win.isDestroyed()) {
      if (win.isMinimized()) win.restore();
      win.show();
      win.focus();
    }
  } catch {}
});

app.commandLine.appendSwitch('enable-blink-features', 'AudioVideoTracks');
app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');
app.commandLine.appendSwitch('enable-features', 'PlatformHEVCDecoderSupport');
app.commandLine.appendSwitch('ignore-gpu-blocklist');
app.commandLine.appendSwitch('enable-zero-copy');
app.commandLine.appendSwitch('enable-gpu-rasterization');
app.commandLine.appendSwitch('enable-accelerated-video-decode');
if (process.platform === 'win32') {
  app.commandLine.appendSwitch('use-angle', 'd3d11');
}

app.whenReady().then(async () => {
  const gateway = await start(path.join(__dirname, '../dist'));
  server = gateway.server;
  win = new BrowserWindow({
    width: 1360,
    height: 860,
    minWidth: 420,
    minHeight: 560,
    backgroundColor: '#070b14',
    titleBarStyle: 'hidden',
    titleBarOverlay: { color: '#070b14', symbolColor: '#cbd5e1', height: 38 },
    autoHideMenuBar: true,
    icon: path.join(__dirname, '../dist/assets/icon512.png'),
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
      webSecurity: true
    }
  });
  mpvEngine = createMpvEngine(win);
  win.maximize();
  win.webContents.session.setPermissionRequestHandler((_wc, _permission, callback) => callback(false));
  win.webContents.session.setPermissionCheckHandler(() => false);
  win.webContents.setWindowOpenHandler(({ url }) => {
    try {
      const u = new URL(url);
      if (
        u.protocol === 'https:' &&
        !u.username &&
        !u.password &&
        u.port === '' &&
        ((u.hostname === 'wa.me' && u.pathname === '/593985797412') ||
          (u.hostname === 'speed.cloudflare.com' && u.pathname === '/' && !u.search))
      ) {
        shell.openExternal(u.href).catch(() => {});
      }
    } catch {}
    return { action: 'deny' };
  });
  win.webContents.on('will-navigate', (event, url) => {
    if (url !== gateway.url) event.preventDefault();
  });
  await win.loadURL(gateway.url);
}).catch(e => {
  console.error('No se pudo iniciar CJ XTREAM PLAYER:', e.message);
  app.quit();
});

app.on('window-all-closed', () => {
  if (mpvEngine) { mpvEngine.destroy(); mpvEngine = null; }
  app.quit();
});

app.on('before-quit', () => {
  setKeepAwake(false);
  if (mpvEngine) { mpvEngine.destroy(); mpvEngine = null; }
  if (server) {
    server.closeAllConnections();
    server.close();
  }
});
