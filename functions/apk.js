export async function onRequestGet() {
  const upstream = await fetch(
    'https://github.com/carlosjaya/cj-suite/releases/download/v1.0.0/CJ_XPlayer_v1.apk',
    { redirect: 'follow' }
  );
  if (!upstream.ok) {
    return new Response('Upstream error: ' + upstream.status, { status: 502 });
  }
  const headers = new Headers();
  headers.set('Content-Type', 'application/vnd.android.package-archive');
  headers.set('Content-Disposition', 'attachment; filename="CJ_XPlayer_v1.apk"');
  const len = upstream.headers.get('content-length');
  if (len) headers.set('Content-Length', len);
  headers.set('Cache-Control', 'no-store');
  return new Response(upstream.body, { status: 200, headers });
}