// CJ Suite v.1 — Motor Ecuador SRI (Módulo 10, Clave de Acceso 49 dígitos Módulo 11, XML v1.1.0) y Liquidación PayPhone
// 100 % compatible con Cloudflare Workers / Pages Functions y Node.js 22+

export const LICENSE_PRICE_CENTS = 699; // USD 6.99 pago único permanente
export const PAYPHONE_FEE_RATE = 0.05;  // 5 % comisión PayPhone Business
export const ECUADOR_IVA_RATE = 0.15;   // 15 % IVA sobre comisión PayPhone

export function validEcCedula(raw) {
  const c = String(raw || '').replace(/[^0-9]/g, '');
  if (!/^\d{10}$/.test(c)) return false;
  const prov = parseInt(c.slice(0, 2), 10);
  if (prov < 1 || (prov > 24 && prov !== 30)) return false;
  const third = parseInt(c[2], 10);
  if (third >= 6) return false;
  const coef = [2, 1, 2, 1, 2, 1, 2, 1, 2];
  let sum = 0;
  for (let i = 0; i < 9; i++) {
    let v = parseInt(c[i], 10) * coef[i];
    if (v >= 10) v -= 9;
    sum += v;
  }
  const check = (10 - (sum % 10)) % 10;
  return check === parseInt(c[9], 10);
}

export function validEcRuc(raw) {
  const r = String(raw || '').replace(/[^0-9]/g, '');
  if (!/^\d{13}$/.test(r)) return false;
  if (r.endsWith('000')) return false;
  const prov = parseInt(r.slice(0, 2), 10);
  if (prov < 1 || (prov > 24 && prov !== 30)) return false;
  const third = parseInt(r[2], 10);
  if (third < 6) return validEcCedula(r.slice(0, 10));
  return third === 6 || third === 9;
}

export function validateBillingPayload(b) {
  const name = String(b?.name || '').trim().replace(/\s+/g, ' ');
  const phone = String(b?.phone || '').trim();
  const country = String(b?.country || 'EC').trim().toUpperCase();
  const idType = String(b?.idType || 'cedula').trim().toLowerCase();
  const doc = String(b?.doc || '').trim().replace(/[^A-Za-z0-9]/g, '');
  const email = String(b?.email || '').trim().toLowerCase();
  const address = String(b?.address || '').trim();
  const city = String(b?.city || '').trim();
  const shortCode = String(b?.shortCode || '').replace(/[^0-9]/g, '').slice(0, 6);
  const deviceId = String(b?.deviceId || '').trim().toUpperCase().slice(0, 120);

  if (shortCode.length !== 6) return { ok: false, error: 'Código corto de 6 dígitos inválido.' };
  if (name.length < 3) return { ok: false, error: 'Ingresa nombres y apellidos completos.' };
  if (phone.replace(/[^0-9]/g, '').length < 8) return { ok: false, error: 'Número de WhatsApp inválido.' };
  if (country === 'EC' && idType === 'cedula' && !validEcCedula(doc)) {
    return { ok: false, error: 'Cédula ecuatoriana inválida (Módulo 10).' };
  }
  if (country === 'EC' && idType === 'ruc' && !validEcRuc(doc)) {
    return { ok: false, error: 'RUC ecuatoriano inválido (13 dígitos).' };
  }
  if (doc.length < 5) return { ok: false, error: 'Número de identificación inválido.' };
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return { ok: false, error: 'Correo electrónico inválido.' };
  if (address.length < 4 || city.length < 2) return { ok: false, error: 'Dirección y ciudad son obligatorias.' };

  return {
    ok: true,
    data: { name, phone, country, idType, doc, email, address, city, shortCode, deviceId }
  };
}

export function calcPayphoneSettlement(grossCents = LICENSE_PRICE_CENTS) {
  const gross = Math.max(0, Math.round(Number(grossCents) || 0));
  const feeCents = Math.round(gross * PAYPHONE_FEE_RATE);
  const feeTaxCents = Math.round(feeCents * ECUADOR_IVA_RATE);
  const netCents = Math.max(0, gross - feeCents - feeTaxCents);
  return {
    grossCents: gross,
    feeCents,
    feeTaxCents,
    netCents,
    grossUsd: (gross / 100).toFixed(2),
    feeUsd: (feeCents / 100).toFixed(2),
    feeTaxUsd: (feeTaxCents / 100).toFixed(2),
    netUsd: (netCents / 100).toFixed(2)
  };
}

export function sriMod11Digit(base48) {
  const clean = String(base48 || '').replace(/[^0-9]/g, '');
  if (clean.length !== 48) throw new Error('Base de clave de acceso SRI debe tener 48 dígitos.');
  let factor = 2;
  let sum = 0;
  for (let i = 47; i >= 0; i--) {
    sum += parseInt(clean[i], 10) * factor;
    factor = factor === 7 ? 2 : factor + 1;
  }
  const rem = 11 - (sum % 11);
  if (rem === 11) return '0';
  if (rem === 10) return '1';
  return String(rem);
}

export function buildSriAccessKey({
  issueDate = new Date(),
  codDoc = '01',
  issuerRuc = '0705616415001',
  ambiente = '1', // '1' = Pruebas, '2' = Producción
  estab = '001',
  ptoEmi = '001',
  secuencial = '000000001',
  codNum = null,
  tipoEmision = '1'
}) {
  const d = issueDate instanceof Date ? issueDate : new Date(issueDate);
  const dd = String(d.getUTCDate()).padStart(2, '0');
  const mm = String(d.getUTCMonth() + 1).padStart(2, '0');
  const yyyy = String(d.getUTCFullYear());
  const ruc13 = String(issuerRuc || '0705616415001').replace(/[^0-9]/g, '').padStart(13, '0').slice(0, 13);
  const seq9 = String(secuencial || '1').replace(/[^0-9]/g, '').padStart(9, '0').slice(-9);
  const num8 = String(codNum || Math.floor(10000000 + Math.random() * 89999999)).replace(/[^0-9]/g, '').padStart(8, '0').slice(0, 8);
  const base48 = `${dd}${mm}${yyyy}${String(codDoc).padStart(2, '0')}${ruc13}${ambiente === '2' ? '2' : '1'}${String(estab).padStart(3, '0')}${String(ptoEmi).padStart(3, '0')}${seq9}${num8}${tipoEmision}`;
  return base48 + sriMod11Digit(base48);
}

function xmlEsc(v) {
  return String(v ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

export function sriBuyerIdCode(idType, country) {
  if (country === 'EC' && idType === 'ruc') return '04';
  if (country === 'EC' && idType === 'cedula') return '05';
  if (idType === 'pasaporte') return '06';
  return '08'; // Identificación del exterior
}

export function buildSriInvoiceXml({
  ambiente = '1',
  issuerRuc = '0705616415001',
  issuerLegalName = 'CELI OCHOA SANDRA LIZETH',
  issuerTradeName = 'CJ SUITE SOFTWARE',
  issuerAddress = 'QUITO, POMASQUI, JULIAN ARBAIZA OE2-430 Y OE3F',
  regime = 'rimpe_negocio_popular',
  estab = '001',
  ptoEmi = '001',
  secuencial = '000000001',
  issueDate = new Date(),
  buyer,
  amountCents = LICENSE_PRICE_CENTS,
  orderId = '',
  paymentMethodCode = '19' // 19 = Tarjeta de crédito / PayPhone, 20 = Otros con sistema financiero
}) {
  const d = issueDate instanceof Date ? issueDate : new Date(issueDate);
  const fechaEmision = `${String(d.getUTCDate()).padStart(2, '0')}/${String(d.getUTCMonth() + 1).padStart(2, '0')}/${d.getUTCFullYear()}`;
  const claveAcceso = buildSriAccessKey({ issueDate: d, issuerRuc, ambiente, estab, ptoEmi, secuencial });
  const total = (amountCents / 100).toFixed(2);
  const isZeroIva = regime === 'rimpe_negocio_popular';
  const baseImponible = isZeroIva ? total : (amountCents / 115).toFixed(2);
  const valorIva = isZeroIva ? '0.00' : (Number(total) - Number(baseImponible)).toFixed(2);
  const codigoPorcentajeIva = isZeroIva ? '0' : '4'; // 0 = 0%, 4 = 15% IVA Ecuador vigente
  const tarifaIva = isZeroIva ? '0.00' : '15.00';
  const regimeNote = regime === 'rimpe_negocio_popular'
    ? 'CONTRIBUYENTE NEGOCIO POPULAR - RÉGIMEN RIMPE'
    : (regime === 'rimpe_emprendedor' ? 'CONTRIBUYENTE RÉGIMEN RIMPE' : '');

  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<factura id="comprobante" version="1.1.0">
  <infoTributaria>
    <ambiente>${ambiente === '2' ? '2' : '1'}</ambiente>
    <tipoEmision>1</tipoEmision>
    <razonSocial>${xmlEsc(issuerLegalName)}</razonSocial>
    <nombreComercial>${xmlEsc(issuerTradeName)}</nombreComercial>
    <ruc>${xmlEsc(issuerRuc)}</ruc>
    <claveAcceso>${claveAcceso}</claveAcceso>
    <codDoc>01</codDoc>
    <estab>${xmlEsc(estab)}</estab>
    <ptoEmi>${xmlEsc(ptoEmi)}</ptoEmi>
    <secuencial>${String(secuencial).padStart(9, '0').slice(-9)}</secuencial>
    <dirMatriz>${xmlEsc(issuerAddress)}</dirMatriz>${regimeNote ? `\n    <contribuyenteRimpe>${xmlEsc(regimeNote)}</contribuyenteRimpe>` : ''}
  </infoTributaria>
  <infoFactura>
    <fechaEmision>${fechaEmision}</fechaEmision>
    <dirEstablecimiento>${xmlEsc(issuerAddress)}</dirEstablecimiento>
    <obligadoContabilidad>NO</obligadoContabilidad>
    <tipoIdentificacionComprador>${sriBuyerIdCode(buyer.idType, buyer.country)}</tipoIdentificacionComprador>
    <razonSocialComprador>${xmlEsc(buyer.name)}</razonSocialComprador>
    <identificacionComprador>${xmlEsc(buyer.doc)}</identificacionComprador>
    <direccionComprador>${xmlEsc(`${buyer.address}, ${buyer.city}, ${buyer.country}`)}</direccionComprador>
    <totalSinImpuestos>${baseImponible}</totalSinImpuestos>
    <totalDescuento>0.00</totalDescuento>
    <totalConImpuestos>
      <totalImpuesto>
        <codigo>2</codigo>
        <codigoPorcentaje>${codigoPorcentajeIva}</codigoPorcentaje>
        <baseImponible>${baseImponible}</baseImponible>
        <valor>${valorIva}</valor>
      </totalImpuesto>
    </totalConImpuestos>
    <propina>0.00</propina>
    <importeTotal>${total}</importeTotal>
    <moneda>DOLAR</moneda>
    <pagos>
      <pago>
        <formaPago>${xmlEsc(paymentMethodCode)}</formaPago>
        <total>${total}</total>
      </pago>
    </pagos>
  </infoFactura>
  <detalles>
    <detalle>
      <codigoPrincipal>CJ-XP-V1-PERM</codigoPrincipal>
      <descripcion>Licencia de software reproductor multimedia CJ XPlayer v.1 (pago único · no incluye contenido)</descripcion>
      <cantidad>1.00</cantidad>
      <precioUnitario>${baseImponible}</precioUnitario>
      <descuento>0.00</descuento>
      <precioTotalSinImpuesto>${baseImponible}</precioTotalSinImpuesto>
      <impuestos>
        <impuesto>
          <codigo>2</codigo>
          <codigoPorcentaje>${codigoPorcentajeIva}</codigoPorcentaje>
          <tarifa>${tarifaIva}</tarifa>
          <baseImponible>${baseImponible}</baseImponible>
          <valor>${valorIva}</valor>
        </impuesto>
      </impuestos>
    </detalle>
  </detalles>
  <infoAdicional>
    <campoAdicional nombre="CorreoEmisorSRI">sandra.celi@live.com</campoAdicional>
    <campoAdicional nombre="CorreoFacturacionCJ">facturacion.cjsuite@gmail.com</campoAdicional>
    <campoAdicional nombre="Email">${xmlEsc(buyer.email)}</campoAdicional>
    <campoAdicional nombre="WhatsApp">${xmlEsc(buyer.phone)}</campoAdicional>
    <campoAdicional nombre="CodigoEquipo">${xmlEsc(buyer.shortCode)}</campoAdicional>
    <campoAdicional nombre="Orden">${xmlEsc(orderId)}</campoAdicional>
  </infoAdicional>
</factura>`;

  return { claveAcceso, secuencial: String(secuencial).padStart(9, '0').slice(-9), xml };
}
