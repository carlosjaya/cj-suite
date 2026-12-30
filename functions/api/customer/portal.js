// Cloudflare Pages Function: POST /api/customer/portal
// Panel de Usuario CJ XPlayer v.1 — consulta de licencias por correo, activación de cupos (Familiar 3 disp.)
// y transferencia de dispositivo con verificación OTP o código de dispositivo vinculado.

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      'Access-Control-Allow-Origin': '*'
    }
  });
}

export async function onRequestOptions() {
  return new Response(null, {
    status: 204,
    headers: {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type'
    }
  });
}

async function sbRpc(sbUrl, sbKey, fnName, payload) {
  const r = await fetch(`${sbUrl}/rest/v1/rpc/${fnName}`, {
    method: 'POST',
    headers: {
      apikey: sbKey,
      Authorization: `Bearer ${sbKey}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify(payload || {})
  });
  const data = await r.json().catch(() => null);
  return { ok: r.ok, status: r.status, data };
}

export async function onRequestPost(context) {
  const { request, env } = context;
  let body = {};
  try {
    body = await request.json();
  } catch {
    return json({ ok: false, error: 'JSON inválido.' }, 400);
  }

  const action = String(body.action || 'lookup').trim().toLowerCase();
  const email = String(body.email || '').trim().toLowerCase();
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) {
    return json({ ok: false, error: 'Ingresa un correo electrónico válido.' }, 400);
  }

  const sbUrl = String(env.SUPABASE_URL || 'https://ggivzmpgefkqvpkezsjo.supabase.co').replace(/\/+$/, '');
  const sbKey = String(env.SUPABASE_SERVICE_KEY || env.SUPABASE_ANON_KEY || 'sb_publishable_jFISaiww7co23DZWfJZ2og_Tqv37OXu');

  if (action === 'lookup') {
    const res = await sbRpc(sbUrl, sbKey, 'cj_customer_portal_lookup', { p_email: email });
    if (!res.ok || !res.data || !res.data.ok) {
      return json({
        ok: true,
        email,
        grants: [],
        devices: [],
        orders: [],
        note: 'Sin planes registrados todavía con este correo.'
      });
    }
    return json(res.data);
  }

  if (action === 'activate_slot') {
    const grantId = String(body.grantId || '').trim();
    const shortCode = String(body.shortCode || '').replace(/[^0-9]/g, '').slice(0, 6);
    const label = String(body.label || '').trim().slice(0, 60);
    if (!grantId || shortCode.length !== 6) {
      return json({ ok: false, error: 'Selecciona el plan e ingresa un código válido de 6 dígitos.' }, 400);
    }
    const res = await sbRpc(sbUrl, sbKey, 'cj_customer_activate_slot', {
      p_email: email,
      p_grant_id: grantId,
      p_short_code: shortCode,
      p_label: label
    });
    if (!res.ok || !res.data) {
      return json({ ok: false, error: 'No se pudo activar el dispositivo en este momento.' }, 502);
    }
    return json(res.data, res.data.ok ? 200 : 400);
  }

  if (action === 'transfer_slot') {
    const deviceRowId = String(body.deviceRowId || '').trim();
    const newShortCode = String(body.newShortCode || '').replace(/[^0-9]/g, '').slice(0, 6);
    const newLabel = String(body.newLabel || '').trim().slice(0, 60);
    if (!deviceRowId || newShortCode.length !== 6) {
      return json({ ok: false, error: 'Ingresa el código de 6 dígitos del nuevo dispositivo.' }, 400);
    }
    const res = await sbRpc(sbUrl, sbKey, 'cj_customer_transfer_slot', {
      p_email: email,
      p_device_row_id: deviceRowId,
      p_new_short_code: newShortCode,
      p_new_label: newLabel
    });
    if (!res.ok || !res.data) {
      return json({ ok: false, error: 'No se pudo transferir la licencia en este momento.' }, 502);
    }
    return json(res.data, res.data.ok ? 200 : 400);
  }

  return json({ ok: false, error: 'Acción no soportada.' }, 400);
}
