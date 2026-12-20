// Cloudflare Pages Function: POST /api/payphone/confirm
// Verifica servidor-a-servidor con PayPhone V2/Confirm, calcula liquidación, genera Clave de Acceso + XML SRI Ecuador
// y registra de forma idempotente en Supabase para activación automática en TODOS los dispositivos.
import {
  LICENSE_PRICE_CENTS,
  calcPayphoneSettlement,
  buildSriInvoiceXml,
  validateBillingPayload
} from '../../lib/ecuador_sri.js';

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

async function sha256Hex(text) {
  const bytes = new TextEncoder().encode(String(text || ''));
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest), b => b.toString(16).padStart(2, '0')).join('');
}

async function fetchActivePricingConfig(sbUrl, sbKey) {
  const def = { priceCents: LICENSE_PRICE_CENTS, sriTaxRegime: '' };
  if (!sbKey) return def;
  try {
    const r = await fetch(`${sbUrl}/rest/v1/rpc/get_active_pricing`, {
      method: 'POST',
      headers: { apikey: sbKey, Authorization: `Bearer ${sbKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ p_product: 'cj_xplayer' })
    });
    if (!r.ok) return def;
    const j = await r.json();
    const cents = Number(j && j.price_cents);
    const reg = String((j && j.sri_tax_regime) || '').trim().toLowerCase();
    return {
      priceCents: (Number.isInteger(cents) && cents >= 50 && cents <= 99900) ? cents : LICENSE_PRICE_CENTS,
      sriTaxRegime: ['rimpe_negocio_popular', 'rimpe_emprendedor', 'regimen_general'].includes(reg) ? reg : ''
    };
  } catch {}
  return def;
}

export async function onRequestPost(context) {
  const { request, env } = context;
  let body;
  try {
    body = await request.json();
  } catch {
    return json({ ok: false, error: 'Solicitud JSON inválida.' }, 400);
  }

  const txId = String(body.id || '').trim();
  const clientTransactionId = String(body.clientTransactionId || '').trim();
  if (!txId || !clientTransactionId) {
    return json({ ok: false, error: 'Faltan parámetros id y clientTransactionId.' }, 400);
  }

  const mode = String(env.PAYPHONE_MODE || 'sandbox').toLowerCase() === 'production' ? 'production' : 'sandbox';
  const hasProdToken = Boolean(env.PAYPHONE_TOKEN && env.PAYPHONE_STORE_ID);
  const effectiveMode = mode === 'production' && hasProdToken ? 'production' : 'sandbox';
  const sbUrl = String(env.SUPABASE_URL || 'https://ggivzmpgefkqvpkezsjo.supabase.co').replace(/\/+$/, '');
  const sbKey = String(env.SUPABASE_SERVICE_KEY || env.SUPABASE_ANON_KEY || 'sb_publishable_jFISaiww7co23DZWfJZ2og_Tqv37OXu');
  const livePricing = env.SKIP_SUPABASE === '1' ? { priceCents: LICENSE_PRICE_CENTS, sriTaxRegime: '' } : await fetchActivePricingConfig(sbUrl, sbKey);
  const activeCents = livePricing.priceCents;

  let ppResult;
  if (effectiveMode === 'production') {
    const ppRes = await fetch('https://pay.payphonetodoesposible.com/api/button/V2/Confirm', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${env.PAYPHONE_TOKEN}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({ id: Number(txId), clientTxId: clientTransactionId })
    });
    if (!ppRes.ok) {
      return json({ ok: false, error: `PayPhone rechazó la verificación (HTTP ${ppRes.status}).` }, 502);
    }
    ppResult = await ppRes.json();
    if (ppResult.statusCode !== 3 || String(ppResult.transactionStatus || '').toLowerCase() !== 'approved') {
      return json({
        ok: false,
        status: ppResult.transactionStatus || 'Rejected',
        error: ppResult.message || 'El pago no fue aprobado por PayPhone.'
      }, 402);
    }
    if (Number(ppResult.amount) !== activeCents) {
      return json({ ok: false, error: `Monto confirmado no coincide con USD ${(activeCents / 100).toFixed(2)}.` }, 400);
    }
  } else {
    // Modo Sandbox controlado (0 cobros reales)
    ppResult = {
      transactionId: txId,
      clientTransactionId,
      statusCode: 3,
      transactionStatus: 'Approved',
      amount: activeCents,
      currency: 'USD',
      cardBrand: body.cardBrand || 'VISA SANDBOX',
      authorizationCode: 'SBX' + String(Date.now()).slice(-6),
      sandbox: true
    };
  }

  const settlement = calcPayphoneSettlement(activeCents);
  const buyerCheck = validateBillingPayload(body.billing || {});
  const buyer = buyerCheck.ok
    ? buyerCheck.data
    : {
        name: String(body.billing?.name || 'Cliente CJ XPlayer').trim(),
        phone: String(body.billing?.phone || '').trim(),
        country: String(body.billing?.country || 'EC').trim().toUpperCase(),
        idType: String(body.billing?.idType || 'cedula').trim().toLowerCase(),
        doc: String(body.billing?.doc || '9999999999').trim(),
        email: String(body.billing?.email || 'cliente@cjsuite.local').trim(),
        address: String(body.billing?.address || 'Ecuador').trim(),
        city: String(body.billing?.city || 'Machala').trim(),
        shortCode: String(body.shortCode || '').replace(/[^0-9]/g, '').slice(0, 6),
        deviceId: String(body.deviceId || '').trim().toUpperCase()
      };

  const sriEnv = String(env.SRI_ENVIRONMENT || 'pruebas').toLowerCase() === 'produccion' ? 'produccion' : 'pruebas';
  const seq = String(body.sequential || Math.floor(1 + (Date.now() % 899999999))).padStart(9, '0');
  const invoice = buildSriInvoiceXml({
    ambiente: sriEnv === 'produccion' ? '2' : '1',
    issuerRuc: String(env.SRI_ISSUER_RUC || '0705616415001'),
    issuerLegalName: String(env.SRI_ISSUER_NAME || 'CELI OCHOA SANDRA LIZETH'),
    issuerTradeName: String(env.SRI_TRADE_NAME || 'CJ SUITE SOFTWARE'),
    issuerAddress: String(env.SRI_ISSUER_ADDRESS || 'QUITO, POMASQUI, JULIAN ARBAIZA OE2-430 Y OE3F'),
    regime: String(livePricing.sriTaxRegime || env.SRI_TAX_REGIME || 'rimpe_negocio_popular'),
    secuencial: seq,
    buyer,
    amountCents: activeCents,
    orderId: clientTransactionId,
    paymentMethodCode: '19'
  });
  const xmlHash = await sha256Hex(invoice.xml);

  let dbConfirmation = { ok: true, idempotent: false };
  let emailDispatch = { ok: false, skipped: true };
  const activeRegime = String(livePricing.sriTaxRegime || env.SRI_TAX_REGIME || 'rimpe_negocio_popular');

  if (sbKey && env.SKIP_SUPABASE !== '1') {
    try {
      const rpcRes = await fetch(`${sbUrl}/rest/v1/rpc/cj_payment_confirm_idempotent`, {
        method: 'POST',
        headers: {
          apikey: sbKey,
          Authorization: `Bearer ${sbKey}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          p_order_id: clientTransactionId,
          p_provider: 'payphone',
          p_provider_tx_id: String(ppResult.transactionId || txId),
          p_gross_cents: settlement.grossCents,
          p_fee_cents: settlement.feeCents,
          p_fee_tax_cents: settlement.feeTaxCents,
          p_net_cents: settlement.netCents,
          p_sri_environment: sriEnv,
          p_access_key: invoice.claveAcceso,
          p_sequential: invoice.secuencial,
          p_xml_hash: xmlHash,
          p_raw_metadata: ppResult
        })
      });
      if (rpcRes.ok) {
        dbConfirmation = await rpcRes.json();
      }
    } catch (e) {
      console.log(JSON.stringify({ event: 'cj_payment_confirm_err', message: e.message }));
    }

    // Envío automático 24/7 de Factura SRI (RIDE HTML + XML) al correo real del cliente vía Supabase Edge Function
    if (buyer.email && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(buyer.email) && !buyer.email.endsWith('.local')) {
      try {
        const mailRes = await fetch(`${sbUrl}/functions/v1/send-cj-email`, {
          method: 'POST',
          headers: {
            apikey: sbKey,
            'Content-Type': 'application/json'
          },
          body: JSON.stringify({
            mode: 'payphone_invoice',
            orderId: clientTransactionId,
            accessKey: invoice.claveAcceso,
            to: buyer.email,
            regime: activeRegime,
            deviceId: buyer.deviceId || '',
            buyer,
            settlement,
            xml: invoice.xml
          })
        });
        emailDispatch = await mailRes.json().catch(() => ({ ok: mailRes.ok, status: mailRes.status }));
      } catch (e) {
        emailDispatch = { ok: false, error: e.message };
      }
    }
  }

  return json({
    ok: true,
    mode: effectiveMode,
    approved: true,
    clientTransactionId,
    transactionId: String(ppResult.transactionId || txId),
    authorizationCode: ppResult.authorizationCode || '',
    settlement,
    sri: {
      environment: sriEnv,
      regime: activeRegime,
      ivaRate: activeRegime === 'rimpe_negocio_popular' ? 0 : 15,
      accessKey: invoice.claveAcceso,
      sequential: emailDispatch.secuencial || invoice.secuencial,
      xmlHashSha256: xmlHash,
      status: emailDispatch.ok ? 'emailed_24_7' : 'draft_ready_for_p12'
    },
    email: emailDispatch,
    db: dbConfirmation
  });
}
