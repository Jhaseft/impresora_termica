'use strict';

// Constructor de bytes ESC/POS puro (sin dependencias nativas).
// Desacoplado del transporte: produce un Buffer que luego se envia por
// usb-printer (spooler RAW), network (tcp) o usb-raw (libusb).

const ESC = 0x1b;
const GS = 0x1d;

// Mapa Unicode -> byte en code page 858 (CP858, superset de CP850 con el euro).
// Cubre los caracteres de espanol mas comunes. Lo que no este en el mapa
// cae a '?' para no mandar bytes basura a la impresora.
const CP858 = {
  'á': 0xa0, // á
  'é': 0x82, // é
  'í': 0xa1, // í
  'ó': 0xa2, // ó
  'ú': 0xa3, // ú
  'ñ': 0xa4, // ñ
  'Ñ': 0xa5, // Ñ
  'Á': 0xb5, // Á
  'É': 0x90, // É
  'Í': 0xd6, // Í
  'Ó': 0xe0, // Ó
  'Ú': 0xe9, // Ú
  'ü': 0x81, // ü
  'Ü': 0x9a, // Ü
  '¿': 0xa8, // ¿
  '¡': 0xad, // ¡
  '°': 0xf8, // °
  'ª': 0xa6, // ª
  'º': 0xa7, // º
  '€': 0xd5, // €
  'à': 0x85, // à
  'è': 0x8a, // è
  '«': 0xae, // «
  '»': 0xaf  // »
};

function encodeText(str) {
  const out = [];
  for (const ch of String(str)) {
    const code = ch.codePointAt(0);
    if (code < 0x80) {
      out.push(code);
    } else if (CP858[ch] !== undefined) {
      out.push(CP858[ch]);
    } else {
      out.push(0x3f); // '?'
    }
  }
  return Buffer.from(out);
}

class Builder {
  constructor() {
    this.chunks = [];
    this.init();
  }

  raw(buf) {
    this.chunks.push(Buffer.isBuffer(buf) ? buf : Buffer.from(buf));
    return this;
  }

  init() {
    // ESC @  -> reset; ESC t 19 -> code page 858
    return this.raw([ESC, 0x40]).raw([ESC, 0x74, 19]);
  }

  text(str) { return this.raw(encodeText(str)); }

  // Linea de texto + salto
  line(str = '') { return this.text(str).raw([0x0a]); }

  feed(n = 1) { return this.raw([ESC, 0x64, n & 0xff]); }

  align(mode) {
    // 0 left, 1 center, 2 right
    const n = mode === 'center' ? 1 : mode === 'right' ? 2 : 0;
    return this.raw([ESC, 0x61, n]);
  }

  bold(on) { return this.raw([ESC, 0x45, on ? 1 : 0]); }

  // GS ! n  -> tamanio. bits altos = alto, bits bajos = ancho.
  // 0x00 normal, 0x11 doble alto+ancho, 0x01 doble ancho, 0x10 doble alto.
  size(n) { return this.raw([GS, 0x21, n & 0xff]); }
  sizeNormal() { return this.size(0x00); }
  sizeDouble() { return this.size(0x11); }
  sizeDoubleHeight() { return this.size(0x01); }

  underline(on) { return this.raw([ESC, 0x2d, on ? 1 : 0]); }

  // Abrir caja registradora: ESC p m t1 t2
  openDrawer() { return this.raw([ESC, 0x70, 0x00, 0x19, 0xfa]); }

  // GS V 66 0 -> feed + corte parcial (el mas compatible). Alimentamos antes.
  cut() { return this.feed(3).raw([GS, 0x56, 0x42, 0x00]); }

  build() { return Buffer.concat(this.chunks); }
}

module.exports = { Builder, encodeText };
