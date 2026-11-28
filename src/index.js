'use strict';

const config = require('./config').load();
const log = require('./logger');
const { createServer } = require('./server');
const autostart = require('./autostart');
const tray = require('./tray');
const usbPrinter = require('./transports/usbPrinter');
const cloud = require('./cloud');

const HOST = '127.0.0.1'; // SOLO localhost por seguridad

let server;

function start() {
  server = createServer(config);

  server.on('error', (err) => {
    if (err.code === 'EADDRINUSE') {
      log.error(`Puerto ${config.port} ya esta en uso. Otra instancia corriendo?`);
    } else {
      log.error('Error del servidor:', err.message);
    }
    process.exit(1);
  });

  server.listen(config.port, HOST, () => {
    log.info(`ThermalPrintAgent escuchando en http://${HOST}:${config.port}`);
    log.info(`Estacion '${config.station && config.station.name}' | impresora por defecto '${config.defaultPrinter}' | papel ${config.paperSize}mm`);
    cloud.start(config);
  });
}

function restart() {
  log.info('Reiniciando servidor...');
  cloud.stop();
  if (server) server.close(() => start());
  else start();
}

function exit() {
  log.info('Saliendo.');
  cloud.stop();
  if (server) try { server.close(); } catch (_) {}
  process.exit(0);
}

// Registrar autostart (solo cuando corre como .exe)
autostart.enable();

// Pre-compilar rawprint.exe para que la 1ra impresion sea rapida.
usbPrinter.warmup();

start();

// Bandeja (opcional; headless si no esta systray2)
try {
  tray.setup({ config, restart, exit });
} catch (e) {
  log.warn('No se pudo iniciar la bandeja:', e.message);
}

process.on('uncaughtException', (e) => log.error('uncaughtException:', e.stack || e.message));
process.on('unhandledRejection', (e) => log.error('unhandledRejection:', (e && e.stack) || String(e)));
process.on('SIGINT', exit);
process.on('SIGTERM', exit);
