'use strict';

// postbuild: deja dist/ como un KIT autocontenido y portable (todo plano):
//   dist/ThermalPrintAgent.exe   (lo genera pkg)
//   dist/agent.config.json       (template sin token; se edita por PC)
//   dist/INSTALAR.bat etc.       (doble clic)
//   dist/*.ps1                   (motor de los .bat)
// Fuente de las plantillas: installer/. Así se copia dist/ a cualquier PC y
// funciona: editar config + doble clic INSTALAR.

const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const dist = path.join(root, 'dist');
if (!fs.existsSync(dist)) fs.mkdirSync(dist, { recursive: true });

function copy(src, dst) {
  if (!fs.existsSync(src)) return;
  fs.copyFileSync(src, dst);
  console.log('  copiado', path.relative(root, dst));
}

// Plantillas de despliegue (installer/*) -> dist/ (plano).
const installer = path.join(root, 'installer');
if (fs.existsSync(installer)) {
  for (const f of fs.readdirSync(installer)) {
    copy(path.join(installer, f), path.join(dist, f));
  }
}

// Config template (sin token) + README.
copy(path.join(root, 'agent.config.example.json'), path.join(dist, 'agent.config.json'));
copy(path.join(root, 'agent.config.example.json'), path.join(dist, 'agent.config.example.json'));
copy(path.join(root, 'README.md'), path.join(dist, 'README.md'));

console.log('Kit listo en dist/.');
