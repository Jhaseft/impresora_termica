'use strict';

// Resolucion de "impresoras logicas" e inventario de la estacion.
// Una impresora logica tiene un NOMBRE ("venta", "comanda", "barra"...) y
// apunta a una impresora fisica por cualquiera de los 3 modos.

// Convierte una entrada de config.printers en un target para transports.send().
function toTarget(p) {
  const t = { mode: p.mode || 'usb-printer' };
  if (p.os) t.name = p.os;        // usb-printer
  if (p.name && !p.os) t.name = p.name;
  if (p.ip) t.ip = p.ip;          // network
  if (p.port) t.port = p.port;
  if (p.vendorId) t.vendorId = p.vendorId; // usb-raw
  if (p.productId) t.productId = p.productId;
  return t;
}

// Decide a que impresora fisica va el trabajo.
// Prioridad: target explicito > printer (logico) > defaultPrinter > defaultTarget (legacy).
function resolveTarget(payload, config) {
  if (payload.target && payload.target.mode) return payload.target;

  const label = payload.printer || config.defaultPrinter;
  const list = config.printers || [];

  if (label) {
    const found = list.find((p) => String(p.name).toLowerCase() === String(label).toLowerCase());
    if (found) return toTarget(found);
    // Si no hay match pero existe una sola impresora, usarla.
    if (list.length === 1) return toTarget(list[0]);
    throw new Error(`Impresora logica '${label}' no configurada en agent.config.json`);
  }

  if (list.length) return toTarget(list[0]);
  if (config.defaultTarget && config.defaultTarget.mode) return config.defaultTarget;
  throw new Error('No se indico impresora (campo "printer" o "target") ni hay defaultPrinter configurado');
}

// Lista de impresoras logicas para exponer en /status y en el heartbeat.
function logicalPrinters(config) {
  return (config.printers || []).map((p) => ({
    name: p.name,
    mode: p.mode || 'usb-printer',
    os: p.os || null,
    ip: p.ip || null,
    default: p.name === config.defaultPrinter
  }));
}

module.exports = { resolveTarget, logicalPrinters, toTarget };
