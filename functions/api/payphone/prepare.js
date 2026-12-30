// Cloudflare Pages Function: POST /api/payphone/prepare
// Crea orden idempotente en Supabase y prepara los parámetros oficiales de PayPhone Cajita V2 (Sandbox o Producción)
import { LICENSE_PRICE_CENTS, validateBillingPayload, calcPayphoneSettlement } from '../../../lib/ecuador_sri.js';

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

async function fetchActivePricing(sbUrl, sbKey) {
  const fallback = { priceCents: LICENSE_PRICE_CENTS, priceUsd: LICENSE_PRICE_CENTS / 100, regularPriceUsd: null, promoLabel: 'Precio Regular por Dispositivo', sriTaxRegime: 'rimpe_negocio_popular' };
  if (!sbKey) return fallback;
  try {
    const r = await fetch(`${sbUrl}/rest/v1/rpc/get_active_pricing`, {
      method: 'POST',
      headers: { apikey: sbKey, Authorization: `Bearer ${sbKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ p_product: 'cj_xplayer' })
    });
    if (!r.ok) return fallback;
    const j = await r.json();
    const cents = Number(j && j.price_cents);
    const reg = String((j && j.sri_tax_regime) || '').trim().toLowerCase();
    const validReg = ['rimpe_negocio_popular', 'rimpe_emprendedor', 'regimen_general'].includes(reg) ? reg : fallback.sriTaxRegime;
    if (Number.isInteger(cents) && cents >= 50 && cents <= 99900) {
      return {
        priceCents: cents,
        priceUsd: Number((cents / 100).toFixed(2)),
        regularPriceUsd: j.regular_price_usd != null ? Number(j.regular_price_usd) : null,
        promoLabel: String(j.promo_label || fallback.promoLabel),
        sriTaxRegime: validReg
      };
    }
  } catch {}
  return fallback;
}

const PLAN_CATALOG = {
  annual_1: { key: 'annual_1', cents: 399, maxDevices: 1, label: 'Plan Individual Anual (1 disp.)', durationDays: 365 },
  lifetime_1: { key: 'lifetime_1', cents: 899, maxDevices: 1, label: 'Plan Individual Perpetuo (1 disp.)', durationDays: 0 },
  family_3: { key: 'family_3', cents: 1999, maxDevices: 3, label: 'Plan Familiar Perpetuo (3 disp.)', durationDays: 0 }
};

function resolvePlan(rawKey, fallbackCents) {
  const k = String(rawKey || '').trim().toLowerCase();
  if (PLAN_CATALOG[k]) return PLAN_CATALOG[k];
  return { key: 'lifetime_1', cents: fallbackCents || 899, maxDevices: 1, label: 'Plan Individual Perpetuo (1 disp.)', durationDays: 0 };
}

export async function onRequestPost(context) {
  const { request, env } = context;
  let body;
  try {
    body = await request.json();
  } catch {
    return json({ ok: false, error: 'Solicitud JSON inválida.' }, 400);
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

  const sbUrl = String(env.SUPABASE_URL || 'https://ggivzmpgefkqvpkezsjo.supabase.co').replace(/\/+$/, '');
  const sbKey = String(env.SUPABASE_SERVICE_KEY || env.SUPABASE_ANON_KEY || 'sb_publishable_jFISaiww7co23DZWfJZ2og_Tqv37OXu');
  const pricing = env.SKIP_SUPABASE === '1'
    ? { priceCents: LICENSE_PRICE_CENTS, priceUsd: LICENSE_PRICE_CENTS / 100, regularPriceUsd: null, promoLabel: 'Precio Regular por Dispositivo', sriTaxRegime: String(env.SRI_TAX_REGIME || 'rimpe_negocio_popular') }
    : await fetchActivePricing(sbUrl, sbKey);
  const plan = resolvePlan(body.planKey, pricing.priceCents);
  const activeCents = plan.cents;
  const sriTaxRegime = String(pricing.sriTaxRegime || env.SRI_TAX_REGIME || 'rimpe_negocio_popular');
  const sriIvaRate = sriTaxRegime === 'rimpe_negocio_popular' ? 0 : 15;
  const amountWithTax = sriIvaRate > 0 ? Math.round(activeCents / (1 + sriIvaRate / 100)) : 0;
  const taxCents = sriIvaRate > 0 ? (activeCents - amountWithTax) : 0;
  const amountWithoutTax = sriIvaRate > 0 ? 0 : activeCents;
  const settlement = calcPayphoneSettlement(activeCents);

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
          p_amount_cents: activeCents,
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
    planKey: plan.key,
    planLabel: plan.label,
    maxDevices: plan.maxDevices,
    amountCents: activeCents,
    priceUsd: Number((activeCents / 100).toFixed(2)),
    promoLabel: plan.label,
    sriTaxRegime,
    sriIvaRate,
    currency: 'USD',
    settlement,
    payphone: effectiveMode === 'production'
      ? {
          token: env.PAYPHONE_PUBLIC_TOKEN || env.PAYPHONE_TOKEN,
          storeId,
          clientTransactionId,
          amount: activeCents,
          amountWithoutTax,
          amountWithTax,
          tax: taxCents,
          service: 0,
          tip: 0,
          currency: 'USD',
          reference: `Pago de reproductor multimedia CJ XPlayer v.1 (${plan.label}) · ${d.shortCode}`,
          email: d.email,
          phoneNumber: d.phone,
          documentId: d.doc,
          responseUrl: `${origin}/activar/?pp_return=1&plan=${encodeURIComponent(plan.key)}&c=${encodeURIComponent(d.shortCode)}&d=${encodeURIComponent(d.deviceId)}&p=${encodeURIComponent(platform)}`
        }
      : {
          sandbox: true,
          clientTransactionId,
          amount: activeCents,
          reference: `PRUEBA SANDBOX · CJ XPlayer v.1 (${plan.label}) · ${d.shortCode}`
        }
  });
}
