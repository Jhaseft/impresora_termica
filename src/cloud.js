'use strict';

// Registro/heartbeat SALIENTE hacia el backend de tu sistema (admin).
// Es opcional: solo corre si config.station.token y config.cloud.registerUrl
// estan definidos. La impresion sigue siendo LOCAL; esto solo le da al admin
// visibilidad (estacion online + inventario de impresoras) y permite nombrar
// y administrar las estaciones de forma centralizada.
//
// No bloquea ni tumba el agente si el backend no responde: solo loguea.

const os = require('os');
const log = require('./logger');
const { logicalPrinters } = require('./station');
const { listInstalled } = require('./printers');
const { VERSION } = require('./server');

let timer = null;

async function sendHeartbeat(config) {
  const url = config.cloud && config.cloud.registerUrl;
  const token = config.station && config.station.token;
  if (!url || !token) return;

  let osPrinters = [];
  try { osPrinters = await listInstalled(); } catch (_) {}

  const payload = {
    token,
    name: config.station.name,
    version: VERSION,
    host: os.hostname(),
    platform: `${os.platform()} ${os.release()}`,
    port: config.port,
    printers: logicalPrinters(config),
    osPrinters,
    ts: Date.now()
  };

  const controller = new AbortController();
  const to = setTimeout(() => controller.abort(), 6000);
  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
      body: JSON.stringify(payload),
      signal: controller.signal
    });
    if (!res.ok) log.warn(`Heartbeat: backend respondio ${res.status}`);
  } catch (e) {
    log.warn('Heartbeat fallo (se reintenta):', e.message);
  } finally {
    clearTimeout(to);
  }
}

function start(config) {
  const enabled = config.cloud && config.cloud.enabled;
  const url = config.cloud && config.cloud.registerUrl;
  const token = config.station && config.station.token;

  if (!enabled || !url || !token) {
    log.info('Modo local (sin heartbeat a backend). ' +
      (token ? '' : 'Falta station.token; ') +
      (url ? '' : 'falta cloud.registerUrl; ') +
      (enabled ? '' : 'cloud.enabled=false.'));
    return;
  }

  const every = Math.max(10, Number(config.cloud.intervalSeconds) || 30) * 1000;
  log.info(`Heartbeat ON -> ${url} como '${config.station.name}' cada ${every / 1000}s`);
  sendHeartbeat(config); // inmediato
  timer = setInterval(() => sendHeartbeat(config), every);
  if (timer.unref) timer.unref();
}

function stop() { if (timer) { clearInterval(timer); timer = null; } }

module.exports = { start, stop, sendHeartbeat };
