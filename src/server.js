'use strict';

const http = require('http');
const log = require('./logger');
const { render } = require('./escpos/render');
const { send } = require('./transports');
const { listInstalled } = require('./printers');
const { resolveTarget, logicalPrinters } = require('./station');

const VERSION = '1.0.0';
const PRINT_TIMEOUT_MS = 8000;

function createServer(config) {
  const allow = config.allowOrigins || ['*'];

  const server = http.createServer((req, res) => {
    const origin = req.headers.origin || '';
    setCors(res, origin, allow);

    if (req.method === 'OPTIONS') {
      res.writeHead(204);
      return res.end();
    }

    if (req.method === 'GET' && req.url === '/status') {
      return handleStatus(res, config);
    }

    if (req.method === 'POST' && req.url === '/print') {
      return handlePrint(req, res, config);
    }

    sendJson(res, 404, { ok: false, error: 'Ruta no encontrada' });
  });

  return server;
}

function setCors(res, origin, allow) {
  let value = '*';
  if (!allow.includes('*')) {
    value = allow.includes(origin) ? origin : allow[0] || '';
  }
  res.setHeader('Access-Control-Allow-Origin', value);
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  res.setHeader('Vary', 'Origin');
}

async function handleStatus(res, config) {
  let osPrinters = [];
  try { osPrinters = await listInstalled(); } catch (_) {}
  sendJson(res, 200, {
    ok: true,
    version: VERSION,
    station: { name: config.station && config.station.name, paired: !!(config.station && config.station.token) },
    printers: logicalPrinters(config), // impresoras logicas (venta, comanda, ...)
    osPrinters                         // impresoras reales detectadas en Windows
  });
}

function handlePrint(req, res, config) {
  let body = '';
  let tooBig = false;
  req.on('data', (chunk) => {
    body += chunk;
    if (body.length > 5 * 1024 * 1024) { // 5MB guard (logos base64)
      tooBig = true;
      req.destroy();
    }
  });
  req.on('end', async () => {
    if (tooBig) return sendJson(res, 413, { ok: false, error: 'Payload demasiado grande' });

    let payload;
    try { payload = JSON.parse(body || '{}'); } catch (e) {
      return sendJson(res, 400, { ok: false, error: 'JSON invalido: ' + e.message });
    }

    // Defaults desde config
    if (!payload.paperSize) payload.paperSize = config.paperSize;
    if (payload.openDrawer == null) payload.openDrawer = config.openDrawer;
    const copies = Math.max(1, Math.min(10, Number(payload.copies) || 1));

    // Resolver impresora fisica a partir de "printer" (logico) o "target".
    let target;
    try {
      target = resolveTarget(payload, config);
    } catch (e) {
      return sendJson(res, 400, { ok: false, error: e.message });
    }

    let buffer;
    try {
      buffer = render(payload);
    } catch (e) {
      log.error('Render fallo:', e.message);
      return sendJson(res, 400, { ok: false, error: 'Error armando ticket: ' + e.message });
    }

    try {
      await withTimeout(printCopies(buffer, target, copies), PRINT_TIMEOUT_MS);
      log.info(`Impreso OK format=${payload.format} mode=${target.mode} copies=${copies}`);
      sendJson(res, 200, { ok: true });
    } catch (e) {
      log.error(`Impresion fallo mode=${target && target.mode}:`, e.message);
      sendJson(res, 500, { ok: false, error: e.message });
    }
  });
  req.on('error', (e) => sendJson(res, 400, { ok: false, error: e.message }));
}

async function printCopies(buffer, target, copies) {
  for (let i = 0; i < copies; i++) {
    await send(buffer, target);
  }
}

function withTimeout(promise, ms) {
  return new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error(`Timeout de impresion (${ms}ms)`)), ms);
    promise.then((v) => { clearTimeout(t); resolve(v); },
                 (e) => { clearTimeout(t); reject(e); });
  });
}

function sendJson(res, code, obj) {
  const data = JSON.stringify(obj);
  res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(data);
}

module.exports = { createServer, VERSION };
