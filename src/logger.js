'use strict';

const fs = require('fs');
const path = require('path');
const { baseDir } = require('./config');

const LOG_DIR = path.join(baseDir(), 'logs');
const LOG_FILE = path.join(LOG_DIR, 'agent.log');
const MAX_BYTES = 1024 * 1024; // 1 MB -> rota

function ensureDir() {
  try {
    if (!fs.existsSync(LOG_DIR)) fs.mkdirSync(LOG_DIR, { recursive: true });
  } catch (_) { /* ignore */ }
}

function rotateIfNeeded() {
  try {
    const st = fs.statSync(LOG_FILE);
    if (st.size > MAX_BYTES) {
      const bak = path.join(LOG_DIR, 'agent.1.log');
      try { fs.unlinkSync(bak); } catch (_) {}
      fs.renameSync(LOG_FILE, bak);
    }
  } catch (_) { /* no existe aun */ }
}

function write(level, args) {
  ensureDir();
  rotateIfNeeded();
  const ts = new Date().toISOString();
  const msg = args
    .map((a) => (typeof a === 'string' ? a : safeJson(a)))
    .join(' ');
  const line = `[${ts}] ${level} ${msg}\n`;
  try { fs.appendFileSync(LOG_FILE, line); } catch (_) {}
  // Tambien a consola (util en desarrollo y en la ventana oculta)
  const out = level === 'ERROR' ? process.stderr : process.stdout;
  try { out.write(line); } catch (_) {}
}

function safeJson(o) {
  try { return JSON.stringify(o); } catch (_) { return String(o); }
}

module.exports = {
  info: (...a) => write('INFO ', a),
  warn: (...a) => write('WARN ', a),
  error: (...a) => write('ERROR', a),
  LOG_FILE
};
