(function () {
  'use strict';
  var path = (window.location.pathname || '/').replace(/\/index\.html$/i, '/');
  if (path === '/' || path === '') return;

  // On /remote/, only show the top site bar if the user is NOT actively paired via TV QR hash
  if (path.indexOf('/remote') === 0) {
    var h = String(window.location.hash || '');
    if (h.indexOf('CJREM1|') !== -1) return;
  }

  function inject() {
    if (document.getElementById('cjGlobalNav')) return;
    var css = [
      '#cjGlobalNav{position:sticky;top:0;z-index:9990;width:100%;background:rgba(7,13,26,.92);backdrop-filter:blur(14px);-webkit-backdrop-filter:blur(14px);border-bottom:1px solid rgba(239,196,110,.22);font-family:Inter,system-ui,-apple-system,Segoe UI,Roboto,sans-serif;}',
      '#cjGlobalNav .cjn-in{max-width:1180px;margin:0 auto;padding:10px 14px;display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:nowrap;}',
      '#cjGlobalNav .cjn-left{display:flex;align-items:center;gap:8px;flex:0 0 auto;}',
      '#cjGlobalNav .cjn-back{display:inline-flex;align-items:center;gap:5px;padding:7px 12px;border-radius:999px;background:rgba(239,196,110,.14);border:1px solid rgba(239,196,110,.55);color:#ffe4a0;font-size:13px;font-weight:800;text-decoration:none;white-space:nowrap;transition:all .15s ease;}',
      '#cjGlobalNav .cjn-back:hover{background:rgba(239,196,110,.26);border-color:#fae19e;color:#fff;}',
      '#cjGlobalNav .cjn-brand{display:inline-flex;align-items:center;gap:7px;text-decoration:none;color:#f4f7fc;font-weight:900;font-size:14px;white-space:nowrap;}',
      '#cjGlobalNav .cjn-badge{width:26px;height:26px;border-radius:7px;background:linear-gradient(135deg,#f5d484,#c88f2d);color:#0b1322;display:grid;place-items:center;font-weight:900;font-size:12px;}',
      '#cjGlobalNav .cjn-links{display:flex;align-items:center;gap:6px;overflow-x:auto;scrollbar-width:none;-ms-overflow-style:none;padding-bottom:1px;}',
      '#cjGlobalNav .cjn-links::-webkit-scrollbar{display:none;}',
      '#cjGlobalNav .cjn-link{display:inline-flex;align-items:center;gap:4px;padding:6px 11px;border-radius:999px;border:1px solid rgba(148,163,184,.24);background:rgba(15,28,50,.85);color:#dbe7f7;font-size:12.5px;font-weight:700;text-decoration:none;white-space:nowrap;transition:all .15s ease;}',
      '#cjGlobalNav .cjn-link:hover{border-color:rgba(239,196,110,.6);color:#fff;}',
      '#cjGlobalNav .cjn-link.active{background:linear-gradient(135deg,#f5d484,#cf9737);border-color:#fae19e;color:#081222;font-weight:800;}',
      '@media(max-width:640px){#cjGlobalNav .cjn-brand span{display:none;}#cjGlobalNav .cjn-in{padding:8px 10px;gap:6px;}#cjGlobalNav .cjn-back{padding:6px 10px;font-size:12px;}#cjGlobalNav .cjn-link{padding:6px 9px;font-size:12px;}}'
    ].join('');

    var st = document.createElement('style');
    st.id = 'cjGlobalNavStyle';
    st.textContent = css;
    document.head.appendChild(st);

    var items = [
      { href: '/descargas/', label: 'Descargas', key: '/descargas' },
      { href: '/activar/', label: 'Activar', key: '/activar' },
      { href: '/mi-cuenta/', label: 'Mi Cuenta', key: '/mi-cuenta' },
      { href: '/guia/', label: 'Guía', key: '/guia' }
    ];

    var nav = document.createElement('nav');
    nav.id = 'cjGlobalNav';
    nav.setAttribute('aria-label', 'Navegación principal CJ XPlayer');

    var linksHtml = items.map(function (it) {
      var isAct = path.indexOf(it.key) === 0;
      return '<a class="cjn-link' + (isAct ? ' active' : '') + '" href="' + it.href + '">' + it.label + '</a>';
    }).join('');

    nav.innerHTML =
      '<div class="cjn-in">' +
        '<div class="cjn-left">' +
          '<a class="cjn-back" href="/">← Inicio</a>' +
          '<a class="cjn-brand" href="/"><span class="cjn-badge">CJ</span><span>CJ XPlayer</span></a>' +
        '</div>' +
        '<div class="cjn-links">' + linksHtml + '</div>' +
      '</div>';

    if (document.body.firstChild) {
      document.body.insertBefore(nav, document.body.firstChild);
    } else {
      document.body.appendChild(nav);
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', inject);
  } else {
    inject();
  }
})();
