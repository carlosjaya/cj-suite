'use strict';
const { contextBridge, ipcRenderer, sharedTexture } = require('electron');

let cachedCanvas = null;
let cachedCtx = null;
let stateCb = null;
let eventCb = null;

function getCanvasCtx(w, h) {
  const el = document.getElementById('cjMpvCanvas');
  if (!el) {
    cachedCanvas = null;
    cachedCtx = null;
    return null;
  }
  if (el !== cachedCanvas) {
    cachedCanvas = el;
    cachedCtx = el.getContext('2d', { alpha: false, desynchronized: true });
  }
  if (w > 0 && h > 0 && (el.width !== w || el.height !== h)) {
    el.width = w;
    el.height = h;
  }
  return cachedCtx;
}

if (sharedTexture && typeof sharedTexture.setSharedTextureReceiver === 'function') {
  sharedTexture.setSharedTextureReceiver(async ({ importedSharedTexture }, width, height) => {
    let vf = null;
    try {
      const ctx = getCanvasCtx(width, height);
      if (ctx) {
        vf = importedSharedTexture.getVideoFrame();
        if (vf) ctx.drawImage(vf, 0, 0, width, height);
      }
    } catch {
      // ignore frame draw errors during teardown
    } finally {
      if (vf) {
        try { vf.close(); } catch {}
      }
      try { importedSharedTexture.release(); } catch {}
    }
  });
}

ipcRenderer.on('cj-mpv:sw-frame', (_ev, frame) => {
  if (!frame || !frame.data || !frame.width || !frame.height) return;
  try {
    const ctx = getCanvasCtx(frame.width, frame.height);
    if (!ctx) return;
    const raw = frame.data instanceof Uint8Array ? frame.data : new Uint8Array(frame.data);
    const img = new ImageData(new Uint8ClampedArray(raw.buffer, raw.byteOffset, frame.width * frame.height * 4), frame.width, frame.height);
    ctx.putImageData(img, 0, 0);
  } catch {}
});

ipcRenderer.on('cj-mpv:state', (_ev, st) => {
  if (typeof stateCb === 'function') {
    try { stateCb(st); } catch {}
  }
});

ipcRenderer.on('cj-mpv:event', (_ev, ev) => {
  if (typeof eventCb === 'function') {
    try { eventCb(ev); } catch {}
  }
});

contextBridge.exposeInMainWorld('cjDesktop', {
  keepAwake: (on) => ipcRenderer.send('cj:keep-awake', Boolean(on)),
  focusWindow: () => ipcRenderer.send('cj:focus-window')
});

contextBridge.exposeInMainWorld('XtreamDesktop', {
  proxy: true,
  mpv: {
    info: () => ipcRenderer.invoke('cj-mpv:info'),
    start: (opts) => { ipcRenderer.send('cj:keep-awake', true); return ipcRenderer.invoke('cj-mpv:start', opts); },
    getState: () => ipcRenderer.invoke('cj-mpv:get-state'),
    stop: () => { ipcRenderer.send('cj:keep-awake', false); return ipcRenderer.invoke('cj-mpv:stop'); },
    cmd: (c, v) => ipcRenderer.invoke('cj-mpv:cmd', { c, v }),
    resize: (width, height) => ipcRenderer.send('cj-mpv:resize', { width, height }),
    onState: (fn) => { stateCb = typeof fn === 'function' ? fn : null; },
    onEvent: (fn) => { eventCb = typeof fn === 'function' ? fn : null; }
  }
});
