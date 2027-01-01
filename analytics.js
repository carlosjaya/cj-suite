(function(){
  if (window.__cjAnalyticsInit) return;
  window.__cjAnalyticsInit = true;
  const SB = 'https://ggivzmpgefkqvpkezsjo.supabase.co/rest/v1/rpc/cj_web_track';
  const KEY = 'sb_publishable_jFISaiww7co23DZWfJZ2og_Tqv37OXu';

  function getSid(){
    try {
      let s = sessionStorage.getItem('cj_web_sid');
      if (!s) {
        s = 's_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 9);
        sessionStorage.setItem('cj_web_sid', s);
      }
      return s;
    } catch (_) {
      return 's_' + Math.random().toString(36).slice(2, 10);
    }
  }

  function getDeviceType(){
    const ua = navigator.userAgent || '';
    if (/AFT|FireTV|Vega/i.test(ua)) return 'Fire TV / Vega';
    if (/Web0S|webOS|LG Browser/i.test(ua)) return 'LG Smart TV';
    if (/Tizen|SMART-TV/i.test(ua)) return 'Samsung Smart TV';
    if (/Android TV|GoogleTV|BRAVIA|MIBOX|SHIELD/i.test(ua)) return 'Android TV';
    if (/iPhone|iPad|iPod/i.test(ua)) return 'iPhone / iPad';
    if (/Android/i.test(ua)) return 'Android Móvil';
    if (/Windows/i.test(ua)) return 'Windows PC';
    if (/Macintosh|Mac OS/i.test(ua)) return 'macOS';
    return 'Otro';
  }

  function getReferrer(){
    try {
      const r = document.referrer || '';
      if (!r) return 'Directo';
      const u = new URL(r);
      if (u.hostname === location.hostname) return 'Interno';
      if (/google\./i.test(u.hostname)) return 'Google';
      if (/whatsapp|wa\.me/i.test(u.hostname)) return 'WhatsApp';
      if (/amazon\./i.test(u.hostname)) return 'Amazon';
      if (/facebook|fb\.|instagram|tiktok|t\.co|youtube/i.test(u.hostname)) return u.hostname.replace(/^www\./,'');
      return u.hostname.replace(/^www\./,'').slice(0, 60);
    } catch (_) {
      return 'Directo';
    }
  }

  function normPage(){
    const p = (location.pathname || '/').replace(/index\.html$/i, '');
    return p || '/';
  }

  function track(eventType, target, detail){
    try {
      const payload = JSON.stringify({
        p_session_id: getSid(),
        p_event_type: String(eventType || 'pageview').slice(0, 32),
        p_page: normPage().slice(0, 80),
        p_target: String(target || '').slice(0, 80),
        p_detail: String(detail || '').slice(0, 160),
        p_device_type: getDeviceType(),
        p_lang: (document.documentElement.lang || navigator.language || 'es').slice(0, 10),
        p_referrer: getReferrer()
      });
      fetch(SB, {
        method: 'POST',
        headers: { apikey: KEY, Authorization: 'Bearer ' + KEY, 'Content-Type': 'application/json' },
        body: payload,
        keepalive: true
      }).catch(function(){});
    } catch (_) {}
  }

  window.cjTrack = track;

  // Initial pageview
  const pg = normPage();
  track('pageview', pg, document.title.slice(0, 80));
  if (pg.startsWith('/remote')) track('remote_open', 'CJ XRemote Web', '');
  if (pg.startsWith('/mi-cuenta')) track('account_open', 'Mis Licencias', '');

  // Delegated click tracking across all pages
  document.addEventListener('click', function(ev){
    const el = ev.target && ev.target.closest ? ev.target.closest('a,button') : null;
    if (!el) return;
    const id = el.id || '';
    const href = (el.getAttribute('href') || '').trim();
    const txt = (el.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 70);
    const trackAttr = el.getAttribute('data-track') || '';

    if (trackAttr) {
      const parts = trackAttr.split(':');
      track(parts[0], parts.slice(1).join(':') || txt, href.slice(0, 120));
      return;
    }

    // Download & store clicks
    if (
      id === 'copyDlBtn' ||
      /9289580/.test(txt) ||
      /amazon\.com\/dp\/|play\.google\.com|appgallery|apps\.apple\.com|\/apk\b|\.apk\b|\.exe\b|\.dmg\b/i.test(href) ||
      el.classList.contains('dl-link')
    ) {
      let label = txt || href;
      if (/9289580/.test(txt) || id === 'copyDlBtn') label = 'Copiar Downloader 9289580';
      else if (/amazon\.com\/dp\//i.test(href)) label = 'Amazon Appstore (Fire/Vega)';
      else if (/play\.google\.com/i.test(href)) label = 'Google Play Store';
      else if (/appgallery/i.test(href)) label = 'Huawei AppGallery';
      else if (/apps\.apple\.com/i.test(href)) label = 'Apple App Store (iOS)';
      else if (/\.exe\b/i.test(href)) label = 'Windows PC (.EXE)';
      else if (/AppleSilicon/i.test(href)) label = 'macOS Apple Silicon (.DMG)';
      else if (/Intel/i.test(href)) label = 'macOS Intel (.DMG)';
      else if (/\/apk\b|\.apk\b/i.test(href)) label = 'Android APK Directo';
      track('download_click', label, pg);
      return;
    }

    // Purchase / Activation intent clicks on /activar/
    if (id === 'planAnnual' || id === 'planLifetime' || id === 'planFamily') {
      track('plan_select', id === 'planAnnual' ? 'Plan Anual ($3.99)' : (id === 'planFamily' ? 'Plan Familiar ($19.99)' : 'Plan Perpetuo ($8.99)'), pg);
    } else if (id === 'pmPayphone' || id === 'pmBank') {
      track('buy_intent', id === 'pmPayphone' ? 'Método PayPhone / Tarjeta' : 'Método Transferencia Banco', pg);
    } else if (id === 'copyAllBank' || el.classList.contains('cp-mini')) {
      track('copy_bank', 'Copiar datos bancarios', txt);
    } else if (id === 'submitBtn' || id === 'directWaBtn') {
      track('pay_click', txt || id, pg);
    } else if (/^\/?activar\/?$/i.test(href) || href.includes('/activar/')) {
      track('buy_intent', 'Clic a Activar / Comprar', pg);
    } else if (/^\/?descargas\/?$/i.test(href) || href.includes('/descargas/')) {
      track('download_click', 'Ir a Centro de Descargas', pg);
    }
  }, { passive: true });
})();
