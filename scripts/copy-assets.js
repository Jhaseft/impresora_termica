'use strict';

// postbuild: deja dist/ como un KIT autocontenido y portable:
//   dist/ThermalPrintAgent.exe   (lo genera pkg)
//   dist/agent.config.json       (template editable; no pisa uno ya configurado)
//   dist/INSTALAR.bat etc.       (doble clic)
//   dist/scripts/*.ps1           (los usan los .bat)
// Así se copia dist/ a cualquier PC y funciona: editar config + doble clic INSTALAR.

const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const dist = path.join(root, 'dist');
if (!fs.existsSync(dist)) fs.mkdirSync(dist, { recursive: true });

function copy(src, dst, { overwrite = true } = {}) {
  if (!fs.existsSync(src)) return;
  if (!overwrite && fs.existsSync(dst)) { console.log('  (ya existe, no se pisa)', path.basename(dst)); return; }
  fs.copyFileSync(src, dst);
  console.log('  copiado', path.relative(root, dst));
}

// Config: SIEMPRE el template (sin token), para no subir secretos a git. En cada
// PC se edita este dist/agent.config.json con su token. (El build solo corre en
// el dev; en las cajas no se reconstruye, así que no pisa nada ya configurado.)
copy(path.join(root, 'agent.config.example.json'), path.join(dist, 'agent.config.json'));
copy(path.join(root, 'agent.config.example.json'), path.join(dist, 'agent.config.example.json'));

// Lanzadores de doble clic.
for (const bat of ['INSTALAR.bat', 'DESINSTALAR.bat', 'VER-ESTADO.bat', 'REINICIAR.bat']) {
  copy(path.join(root, bat), path.join(dist, bat));
}

// README (referencia).
copy(path.join(root, 'README.md'), path.join(dist, 'README.md'));

// scripts/*.ps1 (+ nssm.exe si lo pusiste para instalar offline).
const srcScripts = path.join(root, 'scripts');
const dstScripts = path.join(dist, 'scripts');
if (!fs.existsSync(dstScripts)) fs.mkdirSync(dstScripts, { recursive: true });
for (const f of fs.readdirSync(srcScripts)) {
  if (f === 'copy-assets.js' || f === 'preview.js') continue; // solo de build/dev
  copy(path.join(srcScripts, f), path.join(dstScripts, f));
}

console.log('Kit listo en dist/.');
