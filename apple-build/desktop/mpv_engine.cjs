'use strict';
const path = require('node:path');
const fs = require('node:fs');
const { ipcMain, sharedTexture } = require('electron');

function resolveLibmpvPath() {
  const cands = [];
  if (process.env.ELECTRON_LIBMPV_PATH) cands.push(process.env.ELECTRON_LIBMPV_PATH);
  if (process.platform === 'win32') {
    if (process.resourcesPath) {
      cands.push(path.join(process.resourcesPath, 'libmpv', 'libmpv-2.dll'));
      cands.push(path.join(process.resourcesPath, 'libmpv-2.dll'));
    }
    cands.push(path.join(__dirname, 'libmpv', 'win-' + process.arch, 'libmpv-2.dll'));
    cands.push(path.join(__dirname, 'libmpv', 'win-x64', 'libmpv-2.dll'));
    cands.push(path.join(__dirname, 'libmpv', 'win32-' + process.arch, 'libmpv-2.dll'));
    cands.push(path.join(__dirname, 'libmpv', 'win32-x64', 'libmpv-2.dll'));
    cands.push(path.join(__dirname, 'bin', 'win32-x64', 'libmpv-2.dll'));
  } else if (process.platform === 'darwin') {
    if (process.resourcesPath) {
      cands.push(path.join(process.resourcesPath, 'libmpv', 'libmpv.2.dylib'));
      cands.push(path.join(process.resourcesPath, 'libmpv.2.dylib'));
    }
    cands.push(path.join(__dirname, 'libmpv', 'mac-' + process.arch, 'libmpv.2.dylib'));
    cands.push(path.join(__dirname, 'libmpv', 'darwin-' + process.arch, 'libmpv.2.dylib'));
    cands.push('/opt/homebrew/lib/libmpv.2.dylib');
    cands.push('/usr/local/lib/libmpv.2.dylib');
  } else {
    cands.push('/usr/lib/x86_64-linux-gnu/libmpv.so.2', '/usr/lib/libmpv.so.2', '/usr/lib64/libmpv.so.2');
  }
  for (const p of cands) {
    try {
      if (p && fs.existsSync(p)) return p;
    } catch {}
  }
  return '';
}

let MpvClass = null;
let loadError = '';
try {
  MpvClass = require('electron-libmpv');
} catch (e) {
  loadError = (e && e.message) ? e.message : String(e);
}

function clampSize(w, h) {
  const cw = Math.max(320, Math.min(1920, Math.round(Number(w) || 1280)));
  const ch = Math.max(180, Math.min(1080, Math.round(Number(h) || 720)));
  return { width: cw - (cw % 2), height: ch - (ch % 2) };
}

function createMpvEngine(win) {
  const libmpvPath = resolveLibmpvPath();
  let player = null;
  let initialized = false;
  let backendInfo = { ok: false, backend: 'none', sharedTexture: false, hdrSupported: false, libmpvPath, error: loadError };
  let active = false;
  let pendingGpuFrames = 0;
  let lastStatePush = 0;
  let stateTimer = null;
  let pollTimer = null;
  let curWidth = 1280;
  let curHeight = 720;

  const state = {
    active: false,
    playing: false,
    paused: false,
    buffering: false,
    pos: 0,
    dur: 0,
    vol: 100,
    muted: false,
    aid: 1,
    sid: 0,
    audio: [],
    subs: [],
    ended: false,
    error: ''
  };

  function sendToRenderer(channel, payload) {
    if (!win || win.isDestroyed() || !win.webContents || win.webContents.isDestroyed()) return;
    try { win.webContents.send(channel, payload); } catch {}
  }

  function pushState(force) {
    const now = Date.now();
    if (!force && now - lastStatePush < 220) {
      if (!stateTimer) {
        stateTimer = setTimeout(() => {
          stateTimer = null;
          pushState(true);
        }, 230);
      }
      return;
    }
    lastStatePush = now;
    if (stateTimer) { clearTimeout(stateTimer); stateTimer = null; }
    sendToRenderer('cj-mpv:state', { ...state });
  }

  function releaseSlot(frame) {
    if (!player || !frame) return;
    try { player.releaseFrame(frame.slotId, frame.generation); } catch {}
  }

  function handleFrame(frame) {
    if (!active || !win || win.isDestroyed() || win.isMinimized() || !win.webContents || win.webContents.isDestroyed()) {
      releaseSlot(frame);
      return;
    }
    if (frame.kind === 'sharedTexture' && frame.handle && sharedTexture && typeof sharedTexture.importSharedTexture === 'function') {
      if (pendingGpuFrames >= 2) {
        releaseSlot(frame);
        return;
      }
      pendingGpuFrames++;
      let released = false;
      const done = () => {
        if (released) return;
        released = true;
        pendingGpuFrames = Math.max(0, pendingGpuFrames - 1);
        releaseSlot(frame);
      };
      try {
        const imported = sharedTexture.importSharedTexture({
          textureInfo: {
            pixelFormat: frame.pixelFormat || 'bgra',
            codedSize: { width: frame.width, height: frame.height },
            handle: frame.handle,
            timestamp: frame.timestamp || 0
          },
          allReferencesReleased: done
        });
        sharedTexture.sendSharedTexture(
          { frame: win.webContents.mainFrame, importedSharedTexture: imported },
          frame.width,
          frame.height
        ).catch(() => {}).finally(() => {
          try { imported.release(); } catch {}
        });
      } catch {
        done();
        try { if (player) player.enableSoftwareFallback(); } catch {}
      }
      return;
    }
    if (frame.kind === 'software' && frame.buffer) {
      sendToRenderer('cj-mpv:sw-frame', {
        width: frame.width,
        height: frame.height,
        stride: frame.stride || (frame.width * 4),
        data: frame.buffer
      });
    }
    releaseSlot(frame);
  }

  function syncMpvProps(forcePush) {
    if (!active || !player || !initialized) return;
    let changed = false;
    try {
      const tp = parseFloat(player.getRawProperty('time-pos', 'string'));
      if (isFinite(tp) && tp >= 0) {
        if (Math.abs(tp - state.pos) >= 0.15) changed = true;
        state.pos = tp;
        if (tp > 0 && !state.playing) { state.playing = true; state.buffering = false; changed = true; }
      }
      let du = parseFloat(player.getRawProperty('duration', 'string'));
      if ((!isFinite(du) || du <= 0) && isFinite(tp) && tp >= 0) {
        const rem = parseFloat(player.getRawProperty('time-remaining', 'string'));
        if (isFinite(rem) && rem > 0) du = tp + rem;
      }
      if (isFinite(du) && du > 0 && Math.abs(du - state.dur) >= 0.5) {
        state.dur = du;
        changed = true;
      }
      const pa = player.getRawProperty('pause', 'string');
      if (pa === 'yes' || pa === 'no') {
        const isP = pa === 'yes';
        if (isP !== state.paused) { state.paused = isP; changed = true; }
      }
      const bc = player.getRawProperty('paused-for-cache', 'string');
      if (bc === 'yes' || bc === 'no') {
        const isB = bc === 'yes';
        if (isB !== state.buffering) { state.buffering = isB; changed = true; }
      }
      const ai = parseInt(player.getRawProperty('aid', 'string'), 10);
      if (isFinite(ai) && ai > 0 && ai !== state.aid) { state.aid = ai; changed = true; }
      const siRaw = player.getRawProperty('sid', 'string');
      const si = (siRaw === 'no' || !siRaw) ? 0 : (parseInt(siRaw, 10) || 0);
      if (si !== state.sid) { state.sid = si; changed = true; }
      if (forcePush || state.audio.length === 0) {
        const tl = player.getRawProperty('track-list', 'node');
        if (Array.isArray(tl) && tl.length) {
          const nextAudio = tl
            .filter(t => t && t.type === 'audio')
            .map(t => ({
              id: t.id,
              lang: t.lang || '',
              title: t.title || '',
              codec: String(t.codec || '').toLowerCase(),
              channels: t['demux-channel-count'] || 2,
              selected: !!t.selected
            }));
          const nextSubs = tl
            .filter(t => t && t.type === 'sub')
            .map(t => ({
              id: t.id,
              lang: t.lang || '',
              title: t.title || '',
              codec: String(t.codec || '').toLowerCase(),
              selected: !!t.selected
            }));
          if (nextAudio.length !== state.audio.length || nextSubs.length !== state.subs.length) {
            changed = true;
          }
          state.audio = nextAudio;
          state.subs = nextSubs;
        }
      }
    } catch {}
    if (changed || forcePush) pushState(true);
  }

  function startPropPoll() {
    if (pollTimer) clearInterval(pollTimer);
    pollTimer = setInterval(() => {
      if (!active) { clearInterval(pollTimer); pollTimer = null; return; }
      syncMpvProps(false);
    }, 1500);
  }

  function stopPropPoll() {
    if (pollTimer) { clearInterval(pollTimer); pollTimer = null; }
  }

  function handleEvent(ev) {
    if (!ev || !ev.type) return;
    if (ev.type === 'property-change') {
      const nm = ev.name;
      const val = ev.value;
      if (nm === 'time-pos' && typeof val === 'number' && isFinite(val)) {
        state.pos = val;
        if (val > 0) { state.playing = true; state.buffering = false; }
        pushState(false);
      } else if (nm === 'duration' && typeof val === 'number' && isFinite(val)) {
        state.dur = val;
        pushState(false);
      } else if (nm === 'pause' && typeof val === 'boolean') {
        state.paused = val;
        pushState(true);
      } else if (nm === 'paused-for-cache' && typeof val === 'boolean') {
        state.buffering = val;
        pushState(true);
      } else if (nm === 'volume' && typeof val === 'number' && isFinite(val)) {
        state.vol = val;
        pushState(false);
      } else if (nm === 'mute' && typeof val === 'boolean') {
        state.muted = val;
        pushState(true);
      } else if (nm === 'aid') {
        state.aid = Number(val) || 0;
        pushState(true);
      } else if (nm === 'sid') {
        state.sid = (val === false || val === 'no') ? 0 : (Number(val) || 0);
        pushState(true);
      } else if (nm === 'eof-reached' && val === true) {
        state.ended = true;
        pushState(true);
        sendToRenderer('cj-mpv:event', { type: 'ended' });
      } else if (nm === 'track-list' && Array.isArray(val)) {
        state.audio = val
          .filter(t => t && t.type === 'audio')
          .map(t => ({
            id: t.id,
            lang: t.lang || '',
            title: t.title || '',
            codec: String(t.codec || '').toLowerCase(),
            channels: t['demux-channel-count'] || 2,
            selected: !!t.selected
          }));
        state.subs = val
          .filter(t => t && t.type === 'sub')
          .map(t => ({
            id: t.id,
            lang: t.lang || '',
            title: t.title || '',
            codec: String(t.codec || '').toLowerCase(),
            selected: !!t.selected
          }));
        pushState(true);
      }
    } else if (ev.type === 'file-loaded' || ev.type === 'playback-restart') {
      state.playing = true;
      state.buffering = false;
      state.error = '';
      syncMpvProps(true);
      sendToRenderer('cj-mpv:event', { type: 'playing' });
    } else if (ev.type === 'end-file') {
      if (ev.reason === 'error') {
        state.error = ev.error || 'No se pudo reproducir el enlace.';
        state.playing = false;
        state.buffering = false;
        pushState(true);
        sendToRenderer('cj-mpv:event', { type: 'error', message: state.error });
      } else if (ev.reason === 'eof') {
        state.ended = true;
        state.playing = false;
        pushState(true);
        sendToRenderer('cj-mpv:event', { type: 'ended' });
      }
    }
  }

  function ensureInitialized(w, h) {
    if (initialized && player) return backendInfo;
    if (!MpvClass || !libmpvPath) {
      backendInfo = {
        ok: false,
        backend: 'none',
        sharedTexture: false,
        hdrSupported: false,
        libmpvPath,
        error: !MpvClass ? ('addon_missing: ' + loadError) : 'libmpv_missing'
      };
      return backendInfo;
    }
    const sz = clampSize(w, h);
    curWidth = sz.width;
    curHeight = sz.height;
    try {
      player = new MpvClass({
        libmpvPath,
        width: curWidth,
        height: curHeight,
        onEvent: handleEvent,
        onFrame: handleFrame
      });
      const res = player.initialize({
        width: curWidth,
        height: curHeight,
        hdr: false,
        preferGpu: true
      });
      backendInfo = { ...res, libmpvPath };
      if (!res || !res.ok) {
        try { player.destroy(); } catch {}
        player = null;
        return backendInfo;
      }
      initialized = true;
      // Perfil sincronizado v234 para PCs y Macs: cero desfase A/V en TV en vivo y fluidez sin cortes (HD/4K GPU)
      const props = [
        ['hwdec', 'auto-safe'],
        ['video-sync', 'audio'],
        ['autosync', 30],
        ['framedrop', 'vo'],
        ['initial-audio-sync', 'yes'],
        ['audio-buffer', 0.1],
        ['audio-stream-silence', 'no'],
        ['load-scripts', 'no'],
        ['ytdl', 'no'],
        ['osc', 'no'],
        ['osd-bar', 'no'],
        ['audio-file-auto', 'no'],
        ['sub-auto', 'no'],
        ['cache', 'yes'],
        ['stream-buffer-size', '512KiB'],
        ['demuxer-max-bytes', '64MiB'],
        ['demuxer-max-back-bytes', '16MiB'],
        ['demuxer-mkv-probe-video-duration', 'no'],
        ['demuxer-mkv-subtitle-preroll', 'no'],
        ['demuxer-lavf-probesize', 524288],
        ['demuxer-lavf-analyzeduration', 0.5],
        ['demuxer-lavf-o', 'fflags=+discardcorrupt'],
        ['cache-secs', 5],
        ['cache-pause-initial', 'no'],
        ['cache-pause-wait', 0.5],
        ['vd-lavc-fast', 'no'],
        ['vd-lavc-threads', 0],
        ['network-timeout', 12],
        ['user-agent', 'CJXPlayer/1.0'],
        ['alang', 'es,spa,lat,en,eng'],
        ['slang', 'es,spa,lat,en,eng'],
        ['sub-visibility', 'yes'],
        ['sub-font-size', 44],
        ['sub-border-size', 2.5],
        ['sub-margin-y', 36],
        ['keep-open', 'no'],
        ['hr-seek', 'no'],
        ['tls-verify', 'no']
      ];
      for (const [k, v] of props) {
        try { player.property(k, v); } catch {}
      }
      player.observeProperty('time-pos', 'double');
      player.observeProperty('duration', 'double');
      player.observeProperty('pause', 'flag');
      player.observeProperty('paused-for-cache', 'flag');
      player.observeProperty('volume', 'double');
      player.observeProperty('mute', 'flag');
      player.observeProperty('track-list', 'node');
      player.observeProperty('aid', 'int64');
      player.observeProperty('sid', 'string');
      player.observeProperty('eof-reached', 'flag');
      return backendInfo;
    } catch (e) {
      backendInfo = { ok: false, backend: 'none', sharedTexture: false, hdrSupported: false, libmpvPath, error: String(e && e.message || e) };
      return backendInfo;
    }
  }

  ipcMain.handle('cj-mpv:info', () => {
    const ok = Boolean(MpvClass && libmpvPath);
    if (ok && !initialized) ensureInitialized(curWidth, curHeight);
    return {
      available: Boolean(initialized && player && backendInfo.ok),
      backend: backendInfo.backend || 'none',
      sharedTexture: Boolean(backendInfo.sharedTexture),
      hdrSupported: Boolean(backendInfo.hdrSupported),
      error: backendInfo.error || ''
    };
  });

  ipcMain.handle('cj-mpv:start', (_ev, opts = {}) => {
    const url = String(opts.url || '').trim();
    if (!/^https?:\/\//i.test(url)) return { ok: false, error: 'URL inválida' };
    const info = ensureInitialized(opts.width || curWidth, opts.height || curHeight);
    if (!info.ok || !player) return { ok: false, error: info.error || 'libmpv no disponible' };
    const sz = clampSize(opts.width || curWidth, opts.height || curHeight);
    if (sz.width !== curWidth || sz.height !== curHeight) {
      curWidth = sz.width;
      curHeight = sz.height;
      try { player.resize(curWidth, curHeight, false); } catch {}
    }
    const ss = Math.max(0, Math.floor(Number(opts.ss) || 0));
    const vol = Math.max(0, Math.min(130, Math.round(Number(opts.vol ?? 100))));
    const muted = Boolean(opts.muted);
    const isLive = Boolean(opts.isLive);

    active = true;
    state.active = true;
    state.playing = false;
    state.paused = false;
    state.buffering = true;
    state.pos = ss;
    state.dur = 0;
    state.vol = vol;
    state.muted = muted;
    state.aid = 1;
    state.sid = 0;
    state.audio = [];
    state.subs = [];
    state.ended = false;
    state.error = '';

    try {
      player.property('volume', vol);
      player.property('mute', muted);
      player.property('pause', false);
      player.property('audio-delay', 0);
      player.property('start', ss > 0 ? String(ss) : 'none');
      player.property('stream-buffer-size', '512KiB');
      player.property('demuxer-readahead-secs', isLive ? 4 : 12);
      player.property('cache-secs', isLive ? 5 : 15);
      player.property('cache-pause-wait', isLive ? 0.5 : 0.8);
      player.property('demuxer-lavf-probesize', isLive ? 524288 : 1048576);
      player.property('demuxer-lavf-analyzeduration', isLive ? 0.5 : 0.8);
      player.property('demuxer-lavf-o', isLive ? 'fflags=+discardcorrupt' : 'fflags=+fastseek+discardcorrupt');
      player.command('loadfile', url, 'replace');
      startPropPoll();
      pushState(true);
      return { ok: true, backend: info.backend };
    } catch (e) {
      active = false;
      state.active = false;
      return { ok: false, error: String(e && e.message || e) };
    }
  });

  ipcMain.handle('cj-mpv:get-state', () => {
    return { ...state };
  });

  ipcMain.handle('cj-mpv:stop', () => {
    active = false;
    stopPropPoll();
    state.active = false;
    state.playing = false;
    state.buffering = false;
    if (player && initialized) {
      try { player.command('stop'); } catch {}
    }
    pushState(true);
    return { ok: true };
  });

  ipcMain.on('cj-mpv:resize', (_ev, opts = {}) => {
    if (!player || !initialized) return;
    const sz = clampSize(opts.width, opts.height);
    if (sz.width === curWidth && sz.height === curHeight) return;
    curWidth = sz.width;
    curHeight = sz.height;
    try { player.resize(curWidth, curHeight, false); } catch {}
  });

  ipcMain.handle('cj-mpv:cmd', (_ev, payload = {}) => {
    if (!player || !initialized) return { ok: false };
    const c = String(payload.c || '');
    const v = payload.v;
    try {
      if (c === 'toggle') player.command('cycle', 'pause');
      else if (c === 'pause') player.property('pause', true);
      else if (c === 'play') player.property('pause', false);
      else if (c === 'seek') player.command('seek', String(Math.max(0, Number(v) || 0)), 'absolute+keyframes');
      else if (c === 'seek_rel') player.command('seek', String(Number(v) || 0), 'relative+keyframes');
      else if (c === 'aid') player.property('aid', Math.max(1, parseInt(String(v || '1'), 10) || 1));
      else if (c === 'sid') {
        const n = parseInt(String(v || '0'), 10) || 0;
        player.property('sub-visibility', n > 0);
        player.property('sid', n <= 0 ? 'no' : String(n));
      } else if (c === 'vol') player.property('volume', Math.max(0, Math.min(130, Number(v) || 100)));
      else if (c === 'mute') player.property('mute', Boolean(v));
      else if (c === 'sub_add' && typeof v === 'string' && v) {
        player.command('sub-add', v, 'select');
        player.property('sub-visibility', true);
      } else return { ok: false };
      return { ok: true };
    } catch {
      return { ok: false };
    }
  });

  function destroy() {
    active = false;
    stopPropPoll();
    if (stateTimer) { clearTimeout(stateTimer); stateTimer = null; }
    try { ipcMain.removeHandler('cj-mpv:info'); } catch {}
    try { ipcMain.removeHandler('cj-mpv:start'); } catch {}
    try { ipcMain.removeHandler('cj-mpv:get-state'); } catch {}
    try { ipcMain.removeHandler('cj-mpv:stop'); } catch {}
    try { ipcMain.removeHandler('cj-mpv:cmd'); } catch {}
    try { ipcMain.removeAllListeners('cj-mpv:resize'); } catch {}
    if (player) {
      try { player.destroy(); } catch {}
      player = null;
      initialized = false;
    }
  }

  // Pre-inicializa libmpv en segundo plano al abrir la app para arranque instantáneo en el 1er clic
  setTimeout(() => {
    try {
      if (MpvClass && libmpvPath && !initialized && win && !win.isDestroyed()) {
        ensureInitialized(curWidth, curHeight);
      }
    } catch {}
  }, 180);

  return { destroy };
}

module.exports = { createMpvEngine, resolveLibmpvPath };
