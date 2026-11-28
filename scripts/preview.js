'use strict';

// Previsualiza el ticket renderizado como TEXTO (sin imprimir).
// Util para revisar el layout: node scripts/preview.js [venta|comanda] [80|58]
// Decodifica los bytes ESC/POS a algo legible, quitando los comandos de control.

const { render } = require('../src/escpos/render');

const format = process.argv[2] || 'venta';
const paperSize = process.argv[3] || '80';

const ventaPayload = {
  format: 'venta', paperSize,
  company: {
    name: 'OKTAVA', owner: 'HUGUIER LEE SANCHEZ DEL CASTILLO', taxId: '679490034',
    phone: '77958109', locality: 'Sacaba - Bolivia',
    address: ['AV VILLAZON KM 8 FRENTE A LA UDABOL AL COSTADO DE LA PASARELA']
  },
  receiptTitle: 'NOTA DE PEDIDO', receiptFooter: 'Gracias por su compra',
  ticket: {
    numero: 19332, pedido: 19, fecha: '2026-11-12 14:13:09', tipo: 'LOCAL',
    cajero: 'ANDRES', cliente: 'CONTROL TRIBUTARIO', clienteDoc: '99002', metodoPago: 'EFECTIVO',
    items: [
      { nombre: 'FANTA (190 ML)', cantidad: 2, precio: 3.0, descuento: 0, subtotal: 6.0 },
      { nombre: 'HAMBURGUESA ESPECIAL CON PAPAS FRITAS Y ENSALADA', cantidad: 1, precio: 25.0, descuento: 2.0, subtotal: 23.0 }
    ],
    subtotal: 31.0, descuento: 2.0, total: 29.0, cambio: 1.0,
    pagos: [{ label: 'EFECTIVO', amount: 30.0 }], son: 'Veintinueve 00/100 Bs.'
  }
};

const comandaPayload = {
  format: 'comanda', paperSize,
  company: { name: 'OKTAVA', locality: 'Sacaba - Bolivia' },
  ticket: {
    numero: 19, fecha: '12-11-2026 14:13:09', tipo: 'LOCAL',
    items: [
      { nombre: 'FANTA (190 ML)', cantidad: 2, precio: 3.0, total: 6.0 },
      { nombre: 'HAMBURGUESA ESPECIAL CON PAPAS', cantidad: 1, precio: 25.0, total: 25.0 }
    ]
  }
};

const buf = render(format === 'comanda' ? comandaPayload : ventaPayload);

// Decodificar a texto legible: dejamos bytes imprimibles + saltos de linea.
let out = '';
for (let i = 0; i < buf.length; i++) {
  const b = buf[i];
  if (b === 0x0a) out += '\n';
  else if (b === 0x1b || b === 0x1d) { // saltar comando ESC/GS corto
    // consumir el patron comun (cmd + 1-3 bytes). Simplificacion para preview.
    i += 2;
  } else if (b >= 0x20 && b < 0x7f) out += String.fromCharCode(b);
}
const width = paperSize === '58' ? 32 : 48;
console.log('+' + '-'.repeat(width) + '+');
out.split('\n').forEach((l) => console.log('|' + l.padEnd(width).slice(0, width) + '|'));
console.log('+' + '-'.repeat(width) + '+');
