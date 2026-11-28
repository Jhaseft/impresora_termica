'use strict';

const usbPrinter = require('./usbPrinter');
const network = require('./network');
const usbRaw = require('./usbRaw');

const MODES = {
  'usb-printer': usbPrinter,
  'network': network,
  'usb-raw': usbRaw
};

// Envia el buffer ESC/POS por el transporte indicado en target.mode.
function send(buffer, target) {
  if (!target || !target.mode) {
    return Promise.reject(new Error('target.mode requerido (usb-printer | network | usb-raw)'));
  }
  const t = MODES[target.mode];
  if (!t) return Promise.reject(new Error(`Modo desconocido: ${target.mode}`));
  return t.print(buffer, target);
}

module.exports = { send };
