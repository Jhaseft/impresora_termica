'use strict';

// Modo "usb-raw": hablar directo al dispositivo USB sin driver (libusb).
// Requiere que el dispositivo use WinUSB/libusb (ej: instalado con Zadig),
// porque Windows no deja abrir un endpoint que ya tiene el driver de impresora.
// La dependencia "usb" es OPCIONAL y se carga de forma perezosa.

function parseId(v) {
  if (typeof v === 'number') return v;
  if (typeof v === 'string') return parseInt(v, v.toLowerCase().startsWith('0x') ? 16 : 10);
  return NaN;
}

function print(buffer, target) {
  return new Promise((resolve, reject) => {
    let usb;
    try {
      usb = require('usb');
    } catch (e) {
      return reject(new Error('Modo usb-raw no disponible: falta el modulo nativo "usb". ' +
        'Instala con "npm i usb" y libera el dispositivo con Zadig (WinUSB).'));
    }

    const vid = parseId(target && target.vendorId);
    const pid = parseId(target && target.productId);
    if (isNaN(vid) || isNaN(pid)) {
      return reject(new Error('usb-raw requiere vendorId y productId validos (ej 0x0456 / 0x0808)'));
    }

    const dev = usb.findByIds(vid, pid);
    if (!dev) return reject(new Error(`Dispositivo USB ${hex(vid)}:${hex(pid)} no encontrado`));

    let iface, outEp;
    try {
      dev.open();
      iface = dev.interfaces[0];
      if (iface.isKernelDriverActive && iface.isKernelDriverActive()) {
        try { iface.detachKernelDriver(); } catch (_) {}
      }
      iface.claim();
      outEp = iface.endpoints.find((ep) => ep.direction === 'out');
      if (!outEp) throw new Error('No se encontro endpoint de salida (OUT)');
    } catch (e) {
      try { dev.close(); } catch (_) {}
      return reject(new Error('No se pudo abrir el dispositivo USB: ' + e.message));
    }

    outEp.transfer(buffer, (err) => {
      try { iface.release(true, () => dev.close()); } catch (_) { try { dev.close(); } catch (_) {} }
      if (err) reject(new Error('Error enviando al USB: ' + err.message));
      else resolve();
    });
  });
}

function hex(n) { return '0x' + Number(n).toString(16).padStart(4, '0'); }

module.exports = { print };
