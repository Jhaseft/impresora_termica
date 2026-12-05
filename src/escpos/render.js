'use strict';

const { Builder } = require('./builder');

// Ancho en caracteres segun papel (fuente A).
function widthFor(paperSize) {
  return String(paperSize) === '58' ? 32 : 48;
}

function money(v) {
  const n = Number(v);
  return (isNaN(n) ? 0 : n).toFixed(2);
}

// Parte una cadena larga en lineas de ancho maximo, respetando palabras.
function wrap(str, width) {
  const words = String(str == null ? '' : str).split(/\s+/).filter(Boolean);
  const lines = [];
  let cur = '';
  for (const w of words) {
    if (w.length > width) {
      // palabra mas larga que la linea: cortar duro
      if (cur) { lines.push(cur); cur = ''; }
      for (let i = 0; i < w.length; i += width) lines.push(w.slice(i, i + width));
      continue;
    }
    if (!cur) cur = w;
    else if ((cur + ' ' + w).length <= width) cur += ' ' + w;
    else { lines.push(cur); cur = w; }
  }
  if (cur) lines.push(cur);
  return lines.length ? lines : [''];
}

// left ....... right ajustado al ancho. Si no caben, el right manda.
function leftRight(left, right, width) {
  left = String(left);
  right = String(right);
  const space = width - left.length - right.length;
  if (space >= 1) return left + ' '.repeat(space) + right;
  // No cabe en una linea: cortar la izquierda.
  const keep = Math.max(0, width - right.length - 1);
  return left.slice(0, keep) + ' ' + right;
}

function hr(width) { return '-'.repeat(width); }

// Bloque derecho tipo "SUBTOTAL:       6.00" alineado al borde derecho.
function rightBlock(label, value, width, labelWidth = 12) {
  const l = String(label).padEnd(labelWidth);
  const v = String(value);
  const text = l + v;
  return text.padStart(width);
}

// ---------- VENTA ("NOTA DE PEDIDO") ----------
function renderVenta(payload, width) {
  const b = new Builder();
  const c = payload.company || {};
  const t = payload.ticket || {};

  b.align('center');

  // Logo opcional (PNG monocromo en base64). Implementacion best-effort:
  // si viene, lo ignoramos silenciosamente salvo que exista raster helper.
  // (Dejado como mejora futura; la mayoria de tickets usan solo texto.)

  b.bold(true).sizeDouble().line(c.name || '');
  b.sizeNormal().bold(false);
  if (c.owner) b.line(c.owner);
  for (const addr of (c.address || [])) {
    for (const ln of wrap(addr, width)) b.line(ln);
  }
  if (c.phone) b.line('TELEFONO: ' + c.phone);
  if (c.locality) b.line(c.locality);

  if (payload.receiptTitle) b.bold(true).line(payload.receiptTitle).bold(false);

  b.align('left');
  b.line(hr(width));
  if (c.taxId) b.line('NIT: ' + c.taxId);
  b.bold(true).line('VENTA N: ' + (t.numero != null ? t.numero : '')).bold(false);
  b.line(hr(width));

  if (t.fecha) b.line('Fecha: ' + t.fecha);
  if (t.clienteDoc) b.line('NIT/CI: ' + t.clienteDoc);
  if (t.cliente) b.line('Nombre: ' + t.cliente);
  if (t.metodoPago) b.line('Metodo pago: ' + t.metodoPago);
  if (t.pedido != null) b.line('N Pedido: ' + t.pedido);
  if (t.tipo) b.line('Tipo: ' + t.tipo);
  if (t.nota) {
    for (const ln of wrap('Obs: ' + t.nota, width)) b.line(ln);
  }
  b.line(hr(width));

  for (const it of (t.items || [])) {
    for (const ln of wrap(it.nombre, width)) b.line(ln);
    let left = `${it.cantidad} X ${money(it.precio)}`;
    if (Number(it.descuento) > 0) left += ` - ${money(it.descuento)}`;
    b.line(leftRight(left, money(it.subtotal), width));
  }
  b.line(hr(width));

  b.line(rightBlock('SUBTOTAL:', money(t.subtotal), width));
  if (Number(t.descuento) > 0) b.line(rightBlock('DESCUENTO:', money(t.descuento), width));
  b.bold(true).line(rightBlock('TOTAL:', money(t.total), width)).bold(false);

  for (const p of (t.pagos || [])) {
    b.line(rightBlock(String(p.label || '').toUpperCase() + ':', money(p.amount), width));
  }
  if (Number(t.cambio) > 0) b.line(rightBlock('CAMBIO:', money(t.cambio), width));

  if (t.son) {
    b.line('');
    for (const ln of wrap('Son: ' + t.son, width)) b.line(ln);
  }
  if (t.cajero) b.line('Responsable: ' + t.cajero);

  if (payload.receiptFooter) {
    b.align('center').line('').line(payload.receiptFooter).align('left');
  }

  if (payload.openDrawer) b.openDrawer();
  b.cut();
  return b.build();
}

// ---------- COMANDA (cocina) ----------
function renderComanda(payload, width) {
  const b = new Builder();
  const c = payload.company || {};
  const t = payload.ticket || {};

  b.align('center').bold(true).sizeDouble().line(c.name || '');
  b.sizeNormal().bold(false);
  if (c.locality) b.line(c.locality);

  b.align('left').line(hr(width));
  if (t.fecha) b.line('FECHA: ' + t.fecha);
  b.bold(true);
  if (t.tipo) b.line('TIPO: ' + t.tipo);
  b.line('N. COMANDA: ' + (t.numero != null ? t.numero : ''));
  b.bold(false);
  b.line(hr(width));

  // Cabecera de columnas
  b.bold(true);
  b.line(leftRight('CANT DESCRIPCION', 'PRECIO  TOTAL', width));
  b.bold(false);

  for (const it of (t.items || [])) {
    const lines = wrap(it.nombre, width - 6);
    const first = lines.shift() || '';
    const left = `${String(it.cantidad).padEnd(4)} ${first}`;
    const right = `${money(it.precio)}  ${money(it.total)}`;
    b.line(leftRight(left, right, width));
    for (const ln of lines) b.line('     ' + ln);
  }

  if (t.nota) {
    b.line(hr(width));
    b.bold(true).line('OBSERVACIONES:').bold(false);
    for (const ln of wrap(t.nota, width)) b.line(ln);
  }

  b.cut();
  return b.build();
}

function render(payload) {
  const width = widthFor(payload.paperSize);
  if (payload.format === 'comanda') return renderComanda(payload, width);
  return renderVenta(payload, width);
}

module.exports = { render, widthFor, wrap, leftRight, money, rightBlock, hr };
