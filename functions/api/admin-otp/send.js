// Cloudflare Pages Function: POST /api/admin-otp/send
// Genera un código OTP de 6 dígitos (5 min, 1 solo uso) en Supabase y lo envía automáticamente
// al WhatsApp del propietario (+593 98 579 7412) vía Meta WhatsApp Cloud API.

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

export async function onRequestPost(context) {
  const { request, env } = context;
  let body = {};
  try {
    body = await request.json();
  } catch {}

  const deviceLabel = String(body.deviceLabel || 'CJ XAdmin').trim().slice(0, 80);
  const sbUrl = String(env.SUPABASE_URL || 'https://ggivzmpgefkqvpkezsjo.supabase.co').replace(/\/+$/, '');
  const sbKey = String(env.SUPABASE_SERVICE_KEY || env.SUPABASE_ANON_KEY || '');
  const adminSecret = String(env.CJ_ADMIN_SECRET || '');
  const waToken = String(env.WHATSAPP_CLOUD_TOKEN || '');
  const waPhoneId = String(env.WHATSAPP_PHONE_NUMBER_ID || '');
  const ownerWa = String(env.OWNER_WHATSAPP_TO || '593985797412').replace(/[^0-9]/g, '');

  if (!sbKey || !adminSecret) {
    return json({
      ok: false,
      configured: false,
      error: 'Falta configurar SUPABASE_SERVICE_KEY y CJ_ADMIN_SECRET en Cloudflare Pages Secrets.'
    }, 503);
  }

  // 1. Generar desafío OTP de 6 dígitos en Supabase
  const rpcRes = await fetch(`${sbUrl}/rest/v1/rpc/cj_admin_otp_request`, {
    method: 'POST',
    headers: {
      apikey: sbKey,
      Authorization: `Bearer ${sbKey}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      p_server_secret: adminSecret,
      p_device_label: deviceLabel,
      p_channel: 'whatsapp'
    })
  });
  if (!rpcRes.ok) {
    return json({ ok: false, error: `No se pudo generar el código OTP (HTTP ${rpcRes.status}).` }, 502);
  }
  const otpData = await rpcRes.json();
  if (!otpData || !otpData.ok || !otpData.challenge_id || !otpData.otp_code) {
    return json({ ok: false, error: 'Respuesta OTP inválida del servidor.' }, 502);
  }

  // 2. Enviar automáticamente por WhatsApp Cloud API (Meta) si están configurados los secretos
  if (!waToken || !waPhoneId) {
    return json({
      ok: false,
      configured: false,
      challenge_id: otpData.challenge_id,
      error: 'Falta configurar WHATSAPP_CLOUD_TOKEN y WHATSAPP_PHONE_NUMBER_ID (Meta WhatsApp Cloud API) en Cloudflare Pages Secrets.'
    }, 503);
  }

  const msgText =
    `🔐 CJ XAdmin v.1 — Verificación de primera apertura\n\n` +
    `Código de 6 dígitos: ${otpData.otp_code}\n` +
    `Válido por: 5 minutos (un solo uso)\n` +
    `Equipo solicitante: ${deviceLabel}\n\n` +
    `Si no solicitaste abrir tu bóveda CJ XAdmin, ignora este mensaje.`;

  const waRes = await fetch(`https://graph.facebook.com/v21.0/${encodeURIComponent(waPhoneId)}/messages`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${waToken}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      messaging_product: 'whatsapp',
      to: ownerWa,
      type: 'text',
      text: { body: msgText }
    })
  });

  if (!waRes.ok) {
    return json({
      ok: false,
      error: `Meta WhatsApp Cloud API devolvió HTTP ${waRes.status}. Verifica token y número autorizado.`
    }, 502);
  }

  return json({
    ok: true,
    channel: 'whatsapp',
    challenge_id: otpData.challenge_id,
    expires_in_sec: otpData.expires_in_sec || 300,
    destination_masked: '+' + ownerWa.slice(0, 5) + '••••' + ownerWa.slice(-3)
  });
}
