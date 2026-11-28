'use strict';

// Icono en la bandeja del sistema. Usa el modulo opcional "systray2" si esta
// disponible; si no, corre headless (sin icono) sin romper el agente.
// Menu: Estado | Abrir config | Reiniciar | Salir.

const { spawn } = require('child_process');
const log = require('./logger');

// PNG 16x16 transparente base64 (placeholder). systray2 pide un icono.
const ICON_B64 =
  'iVBORw0KGgoAAAANSUhEUgAAABAAAAAQCAYAAAAf8/9hAAAAKUlEQVR4nGNgGAWjYBSMglEw' +
  'CkbBKBgFo2AUjIJRMApGwSgYBYMFAAk8AAH8V1gYAAAAAElFTkSuQmCC';

function setup(ctx) {
  let SysTray;
  try {
    SysTray = require('systray2').default || require('systray2');
  } catch (_) {
    log.info('Bandeja no disponible (modulo systray2 ausente); corriendo headless.');
    return null;
  }

  const itemStatus = { title: 'Estado', tooltip: '', checked: false, enabled: true };
  const itemConfig = { title: 'Abrir config', tooltip: '', checked: false, enabled: true };
  const itemRestart = { title: 'Reiniciar', tooltip: '', checked: false, enabled: true };
  const itemExit = { title: 'Salir', tooltip: '', checked: false, enabled: true };

  const systray = new SysTray({
    menu: {
      icon: ICON_B64,
      isTemplateIcon: false,
      title: 'ThermalPrintAgent',
      tooltip: `Agente de impresion (puerto ${ctx.config.port})`,
      items: [itemStatus, itemConfig, itemRestart, itemExit]
    },
    debug: false,
    copyDir: true
  });

  systray.onClick((action) => {
    switch (action.seq_id) {
      case 0: // Estado
        openUrl(`http://127.0.0.1:${ctx.config.port}/status`);
        break;
      case 1: // Abrir config
        openFile(ctx.config.__path);
        break;
      case 2: // Reiniciar
        ctx.restart && ctx.restart();
        break;
      case 3: // Salir
        systray.kill(false);
        ctx.exit && ctx.exit();
        break;
    }
  });

  systray.ready().then(() => log.info('Bandeja lista.')).catch((e) => log.warn('Bandeja fallo:', e.message));
  return systray;
}

function openUrl(url) {
  spawn('cmd', ['/c', 'start', '', url], { windowsHide: true, detached: true });
}
function openFile(file) {
  spawn('cmd', ['/c', 'start', '', file], { windowsHide: true, detached: true });
}

module.exports = { setup };
