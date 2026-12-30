(function (global) {
  'use strict';
  var video = null, hlsEngine = null, timer = null, mode = 'contain', liveSource = false;

  function layout() {
    if (!video) return;
    var pEl = document.getElementById('player');
    if (pEl && pEl.classList.contains('cj-live-split')) {
      video.style.width = '100%';
      video.style.height = '100%';
      video.style.left = '0';
      video.style.top = '0';
      return;
    }
    var w = window.innerWidth, h = window.innerHeight;
    var vw = video.videoWidth, vh = video.videoHeight;
    var x = w, y = h;
    if (vw && vh && mode !== 'stretch') {
      var scale = mode === 'cover' ? Math.max(w / vw, h / vh) : Math.min(w / vw, h / vh);
      x = Math.round(vw * scale);
      y = Math.round(vh * scale);
    }
    video.style.width = x + 'px';
    video.style.height = y + 'px';
    video.style.left = Math.round((w - x) / 2) + 'px';
    video.style.top = Math.round((h - y) / 2) + 'px';
  }

  function picture(m) {
    mode = m;
    layout();
  }
  window.addEventListener('resize', layout);

  function syncTrackButtons() {
    try {
      var ab = document.getElementById('audio');
      var sb = document.getElementById('subtitles');
      var aList = tracks('audio');
      var sList = tracks('text');
      if (ab) ab.style.display = aList.length >= 2 ? '' : 'none';
      if (sb) sb.style.display = sList.length >= 1 ? '' : 'none';
    } catch (_) {}
  }

  function stop() {
    clearTimeout(timer);
    timer = null;
    if (hlsEngine) {
      try { hlsEngine.destroy(); } catch (_) {}
      hlsEngine = null;
    }
    if (video) {
      var v = video;
      video = null;
      v.onloadedmetadata = v.onresize = v.onerror = v.onplaying = v.oncanplay = v.onwaiting = v.ontimeupdate = v.onended = v.onpause = null;
      try { v.pause(); } catch (_) {}
      while (v.firstChild) v.removeChild(v.firstChild);
      v.removeAttribute('src');
      try { v.load(); } catch (_) {}
      if (v.parentNode) v.parentNode.removeChild(v);
    }
    syncTrackButtons();
  }

  function pickPreferredAudio(list) {
    if (!list || !list.length) return -1;
    if (global.CJI18n && typeof global.CJI18n.pickPreferredAudioIndex === 'function') {
      var idx = global.CJI18n.pickPreferredAudioIndex(list, function (t) {
        return (t.lang || t.language || '') + ' ' + (t.name || t.label || '');
      });
      if (idx >= 0) return idx;
    }
    for (var i = 0; i < list.length; i++) {
      var s = ((list[i].lang || list[i].language || '') + ' ' + (list[i].name || list[i].label || ''));
      if (/es|spa|lat/i.test(s)) return i;
    }
    return 0;
  }

  function start(url, hls, status, fail, isLive) {
    stop();
    liveSource = !!isLive;
    var v = document.createElement('video');
    video = v;
    v.autoplay = true;
    v.muted = false;
    v.volume = 1;
    v.preload = 'auto';
    v.setAttribute('playsinline', '');
    var mediaEl = document.getElementById('media');
    if (mediaEl) mediaEl.appendChild(v);

    var failed = false, started = false, waitMs = isLive ? 10000 : 24000;
    function error(msg) {
      if (video !== v || failed) return;
      failed = true;
      clearTimeout(timer);
      var code = v.error && v.error.code;
      fail(
        msg ||
          (code === 2
            ? 'Error de red o servidor.'
            : code === 3
            ? 'Error de decodificación.'
            : code === 4
            ? 'Fuente o formato no compatible.'
            : 'Tiempo de espera o fallo multimedia.')
      );
    }
    function armWatchdog(ms) {
      clearTimeout(timer);
      timer = setTimeout(function () { error(); }, ms);
    }

    v.onloadedmetadata = function () {
      layout();
      try {
        if (v.audioTracks && v.audioTracks.length) {
          var pref = pickPreferredAudio(v.audioTracks);
          if (pref >= 0) {
            for (var aj = 0; aj < v.audioTracks.length; aj++) {
              v.audioTracks[aj].enabled = aj === pref;
            }
          }
        }
      } catch (_) {}
      syncTrackButtons();
    };
    v.onresize = layout;
    v.onerror = function () { error(); };
    v.onended = function () {
      if (video !== v) return;
      clearTimeout(timer);
      if (isLive) { error('Señal finalizada.'); return; }
      status('La transmisión finalizó.');
    };
    v.onpause = function () { clearTimeout(timer); };
    v.onwaiting = function () {
      if (video === v) {
        status('Cargando…');
        armWatchdog(waitMs);
      }
    };
    v.oncanplay = v.onplaying = function () {
      if (video === v) {
        started = true;
        clearTimeout(timer);
        layout();
        syncTrackButtons();
        status('');
      }
    };
    v.ontimeupdate = function () {
      if (video === v && started && !v.paused) clearTimeout(timer);
    };

    layout();
    syncTrackButtons();
    try {
      if (v.textTracks && typeof v.textTracks.addEventListener === 'function') {
        v.textTracks.addEventListener('addtrack', syncTrackButtons);
        v.textTracks.addEventListener('removetrack', syncTrackButtons);
      }
      if (v.audioTracks && typeof v.audioTracks.addEventListener === 'function') {
        v.audioTracks.addEventListener('addtrack', syncTrackButtons);
        v.audioTracks.addEventListener('removetrack', syncTrackButtons);
      }
    } catch (_) {}

    var wantHls = !!hls || /\.m3u8(?:[?#]|$)/i.test(url);
    function playNow() {
      if (video !== v) return;
      try {
        var p = v.play();
        if (p && p.catch) {
          p.catch(function (err) {
            if (err && err.name === 'AbortError') return;
            if (err && err.name === 'NotAllowedError') {
              clearTimeout(timer);
              status('Pulsa OK / Play para iniciar.');
              return;
            }
            error();
          });
        }
      } catch (_) {
        error();
      }
    }

    if (wantHls && global.Hls && global.Hls.isSupported()) {
      var h = new global.Hls({
        progressive: true,
        maxBufferLength: 14,
        maxMaxBufferLength: 28,
        backBufferLength: 16,
        maxBufferSize: 32 * 1000 * 1000,
        maxBufferHole: 0.5,
        enableWorker: false,
        startFragPrefetch: true,
        lowLatencyMode: false,
        liveSyncDurationCount: 3,
        liveMaxLatencyDurationCount: 8,
        manifestLoadingTimeOut: 8000,
        manifestLoadingMaxRetry: 2,
        levelLoadingTimeOut: 8000,
        levelLoadingMaxRetry: 2,
        fragLoadingTimeOut: 12000,
        fragLoadingMaxRetry: 4
      });
      hlsEngine = h;
      h.on(global.Hls.Events.ERROR, function (_, data) {
        if (data && data.fatal) error();
      });
      h.on(global.Hls.Events.MANIFEST_PARSED, function () {
        if (h.audioTracks && h.audioTracks.length && h.audioTrack < 0) {
          h.audioTrack = Math.max(0, pickPreferredAudio(h.audioTracks));
        }
        syncTrackButtons();
        playNow();
      });
      h.on(global.Hls.Events.AUDIO_TRACKS_UPDATED, syncTrackButtons);
      h.on(global.Hls.Events.SUBTITLE_TRACKS_UPDATED, syncTrackButtons);
      h.loadSource(url);
      h.attachMedia(v);
    } else if (wantHls && v.canPlayType && v.canPlayType('application/vnd.apple.mpegurl')) {
      v.src = url;
      playNow();
    } else if (isLive && /\.ts(?:[?#]|$)/i.test(url)) {
      var s2 = document.createElement('source');
      s2.src = url;
      s2.type = 'video/mp2t';
      v.appendChild(s2);
      v.load();
      playNow();
    } else {
      v.src = url;
      playNow();
    }

    armWatchdog(waitMs);
  }

  function toggle() {
    if (!video) return;
    if (video.paused) {
      var p = video.play();
      if (p && p.catch) p.catch(function () {});
    } else {
      video.pause();
    }
  }

  function setPlaying(want) {
    if (!video) return false;
    if (!want) { video.pause(); return true; }
    if (!video.paused) return true;
    try {
      var r = video.play();
      if (r && r.catch) r.catch(function () {});
      return true;
    } catch (_) {
      return false;
    }
  }

  function volumeDelta(d) {
    if (!video) return false;
    try {
      video.muted = false;
      video.volume = Math.max(0, Math.min(1, video.volume + d));
      return true;
    } catch (_) {
      return false;
    }
  }

  function setMuted(m) {
    if (!video) return false;
    try {
      if (!m && video.volume <= 0) video.volume = 1;
      video.muted = !!m;
      return true;
    } catch (_) {
      return false;
    }
  }

  function toggleMute() {
    var next = video ? !video.muted : true;
    return setMuted(next);
  }

  function tracks(kind) {
    var out = [];
    if (hlsEngine) {
      var hList = kind === 'audio' ? hlsEngine.audioTracks : hlsEngine.subtitleTracks;
      if (hList && hList.length) {
        var cur = kind === 'audio' ? hlsEngine.audioTrack : hlsEngine.subtitleTrack;
        for (var i = 0; i < hList.length; i++) {
          var ht = hList[i];
          out.push({
            id: i,
            label: ht.name || '',
            language: ht.lang || '',
            selected: i === cur
          });
        }
        return out;
      }
    }
    var a = video && (kind === 'audio' ? video.audioTracks : video.textTracks);
    if (a) {
      for (var j = 0; j < a.length; j++) {
        var t = a[j];
        if (kind === 'text' && t.kind && t.kind !== 'subtitles' && t.kind !== 'captions') continue;
        out.push({
          id: j,
          label: t.label || '',
          language: t.language || '',
          selected: kind === 'audio' ? !!t.enabled : t.mode === 'showing'
        });
      }
    }
    return out;
  }

  function select(kind, id) {
    if (hlsEngine) {
      var hList = kind === 'audio' ? hlsEngine.audioTracks : hlsEngine.subtitleTracks;
      if (hList && hList.length) {
        if (kind === 'audio') {
          if (id < 0 || id >= hList.length) throw Error('Invalid track');
          hlsEngine.audioTrack = id;
        } else {
          hlsEngine.subtitleDisplay = id >= 0;
          hlsEngine.subtitleTrack = id;
        }
        syncTrackButtons();
        return;
      }
    }
    if (!video) throw Error('No media');
    var a = kind === 'audio' ? video.audioTracks : video.textTracks;
    if (!a || id >= a.length || (kind === 'audio' && id < 0)) {
      if (kind === 'text' && id < 0 && a) {
        for (var k = 0; k < a.length; k++) a[k].mode = 'disabled';
        syncTrackButtons();
        return;
      }
      throw Error('No tracks');
    }
    for (var i = 0; i < a.length; i++) {
      if (kind === 'audio') a[i].enabled = i === id;
      else a[i].mode = i === id ? 'showing' : 'disabled';
    }
    syncTrackButtons();
  }

  function seekable() {
    try {
      return !!video && !liveSource && isFinite(video.duration) && video.duration > 0 && !!video.seekable && video.seekable.length > 0;
    } catch (_) {
      return false;
    }
  }

  function position() { return video && isFinite(video.currentTime) ? video.currentTime : 0; }
  function duration() { return video && isFinite(video.duration) ? video.duration : 0; }

  function seekAbsolute(t) {
    if (!seekable() || typeof t !== 'number' || !isFinite(t)) return false;
    try {
      var r = video.seekable, best = null, diff = Infinity;
      for (var i = 0; i < r.length; i++) {
        var a = r.start(i), b = Math.min(r.end(i), duration());
        if (!isFinite(a) || !isFinite(b) || b <= a) continue;
        var target = Math.max(a, Math.min(Math.max(a, b - 0.05), t));
        var d = Math.abs(target - t);
        if (d < diff) { diff = d; best = target; }
      }
      if (best === null) return false;
      video.currentTime = best;
      return true;
    } catch (_) {
      return false;
    }
  }

  function seek(delta) { return seekAbsolute(position() + delta); }
  function isPlaying() { return !!video && !video.paused && !video.ended && video.readyState >= 2; }

  global.TVPlayer = {
    seekable: seekable,
    isPlaying: isPlaying,
    position: position,
    duration: duration,
    seekAbsolute: seekAbsolute,
    start: start,
    stop: stop,
    toggle: toggle,
    setPlaying: setPlaying,
    volumeDelta: volumeDelta,
    toggleMute: toggleMute,
    setMuted: setMuted,
    tracks: tracks,
    select: select,
    seek: seek,
    picture: picture,
    layout: layout,
    syncTrackButtons: syncTrackButtons
  };
})(this);
