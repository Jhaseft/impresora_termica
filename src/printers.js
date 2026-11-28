'use strict';

// Lista las impresoras instaladas en Windows (para que el cliente ayude a elegir).

const { spawn } = require('child_process');

function listInstalled() {
  return new Promise((resolve) => {
    const ps = spawn('powershell.exe', [
      '-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass',
      '-Command',
      "Get-Printer | Select-Object -ExpandProperty Name"
    ], { windowsHide: true });

    let out = '';
    ps.stdout.on('data', (d) => { out += d.toString(); });
    ps.on('error', () => resolve([]));
    ps.on('close', () => {
      const names = out
        .split(/\r?\n/)
        .map((s) => s.trim())
        .filter(Boolean);
      resolve(names);
    });
  });
}

module.exports = { listInstalled };
