var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
(function (g) {
    'use strict';
    var store = g.localStorage, prefix = 'cj_offline_v1_', anchor = Date.now(), mono = g.performance && g.performance.now ? g.performance.now() : 0;
    function hex(a) { return Array.from(a, function (n) { return ('0' + n.toString(16)).slice(-2); }).join(''); }
    function bytes(s) { if (!/^[0-9a-f]+$/i.test(s) || s.length % 2 || s.length > 4096)
        throw Error('Formato inválido'); return new Uint8Array(s.match(/../g).map(function (x) { return parseInt(x, 16); })); }
    var identity = null, identityPromise = null, transferWork = null;
    function dbOpen() { return new Promise(function (resolve, reject) { if (!g.indexedDB)
        return reject(Error('Almacenamiento seguro no disponible')); var q = g.indexedDB.open('cj_license_device_v2', 1); q.onupgradeneeded = function () { q.result.createObjectStore('keys'); }; q.onsuccess = function () { resolve(q.result); }; q.onerror = function () { reject(q.error); }; }); }
    function readKey(db) { return new Promise(function (resolve, reject) { var q = db.transaction('keys', 'readonly').objectStore('keys').get('device'); q.onsuccess = function () { resolve(q.result); }; q.onerror = function () { reject(q.error); }; }); }
    function saveKey(db, k) { return new Promise(function (resolve, reject) { var t = db.transaction('keys', 'readwrite'); t.objectStore('keys').put(k, 'device'); t.oncomplete = resolve; t.onerror = function () { reject(t.error); }; }); }
    function fallbackDeviceId() {
        var existing = store.getItem(prefix + 'fallback_dev_id');
        if (existing && /^CJ-W-[A-F0-9]{24}$/.test(existing)) return existing;
        var buf = new Uint8Array(12);
        if (g.crypto && typeof g.crypto.getRandomValues === 'function') {
            g.crypto.getRandomValues(buf);
        } else {
            for (var i = 0; i < 12; i++) buf[i] = Math.floor(Math.random() * 256);
        }
        var gen = 'CJ-W-' + hex(buf).slice(0, 24).toUpperCase();
        store.setItem(prefix + 'fallback_dev_id', gen);
        return gen;
    }
    function getIdentity() {
        return __awaiter(this, void 0, void 0, function* () { yield finishTransfer(); if (identity)
            return identity; if (!identityPromise) {
            identityPromise = (function () {
                return __awaiter(this, void 0, void 0, function* () {
                if (!g.crypto || !g.crypto.subtle || !g.indexedDB) {
                    identity = { device: fallbackDeviceId(), keys: null };
                    return identity;
                }
                try {
                    var db = yield dbOpen();
                    try {
                        var k = yield readKey(db);
                        if (!k) {
                            k = yield g.crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign', 'verify']);
                            yield saveKey(db, k);
                        }
                        var pub = yield g.crypto.subtle.exportKey('spki', k.publicKey);
                        var hash = yield g.crypto.subtle.digest('SHA-256', pub);
                        var legacy = 'CJ-W-' + hex(new Uint8Array(hash)).slice(0, 24).toUpperCase();
                        var savedTok = store.getItem(prefix + 'token');
                        var useLegacy = false;
                        if (savedTok) { try { yield verify(savedTok, legacy, now(), g.CJ_LICENSE_PUBLIC); useLegacy = true; } catch (e) {} }
                        var hw = null;
                        identity = { device: hw || legacy, keys: k };
                        return identity;
                    }
                    finally {
                        db.close();
                    }
                } catch (_err) {
                    identity = { device: fallbackDeviceId(), keys: null };
                    return identity;
                } });
            })();
            var pending = identityPromise;
            pending.then(function () { if (identityPromise === pending)
                identityPromise = null; }, function () { if (identityPromise === pending)
                identityPromise = null; });
        } return identityPromise; });
    }
    function proveIdentity() {
        return __awaiter(this, void 0, void 0, function* () {
            var obj = yield getIdentity();
            if (!obj.keys || !g.crypto || !g.crypto.subtle) return obj.device;
            var nonce = g.crypto.getRandomValues(new Uint8Array(32));
            var sig = yield g.crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, obj.keys.privateKey, nonce);
            if (!(yield g.crypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, obj.keys.publicKey, sig, nonce)))
                throw Error('Identidad local no válida');
            return obj.device;
        });
    }
    function id() { return identity ? identity.device : 'No disponible todavía'; }
    function now() { var last = Number(store.getItem(prefix + 'last') || 0), n = Math.max(Math.floor(Date.now() / 1000), last, Math.floor((anchor + (g.performance && g.performance.now ? g.performance.now() - mono : 0)) / 1000)); if (!store.getItem(prefix + 'start'))
        store.setItem(prefix + 'start', String(n)); if (n > last)
        store.setItem(prefix + 'last', String(n)); return n; }
    function derToRaw(b) { if (b[0] !== 48 || b[1] !== b.length - 2 || b.length > 72)
        throw Error('Firma DER inválida'); var p = 2, r = new Uint8Array(64); for (var j = 0; j < 2; j++) {
        if (b[p++] !== 2)
            throw Error('Firma inválida');
        var n = b[p++], v = b.slice(p, p + n);
        p += n;
        if (!n || n > 33 || v.length !== n || v[0] & 128 || n === 33 && v[0] !== 0)
            throw Error('Firma inválida');
        if (n > 1 && v[0] === 0) {
            if (!(v[1] & 128))
                throw Error('Firma inválida');
            v = v.slice(1);
        }
        if (v.length > 32)
            throw Error('Firma inválida');
        r.set(v, j * 32 + 32 - v.length);
    } if (p !== b.length)
        throw Error('Firma inválida'); return r; }
    function verify(token, device, t, keyHex) {
        return __awaiter(this, void 0, void 0, function* () { if (!g.crypto || !g.crypto.subtle)
            throw Error('Verificación criptográfica no disponible en este dispositivo.'); var parts = token.trim().split('.'); if (token.length > 2048 || parts.length !== 3 || parts[0] !== 'CJ1')
            throw Error('Código inválido'); var data = bytes(parts[1]), f = String.fromCharCode.apply(null, data).split('|'); if (f.length !== 6 || f[0] !== 'CJ1' || f[1] !== device || !/^CJ-[AW]-[A-F0-9]{24}$/.test(f[1]) || !/^\d+$/.test(f[2]) || !/^\d+$/.test(f[3]) || !/^([a-f0-9-]{36})$/.test(f[5]))
            throw Error('Licencia inválida o de otro dispositivo'); var i = Number(f[2]), e = Number(f[3]), p = f[4]; if (!Number.isSafeInteger(i) || !Number.isSafeInteger(e) || i <= 0 || i > t + 300 || (e !== 0 && e <= i) || (e !== 0 && e <= t) || !['MENSUAL', 'SEMESTRAL', 'ANUAL', 'PERMANENTE', 'CORTESIA'].includes(p) || (e === 0 && p !== 'PERMANENTE' && p !== 'CORTESIA') || (e !== 0 && p === 'PERMANENTE'))
            throw Error('Vigencia inválida o vencida'); var key = yield g.crypto.subtle.importKey('spki', bytes(keyHex), { name: 'ECDSA', namedCurve: 'P-256' }, false, ['verify']); if (!(yield g.crypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, key, derToRaw(bytes(parts[2])), data)))
            throw Error('Firma inválida'); return { plan: p, expires: e, serial: f[5] }; });
    }
    function left(s) { return Math.floor(s / 86400) + ' d ' + Math.floor(s % 86400 / 3600) + ' h ' + Math.floor(s % 3600 / 60) + ' min'; }
    function status() {
        return __awaiter(this, void 0, void 0, function* () { try {
            var d = yield proveIdentity(), n = now(), fSlot = Number(store.getItem(prefix + 'founder_slot') || 0);
            if (fSlot > 0) {
                var fMax = Number(store.getItem(prefix + 'founder_max') || 0);
                var fTag = fMax > 0 ? ('#' + fSlot + '/' + fMax) : ('#' + fSlot);
                return { allowed: true, hasPaid: true, founderSlot: fSlot, founderMax: fMax, message: '🏆 Cortesía Fundador ' + fTag + ' · Amazon Vega OS · Permanente del reproductor (NO incluye contenido multimedia) · Protegida' };
            }
            var sSku = store.getItem(prefix + 'store_sku') || '';
            if (sSku) {
                var sLbl = sSku === 'cj_family_3' ? 'Plan Familiar (3 TVs)' : (sSku.indexOf('annual') >= 0 ? 'Plan Anual (1 TV)' : 'Licencia Permanente (1 TV)');
                var fCode = store.getItem(prefix + 'family_code') || '';
                var fSlots = store.getItem(prefix + 'family_slots') || '';
                return { allowed: true, hasPaid: true, storeSku: sSku, familyCode: fCode, familySlots: fSlots, message: sLbl + ' · Amazon Appstore' + (fCode && sSku === 'cj_family_3' ? ' · Código Familiar: ' + fCode + (fSlots ? ' (' + fSlots + ')' : '') : '') };
            }
            if (store.getItem(prefix + 'server_verified') === '1' && !store.getItem(prefix + 'remoteRevoked') && !store.getItem(prefix + 'transferred')) {
                return { allowed: true, hasPaid: true, message: 'Licencia oficial · ' + (store.getItem(prefix + 'server_kind') || 'PERMANENTE') + ' · Sin vencimiento' };
            }
            var token = store.getItem(prefix + 'token');
            if (token) {
                var v = yield verify(token, d, n, g.CJ_LICENSE_PUBLIC);
                return { allowed: true, hasPaid: v.plan !== 'CORTESIA', message: 'Licencia oficial · ' + v.plan + ' · ' + (v.expires ? new Date(v.expires * 1000).toLocaleString() + ' · ' + left(v.expires - n) : 'Sin vencimiento') };
            }
            var rem = store.getItem(prefix + 'transferred') ? 0 : Math.max(0, Number(store.getItem(prefix + 'start')) + 15 * 86400 - n);
            return { allowed: rem > 0, message: rem ? 'Prueba local (15 días) · ' + left(rem) : 'Licencia pendiente o finalizada.' };
        }
        catch (e) {
            return { allowed: false, message: e.message || 'Licencia no válida.' };
        } });
    }
    function activate(t) {
        return __awaiter(this, void 0, void 0, function* () { var v = yield verify(t, yield proveIdentity(), now(), g.CJ_LICENSE_PUBLIC); store.setItem(prefix + 'token', t.trim()); store.removeItem(prefix + 'remoteRevoked'); store.removeItem(prefix + 'transferred'); return v; });
    }
    function revokeRemote() { if (Number(store.getItem(prefix + 'founder_slot') || 0) > 0) return false; var had = !!(store.getItem(prefix + 'token') || !store.getItem(prefix + 'remoteRevoked')); store.removeItem(prefix + 'token'); store.setItem(prefix + 'remoteRevoked', '1'); return had; }
    function markTransferredLocal() { var had = !!(store.getItem(prefix + 'token') || !store.getItem(prefix + 'transferred')); store.removeItem(prefix + 'token'); store.setItem(prefix + 'transferred', '1'); store.removeItem(prefix + 'remoteRevoked'); return had; }
    function syncFirstSeen(epoch) { var e = Number(epoch || 0); if (e > 0) { var cur = Number(store.getItem(prefix + 'start') || 0); if (!cur || e < cur) store.setItem(prefix + 'start', String(e)); } }
    var SB_URL = 'https://ggivzmpgefkqvpkezsjo.supabase.co', SB_KEY = 'sb_publishable_jFISaiww7co23DZWfJZ2og_Tqv37OXu', lastRemotePoll = 0, APP_BUILD = 280;
    function rpc(name, body) {
        return fetch(SB_URL + '/rest/v1/rpc/' + name, { method: 'POST', headers: { 'apikey': SB_KEY, 'Authorization': 'Bearer ' + SB_KEY, 'Content-Type': 'application/json', 'Accept': 'application/json' }, body: JSON.stringify(body) })
            .then(function (res) { return res.text().then(function (txt) { if (!res.ok) return { ok: false, status: 'offline', code: res.status }; try { var j = JSON.parse(txt); return { ok: true, raw: j, status: j.status || 'pending', token: (j.license_token || '').trim(), shortCode: j.short_code || '' }; } catch (e) { return { ok: false, status: 'offline' }; } }); })
            .catch(function () { return { ok: false, status: 'offline' }; });
    }
    function applyRemote(r) {
        if (!r || !r.ok) return Promise.resolve('offline');
        if (r.raw && r.raw.first_seen_epoch) syncFirstSeen(r.raw.first_seen_epoch);
        if ((r.status === 'activated' || r.status === 'licensed' || r.status === 'courtesy') && r.token) {
            if (r.token !== store.getItem(prefix + 'token')) {
                return activate(r.token).then(function () { return 'activated'; }, function () { return 'invalid_token'; });
            }
            return Promise.resolve('already_active');
        }
        if (r.status === 'revoked') return Promise.resolve(revokeRemote() ? 'revoked' : 'already_revoked');
        if (r.status === 'transferred') return Promise.resolve(markTransferredLocal() ? 'transferred' : 'already_transferred');
        return Promise.resolve(r.status || 'pending');
    }
    function checkFounder(d) {
        return rpc('cj_device_founder_check', { p_device_id: d, p_product: 'cj_xplayer', p_platform: 'amazon_vega' })
            .then(function (fc) {
                if (fc && fc.ok && fc.raw && fc.raw.is_founder && Number(fc.raw.founder_slot || 0) > 0) {
                    var slot = Number(fc.raw.founder_slot), fMax = Number(fc.raw.founder_max || 0), prevF = Number(store.getItem(prefix + 'founder_slot') || 0);
                    store.setItem(prefix + 'founder_slot', String(slot));
                    if (fMax > 0) store.setItem(prefix + 'founder_max', String(fMax));
                    store.removeItem(prefix + 'remoteRevoked');
                    store.removeItem(prefix + 'transferred');
                    return { ok: true, status: 'founder_permanent', founderSlot: slot, founderMax: fMax, outcome: prevF !== slot ? 'activated' : 'already_active' };
                }
                return null;
            }).catch(function () { return null; });
    }
    function fetchFounderStatus() {
        return rpc('cj_founder_status', { p_platform: 'amazon_vega', p_source: 'app' })
            .then(function (r) {
                if (r && r.ok && r.raw) {
                    return {
                        online: true,
                        active: !!r.raw.active,
                        remaining: Number(r.raw.remaining || 0),
                        maxSlots: Number(r.raw.max_slots || 10),
                        systemLabel: String(r.raw.system_label || 'Amazon Vega OS')
                    };
                }
                return { online: false, active: false, remaining: 0, maxSlots: 10, systemLabel: 'Amazon Vega OS' };
            }).catch(function () { return { online: false, active: false, remaining: 0, maxSlots: 10, systemLabel: 'Amazon Vega OS' }; });
    }
    function claimFounderDirect() {
        return proveIdentity().then(function (d) {
            return rpc('cj_founder_claim_direct', {
                p_device_id: d,
                p_short_code: shortCode(),
                p_product: 'cj_xplayer',
                p_platform: 'amazon_vega',
                p_model: 'Fire TV (Vega OS)',
                p_app_version: 'v.1 (' + APP_BUILD + ')'
            }).then(function (r) {
                var raw = (r && r.raw) || { ok: false, error: 'Sin conexión.' };
                if (raw.ok && Number(raw.founder_slot || 0) > 0) {
                    store.setItem(prefix + 'founder_slot', String(raw.founder_slot));
                    if (Number(raw.max_slots || 0) > 0) store.setItem(prefix + 'founder_max', String(raw.max_slots));
                    store.removeItem(prefix + 'remoteRevoked');
                    store.removeItem(prefix + 'transferred');
                }
                return raw;
            });
        }).catch(function () { return { ok: false, error: 'Sin conexión a Internet.' }; });
    }
    function requestActivation() {
        // Amazon Vega OS Store compliance: never send unsolicited pending activation requests automatically.
        return pollActivation(true);
    }
    function pollActivation(force) {
        var t = Date.now();
        if (!force && t - lastRemotePoll < 45000) return Promise.resolve({ ok: true, status: 'skipped', outcome: 'skipped' });
        lastRemotePoll = t;
        return proveIdentity().then(function (d) {
            var sc = shortCode();
            return checkFounder(d).then(function (fr) {
                if (fr) return fr;
                return rpc('cj_device_heartbeat', { p_device_id: d, p_short_code: sc, p_product: 'cj_xplayer', p_platform: 'amazon_vega', p_device_model: 'Fire TV (Vega OS)', p_app_version: 'v.1 (' + APP_BUILD + ')' })
                    .then(function (hb) {
                        if (hb.ok && (hb.status === 'licensed' || hb.status === 'courtesy' || hb.status === 'revoked' || hb.status === 'transferred')) {
                            return applyRemote(hb).then(function (o) { hb.outcome = o; return hb; });
                        }
                        if (hb.ok && hb.raw && hb.raw.first_seen_epoch) syncFirstSeen(hb.raw.first_seen_epoch);
                        return rpc('cj_act_poll', { p_device_id: d, p_product: 'cj_xplayer' })
                            .then(function (r) { return applyRemote(r).then(function (o) { r.outcome = o; return r; }); });
                    });
            });
        }).catch(function () { return { ok: false, status: 'offline', outcome: 'offline' }; });
    }
    function startGuidedTransfer() {
        return proveIdentity().then(function (d) {
            var sc = shortCode();
            return rpc('cj_transfer_start', { p_old_device_id: d, p_old_short_code: sc, p_product: 'cj_xplayer', p_receipt: 'CJTR|' + sc + '|' + d, p_platform: 'amazon_vega', p_device_model: 'Fire TV (Vega OS)' })
                .then(function (r) { if (r.ok && r.raw && r.raw.transfer_code) { markTransferredLocal(); return { ok: true, transferCode: r.raw.transfer_code }; } return { ok: false }; });
        });
    }
    function claimGuidedTransfer(code) {
        return proveIdentity().then(function (d) {
            var sc = shortCode();
            return rpc('cj_transfer_claim', { p_transfer_code: String(code || '').replace(/[^0-9]/g, ''), p_new_device_id: d, p_new_short_code: sc, p_product: 'cj_xplayer', p_platform: 'amazon_vega', p_device_model: 'Fire TV (Vega OS)' })
                .then(function (r) { if (r.ok && r.raw && r.raw.status === 'approved' && r.raw.license_token) { return activate(r.raw.license_token).then(function () { return r; }); } return r; });
        });
    }
    function pollGuidedTransfer() {
        return proveIdentity().then(function (d) {
            return rpc('cj_transfer_poll', { p_new_device_id: d, p_product: 'cj_xplayer' })
                .then(function (r) { if (r.ok && r.status === 'approved' && r.token) { return activate(r.token).then(function () { return r; }); } return r; });
        });
    }
    function checkUpdate() {
        // Amazon Appstore manages updates directly; never prompt external downloads.
        return Promise.resolve({ available: false });
    }
    function whatsappRequest() {
        return '';
    }
    function finishTransfer() {
        return __awaiter(this, void 0, void 0, function* () { if (!store.getItem(prefix + 'pendingTransfer'))
            return; if (transferWork)
            return transferWork; transferWork = (function () {
            return __awaiter(this, void 0, void 0, function* () { var db = yield dbOpen(); try {
                yield new Promise(function (resolve, reject) { var t = db.transaction('keys', 'readwrite'); t.objectStore('keys').delete('device'); t.oncomplete = resolve; t.onerror = function () { reject(t.error); }; t.onabort = function () { reject(t.error || Error('No se pudo desactivar')); }; });
                identity = null;
                identityPromise = null;
                store.removeItem(prefix + 'token');
                store.setItem(prefix + 'transferred', '1');
                store.removeItem(prefix + 'pendingTransfer');
            }
            finally {
                db.close();
            } });
        })(); try {
            yield transferWork;
        }
        finally {
            transferWork = null;
        } });
    }
    function rawToDer(raw) { var a = Array.from(raw); if (a.length !== 64)
        throw Error('Firma inválida'); function integer(v) { while (v.length > 1 && v[0] === 0)
        v.shift(); if (v[0] & 128)
        v.unshift(0); return [2, v.length].concat(v); } var r = integer(a.slice(0, 32)).concat(integer(a.slice(32))); return new Uint8Array([48, r.length].concat(r)); }
    function uuid() { var a = g.crypto.getRandomValues(new Uint8Array(16)); a[6] = (a[6] & 15) | 64; a[8] = (a[8] & 63) | 128; var h = hex(a); return h.slice(0, 8) + '-' + h.slice(8, 12) + '-' + h.slice(12, 16) + '-' + h.slice(16, 20) + '-' + h.slice(20); }
    function transfer() {
        return __awaiter(this, void 0, void 0, function* () { yield finishTransfer(); var token = store.getItem(prefix + 'token'); if (!token)
            throw Error('No hay licencia activa'); var obj = yield getIdentity(); yield verify(token, obj.device, now(), g.CJ_LICENSE_PUBLIC); var pub = yield g.crypto.subtle.exportKey('spki', obj.keys.publicKey), txt = 'CJT1|' + token + '|' + hex(new Uint8Array(pub)) + '|' + uuid(), data = new Uint8Array(Array.from(txt, function (x) { return x.charCodeAt(0); })), sig = yield g.crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, obj.keys.privateKey, data), receipt = 'CJT1.' + hex(data) + '.' + hex(rawToDer(new Uint8Array(sig))); store.setItem(prefix + 'receipt', receipt); store.setItem(prefix + 'pendingTransfer', '1'); yield finishTransfer(); return receipt; });
    }
    function receipt() {
        return __awaiter(this, void 0, void 0, function* () { yield finishTransfer(); return store.getItem(prefix + 'receipt') || ''; });
    }
    function shortCode() { var d = id(); if (!d || d.indexOf('CJ-') !== 0)
        return '--------'; var h = 2166136261 >>> 0; for (var i = 0; i < d.length; i++) {
        h ^= d.charCodeAt(i);
        h = Math.imul(h, 16777619) >>> 0;
    } return String(h % 100000000).padStart(8, '0'); }
    function syncStorePurchase(sku, receiptId, userId) {
        return proveIdentity().then(function (d) {
            var sc = shortCode();
            var cleanSku = String(sku || '').trim().toLowerCase();
            var cleanRid = String(receiptId || '').trim();
            if (!cleanSku || !cleanRid) return { ok: false };
            store.setItem(prefix + 'store_sku', cleanSku);
            store.setItem(prefix + 'store_receipt', cleanRid);
            store.removeItem(prefix + 'remoteRevoked');
            store.removeItem(prefix + 'transferred');
            return rpc('cj_store_purchase_sync', {
                p_store_channel: 'amazon_vega',
                p_sku: cleanSku,
                p_receipt_id: cleanRid,
                p_store_user_id: String(userId || ''),
                p_device_id: d,
                p_short_code: sc,
                p_platform: 'amazon_vega',
                p_device_model: 'Fire TV (Vega OS)',
                p_app_version: 'v.1 (' + APP_BUILD + ')',
                p_product: 'cj_xplayer'
            }).then(function (r) {
                if (r && r.ok && r.raw && r.raw.ok && r.raw.family_code) {
                    store.setItem(prefix + 'family_code', String(r.raw.family_code));
                    store.setItem(prefix + 'family_slots', String(r.raw.used_devices || 1) + '/' + String(r.raw.max_devices || 1));
                }
                return r && r.raw ? r.raw : { ok: true };
            });
        }).catch(function () { return { ok: false }; });
    }
    function claimFamilyCode(code, replaceOldest) {
        var clean = String(code || '').replace(/[^0-9]/g, '');
        if (clean.length !== 6) return Promise.resolve({ ok: false, message: 'Ingresa el código familiar de 6 dígitos.' });
        return proveIdentity().then(function (d) {
            return rpc('cj_store_family_claim', {
                p_family_code: clean,
                p_device_id: d,
                p_short_code: shortCode(),
                p_platform: 'amazon_vega',
                p_device_model: 'Fire TV (Vega OS)',
                p_replace_oldest: !!replaceOldest,
                p_product: 'cj_xplayer'
            }).then(function (r) {
                var raw = (r && r.raw) || { ok: false, message: 'Sin conexión.' };
                if (raw.ok) {
                    store.setItem(prefix + 'server_verified', '1');
                    store.setItem(prefix + 'server_kind', raw.plan_kind === 'FAMILY_3' ? 'FAMILIAR 3 TVs' : (raw.plan_kind || 'OFICIAL'));
                    store.removeItem(prefix + 'remoteRevoked');
                    store.removeItem(prefix + 'transferred');
                }
                return raw;
            });
        }).catch(function () { return { ok: false, message: 'Sin conexión a Internet.' }; });
    }
    function whatsapp() { return ''; }
    g.CJLicense = { id: id, shortCode: shortCode, ready: getIdentity, status: status, activate: activate, revokeRemote: revokeRemote, markTransferredLocal: markTransferredLocal, requestActivation: requestActivation, pollActivation: pollActivation, fetchFounderStatus: fetchFounderStatus, claimFounderDirect: claimFounderDirect, startGuidedTransfer: startGuidedTransfer, claimGuidedTransfer: claimGuidedTransfer, pollGuidedTransfer: pollGuidedTransfer, syncStorePurchase: syncStorePurchase, claimFamilyCode: claimFamilyCode, checkUpdate: checkUpdate, whatsappRequest: whatsappRequest, verify: verify, whatsapp: whatsapp, transfer: transfer, receipt: receipt, platform: 'amazon_vega', appBuild: APP_BUILD };
})(typeof window !== 'undefined' ? window : globalThis);
