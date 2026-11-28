'use strict';

const fs = require('fs');
const path = require('path');

// Cuando corre empaquetado con pkg, process.pkg existe y execPath es el .exe.
// En ese caso el config vive JUNTO al .exe (no dentro del snapshot).
function baseDir() {
  if (process.pkg) {
    return path.dirname(process.execPath);
  }
  // En desarrollo: raiz del proyecto (un nivel arriba de src/)
  return path.join(__dirname, '..');
}

const DEFAULTS = {
  port: 9100,
  allowOrigins: ['*'],
  paperSize: '80',
  openDrawer: false,
  station: { token: '', name: 'Caja1' },
  cloud: { enabled: false, registerUrl: '', intervalSeconds: 30 },
  defaultPrinter: 'venta',
  printers: [
    { name: 'venta', mode: 'usb-printer', os: 'ZKP8008' },
    { name: 'comanda', mode: 'usb-printer', os: 'ZKP8008' }
  ],
  // Compatibilidad con la version anterior (si alguien aun manda target directo).
  defaultTarget: null
};

function configPath() {
  return path.join(baseDir(), 'agent.config.json');
}

function load() {
  const file = configPath();
  let fromFile = {};
  try {
    if (fs.existsSync(file)) {
      fromFile = JSON.parse(fs.readFileSync(file, 'utf8'));
    } else {
      // Crear uno por defecto la primera vez.
      fs.writeFileSync(file, JSON.stringify(DEFAULTS, null, 2), 'utf8');
      fromFile = DEFAULTS;
    }
  } catch (err) {
    // Config corrupto: usar defaults pero no reventar.
    fromFile = {};
  }
  return Object.assign({}, DEFAULTS, fromFile, { __path: file, __baseDir: baseDir() });
}

module.exports = { load, configPath, baseDir };
