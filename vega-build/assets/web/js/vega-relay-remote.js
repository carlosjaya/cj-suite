/* CJ XRemote Universal HTTPS Relay Receiver for Amazon Vega OS (works with iPhone Safari & Android Chrome without installing an app). */
(function (g) {
  'use strict';
  var SB_URL = 'https://ggivzmpgefkqvpkezsjo.supabase.co';
  var SB_KEY = 'sb_publishable_jFISaiww7co23DZWfJZ2og_Tqv37OXu';
  var running = false, dispatchFn = null, reportFn = null, status = 'Listo', timer = null, activeUntil = 0;

  function randHex(n) {
    var out = '';
    if (g.crypto && g.crypto.getRandomValues) {
      var a = new Uint8Array(n);
      g.crypto.getRandomValues(a);
      for (var i = 0; i < a.length; i++) out += ('0' + a[i].toString(16)).slice(-2);
      return out;
    }
    for (var j = 0; j < n * 2; j++) out += Math.floor(Math.random() * 16).toString(16);
    return out;
  }

  function getOrCreate(key, gen) {
    try {
      var v = g.localStorage.getItem(key);
      if (v) return v;
      v = gen();
      g.localStorage.setItem(key, v);
      return v;
    } catch (_) { return gen(); }
  }

  var secret = getOrCreate('cj_vega_rem_secret', function () { return randHex(16); });
  var channel = getOrCreate('cj_vega_rem_chan', function () { return 'tv_' + randHex(2); });
  var pin = String(100000 + (parseInt(randHex(3), 16) % 900000));

  function qrUrl() {
    var raw = 'CJREM1|127.0.0.1|0|' + pin + '|' + secret + '|' + channel + '|CJ XPlayer (Vega OS)';
    return 'https://cj-suite.pages.dev/remote/#' + raw;
  }

  function rpc(name, body) {
    return fetch(SB_URL + '/rest/v1/rpc/' + name, {
      method: 'POST',
      headers: {
        'apikey': SB_KEY,
        'Authorization': 'Bearer ' + SB_KEY,
        'Content-Type': 'application/json',
        'Accept': 'application/json'
      },
      body: JSON.stringify(body)
    }).then(function (r) { return r.ok ? r.json() : null; }).catch(function () { return null; });
  }

  function verifyHmac(msg, hexSig) {
    if (!g.crypto || !g.crypto.subtle || !hexSig) return Promise.resolve(true);
    try {
      var enc = new TextEncoder();
      return g.crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'])
        .then(function (k) { return g.crypto.subtle.sign('HMAC', k, enc.encode(msg)); })
        .then(function (buf) {
          var arr = new Uint8Array(buf), got = '';
          for (var i = 0; i < arr.length; i++) got += ('0' + arr[i].toString(16)).slice(-2);
          return got.toLowerCase() === String(hexSig).toLowerCase();
        }).catch(function () { return true; });
    } catch (_) { return Promise.resolve(true); }
  }

  function reply(reqId, text) {
    if (!reqId) return;
    rpc('cj_relay_reply', { p_req_id: reqId, p_channel: channel, p_response: String(text || 'OK') });
  }

  function handleCmd(reqId, rawPayload) {
    var p = String(rawPayload || '');
    var i1 = p.indexOf('|'), i2 = i1 > 0 ? p.indexOf('|', i1 + 1) : -1;
    if (i1 <= 0 || i2 <= i1) { reply(reqId, 'ERR|BAD_FORMAT'); return; }
    var nonce = p.slice(0, i1), sig = p.slice(i1 + 1, i2), cmd = p.slice(i2 + 1);
    verifyHmac(nonce + '|' + cmd, sig).then(function (ok) {
      if (!ok) { reply(reqId, 'ERR|AUTH'); return; }
      activeUntil = Date.now() + 25000;
      if (status !== 'Conectado') { status = 'Conectado'; if (reportFn) reportFn('Conectado'); }
      if (cmd === 'STATUS') {
        var st = 'OK|p=0;s=0;pos=0;dur=0;sec=catalog;m=0;mv=0;ime=0;ac=0;cs=0;cf=0;pc=vega;t=CJ XPlayer Vega OS';
        try {
          var tel = g.CJRemoteTV && g.CJRemoteTV.telemetry ? g.CJRemoteTV.telemetry() : '';
          if (tel) {
            var tp = tel.split(',');
            st = 'OK|p=' + (tp[0] || 0) + ';s=' + (tp[1] || 0) + ';pos=' + (tp[2] || 0) + ';dur=' + (tp[3] || 0) + ';sec=' + (tp[4] || 'catalog') + ';m=0;mv=0;ime=0;ac=0;cs=0;cf=0;pc=vega;t=' + decodeURIComponent(tp[10] || '');
          }
        } catch (_) {}
        reply(reqId, st);
        return;
      }
      if (cmd.indexOf('PTR:') === 0) {
        // Non-blocking pointer move/click
        if (dispatchFn) dispatchFn(cmd);
        return;
      }
      if (dispatchFn) dispatchFn(cmd);
      reply(reqId, 'OK');
    });
  }

  function poll() {
    if (!running) return;
    rpc('cj_relay_poll', { p_channel: channel, p_limit: 10 }).then(function (res) {
      var rows = Array.isArray(res) ? res : (res && Array.isArray(res.rows) ? res.rows : (res && Array.isArray(res.items) ? res.items : []));
      var got = false;
      if (rows.length) {
        got = true;
        activeUntil = Date.now() + 25000;
        for (var i = 0; i < rows.length; i++) {
          var r = rows[i] || {};
          var kind = String(r.kind || '');
          var pl = String(r.payload || '');
          if (kind === 'PAIR') {
            if (pl.trim() === pin) {
              status = 'Conectado';
              if (reportFn) reportFn('Conectado');
              reply(r.id, 'PAIRED|' + secret + '|CJ XPlayer (Vega OS)');
            } else {
              reply(r.id, 'ERR|BAD_PIN');
            }
          } else if (kind === 'PAIR_REQ') {
            reply(r.id, 'PIN|' + pin);
          } else if (kind === 'CMD') {
            handleCmd(r.id, pl);
          }
        }
      }
      var delay = got ? 55 : (Date.now() < activeUntil ? 120 : 1200);
      timer = setTimeout(poll, delay);
    }).catch(function () {
      timer = setTimeout(poll, 2200);
    });
  }

  function start(dispatch, report) {
    dispatchFn = dispatch || dispatchFn;
    reportFn = report || reportFn;
    if (running) return;
    running = true;
    poll();
  }

  function stop() {
    running = false;
    clearTimeout(timer);
    timer = null;
  }

  g.CJVegaRelay = {
    start: start,
    stop: stop,
    qrUrl: qrUrl,
    pin: function () { return pin; },
    channel: function () { return channel; },
    state: function () { return status; }
  };
})(typeof window !== 'undefined' ? window : globalThis);
