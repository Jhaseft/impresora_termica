'use strict';

// Modo "network": socket TCP crudo a IP:9100 (RAW / JetDirect).

const net = require('net');

function print(buffer, target) {
  return new Promise((resolve, reject) => {
    const ip = target && target.ip;
    const port = (target && target.port) || 9100;
    if (!ip) return reject(new Error('Falta "ip" para modo network'));

    const socket = new net.Socket();
    let done = false;
    const finish = (err) => {
      if (done) return;
      done = true;
      try { socket.destroy(); } catch (_) {}
      err ? reject(err) : resolve();
    };

    socket.setTimeout(6000);
    socket.on('timeout', () => finish(new Error(`Timeout conectando a ${ip}:${port}`)));
    socket.on('error', (e) => finish(new Error(`Error TCP ${ip}:${port}: ${e.message}`)));

    socket.connect(port, ip, () => {
      socket.write(buffer, () => {
        // Pequeña espera para que la impresora drene antes de cerrar.
        socket.end();
      });
    });
    socket.on('close', () => finish());
  });
}

module.exports = { print };
