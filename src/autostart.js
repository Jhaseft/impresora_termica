'use strict';

// Autoarranque en Windows: clave HKCU\...\Run (no requiere admin).
// Solo tiene sentido cuando corre empaquetado (.exe). En desarrollo no hace nada.

const { spawn } = require('child_process');
const log = require('./logger');

const RUN_KEY = 'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Run';
const VALUE_NAME = 'ThermalPrintAgent';

function enable() {
  if (!process.pkg) return; // en dev no auto-registrar
  const exe = process.execPath;
  const ps = spawn('reg.exe', [
    'add', RUN_KEY, '/v', VALUE_NAME, '/t', 'REG_SZ',
    '/d', `"${exe}"`, '/f'
  ], { windowsHide: true });
  ps.on('error', (e) => log.warn('No se pudo registrar autostart:', e.message));
  ps.on('close', (code) => {
    if (code === 0) log.info('Autostart registrado en HKCU Run.');
    else log.warn('reg add autostart salio con codigo', code);
  });
}

function disable() {
  const ps = spawn('reg.exe', ['delete', RUN_KEY, '/v', VALUE_NAME, '/f'], { windowsHide: true });
  ps.on('error', () => {});
}

module.exports = { enable, disable };
