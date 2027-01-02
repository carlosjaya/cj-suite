const SUPABASE_URL = 'https://ggivzmpgefkqvpkezsjo.supabase.co';
const SUPABASE_KEY = 'sb_publishable_jFISaiww7co23DZWfJZ2og_Tqv37OXu';

const PAUSED_CODE = 149;
const RELEASE_VERSIONS = { android: 278, windows: 248, macos: 244, tv: 1078 };

export async function onRequestGet(context) {
  let androidCode = PAUSED_CODE;
  let desktopCode = PAUSED_CODE;
  let winCode = PAUSED_CODE;
  let macCode = PAUSED_CODE;
  let tvCode = PAUSED_CODE;
  let updatedAt = new Date().toISOString();
  let otaFlags = { android: false, windows: false, macos: false, lg: false, samsung: false };
  let testDeviceMatched = false;

  const url = new URL(context.request.url);
  const reqDev = String(url.searchParams.get('d') || '').trim().toUpperCase();
  const reqCode = String(url.searchParams.get('c') || '').replace(/[^0-9]/g, '').trim();

  try {
    const resp = await fetch(`${SUPABASE_URL}/rest/v1/rpc/get_active_pricing`, {
      method: 'POST',
      headers: {
        apikey: SUPABASE_KEY,
        Authorization: `Bearer ${SUPABASE_KEY}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ p_product: 'cj_xplayer' }),
    });
    if (resp.ok) {
      const data = await resp.json();
      const cat = (data && data.platform_catalog) || {};
      const vers = (data && data.ota_versions) || {};
      if (data && data.updated_at) updatedAt = String(data.updated_at);

      const rawTestTargets = String((data && data.ota_test_device_id) || '')
        .split(/[\s,;]+/)
        .map((x) => x.trim().toUpperCase())
        .filter((x) => x && x !== 'NULL');
      if (rawTestTargets.length && ((reqDev && rawTestTargets.includes(reqDev)) || (reqCode && rawTestTargets.includes(reqCode)))) {
        testDeviceMatched = true;
      }

      const andOn = Boolean(cat.android && cat.android.ota_enabled);
      const winOn = Boolean(cat.windows && cat.windows.ota_enabled);
      const macOn = Boolean(cat.macos && cat.macos.ota_enabled);
      const lgOn = Boolean(cat.lg && cat.lg.ota_enabled);
      const samOn = Boolean(cat.samsung && cat.samsung.ota_enabled);

      otaFlags = { android: andOn, windows: winOn, macos: macOn, lg: lgOn, samsung: samOn };
      if (andOn || testDeviceMatched) androidCode = Math.max(Number(vers.android) || PAUSED_CODE, RELEASE_VERSIONS.android);
      if (winOn || testDeviceMatched) winCode = Math.max(Number(vers.windows) || PAUSED_CODE, RELEASE_VERSIONS.windows);
      if (macOn || testDeviceMatched) macCode = Math.max(Number(vers.macos) || PAUSED_CODE, RELEASE_VERSIONS.macos);
      if (winOn || macOn || testDeviceMatched) desktopCode = Math.max(winCode, macCode);
      if (lgOn || samOn || testDeviceMatched) tvCode = Math.max(Number(vers.tv) || PAUSED_CODE, RELEASE_VERSIONS.tv);
    }
  } catch (_) {}

  const payload = {
    version: 'v.1',
    updated_at: updatedAt,
    android_version_code: androidCode,
    desktop_build_code: desktopCode,
    win_build_code: winCode,
    mac_build_code: macCode,
    tv_build_code: tvCode,
    ota_flags: otaFlags,
    ota_test_device_matched: testDeviceMatched,
    relay_ws_url: '',
    relay_ws_proto: 'phoenix',
    apk_url: 'https://cj-suite.pages.dev/CJ_XPlayer_v1.apk',
    win_url: 'https://github.com/carlosjaya/cj-suite/releases/download/v1.0.0/CJ_XPlayer_Windows_v1_Setup.exe',
    mac_arm_url: 'https://github.com/carlosjaya/cj-suite/releases/download/v1.0.0/CJ_XPlayer_macOS_AppleSilicon_v1.dmg',
    mac_intel_url: 'https://github.com/carlosjaya/cj-suite/releases/download/v1.0.0/CJ_XPlayer_macOS_Intel_v1.dmg',
    descargas_url: 'https://cj-suite.pages.dev/descargas/',
    changelog: 'CJ XPlayer (Android 278 / Windows 248 / TV 1078): reproductor estilo cine unificado sin layouts duplicados, boton dorado Reproducir arriba de la sinopsis en Peliculas y Series y control remoto fluido.',
  };

  return new Response(JSON.stringify(payload, null, 2), {
    status: 200,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store, no-cache, must-revalidate, max-age=0',
      'Access-Control-Allow-Origin': '*',
    },
  });
}
