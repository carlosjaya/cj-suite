// Cloudflare Pages Function: POST /api/payphone/prepare
// Crea orden idempotente en Supabase y prepara los parÃ¡metros oficiales de PayPhone Cajita V2 (Sandbox o ProducciÃ³n)
import { LICENSE_PRICE_CENTS, validateBillingPayload, calcPayphoneSettlement } from '../../lib/ecuador_sri.js';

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
  let body;
  try {
    body = await request.json();
  } catch {
    return json({ ok: false, error: 'Solicitud JSON invÃ¡lida.' }, 400);
  }

  const v = validateBillingPayload(body);
  if (!v.ok) return json({ ok: false, error: v.error }, 400);
  const d = v.data;

  const platform = String(body.platform || 'unknown').trim().slice(0, 40);
  const model = String(body.model || '').trim().slice(0, 80);
  const mode = String(env.PAYPHONE_MODE || 'sandbox').toLowerCase() === 'production' ? 'production' : 'sandbox';
  const storeId = String(env.PAYPHONE_STORE_ID || '').trim();
  const hasProdToken = Boolean(env.PAYPHONE_TOKEN && storeId);
  const effectiveMode = mode === 'production' && hasProdToken ? 'production' : 'sandbox';

  const ts = Date.now().toString(36).toUpperCase();
  const clientTransactionId = `CJ-${d.shortCode}-${ts}`.slice(0, 50);
  const settlement = calcPayphoneSettlement(LICENSE_PRICE_CENTS);

  const sbUrl = String(env.SUPABASE_URL || 'https://ggivzmpgefkqvpkezsjo.supabase.co').replace(/\/+$/, '');
  const sbKey = String(env.SUPABASE_SERVICE_KEY || env.SUPABASE_ANON_KEY || '');

  // Registrar orden en Supabase si hay clave configurada (en local unit test se puede omitir con SKIP_SUPABASE=1)
  if (sbKey && env.SKIP_SUPABASE !== '1') {
    try {
      const rpcRes = await fetch(`${sbUrl}/rest/v1/rpc/cj_order_create`, {
        method: 'POST',
        headers: {
          apikey: sbKey,
          Authorization: `Bearer ${sbKey}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          p_order_id: clientTransactionId,
          p_environment: effectiveMode,
          p_device_id: d.deviceId || `CODE-${d.shortCode}`,
          p_short_code: d.shortCode,
          p_platform: platform,
          p_device_model: model,
          p_amount_cents: LICENSE_PRICE_CENTS,
          p_billing_name: d.name,
          p_billing_country: d.country,
          p_billing_id_type: d.idType,
          p_billing_id_number: d.doc,
          p_billing_email: d.email,
          p_billing_address: d.address,
          p_billing_city: d.city,
          p_billing_phone: d.phone
        })
      });
      if (!rpcRes.ok) {
        console.log(JSON.stringify({ event: 'cj_order_create_warn', status: rpcRes.status }));
      }
    } catch (e) {
      console.log(JSON.stringify({ event: 'cj_order_create_err', message: e.message }));
    }
  }

  const origin = new URL(request.url).origin;
  return json({
    ok: true,
    mode: effectiveMode,
    clientTransactionId,
    amountCents: LICENSE_PRICE_CENTS,
    currency: 'USD',
    settlement,
    payphone: effectiveMode === 'production'
      ? {
          token: env.PAYPHONE_PUBLIC_TOKEN || env.PAYPHONE_TOKEN,
          storeId,
          clientTransactionId,
          amount: LICENSE_PRICE_CENTS,
          amountWithoutTax: LICENSE_PRICE_CENTS,
          amountWithTax: 0,
          tax: 0,
          service: 0,
          tip: 0,
          currency: 'USD',
          reference: `Pago de reproductor multimedia CJ XPlayer v.1 Â· ${d.shortCode}`,
          email: d.email,
          phoneNumber: d.phone,
          documentId: d.doc,
          responseUrl: `${origin}/activar/?pp_return=1&c=${encodeURIComponent(d.shortCode)}&d=${encodeURIComponent(d.deviceId)}&p=${encodeURIComponent(platform)}`
        }
      : {
          sandbox: true,
          clientTransactionId,
          amount: LICENSE_PRICE_CENTS,
          reference: `PRUEBA SANDBOX Â· CJ XPlayer v.1 Â· ${d.shortCode}`
        }
  });
}

