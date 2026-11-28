'use strict';

// Modo "usb-printer": enviar ESC/POS CRUDO (RAW) al spooler de Windows
// por NOMBRE de impresora. Usamos winspool.drv (datatype RAW, sin GDI).
//
// Estrategia rapida: compilamos UNA sola vez un pequeno rawprint.exe con
// csc.exe (incluido en .NET Framework, presente en todo Windows) y luego cada
// impresion solo lo ejecuta (~100ms). Antes usabamos Add-Type por invocacion,
// pero compilar C# cada vez tardaba ~13s y reventaba el timeout.
//
// Fallback: si no se encuentra csc.exe, usamos PowerShell + Add-Type (lento
// la 1ra vez pero funciona).

const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');
const { spawn } = require('child_process');
const { baseDir } = require('../config');
const log = require('../logger');

const CS_SOURCE = `
using System;
using System.IO;
using System.Runtime.InteropServices;
class Program {
  [StructLayout(LayoutKind.Sequential, CharSet=CharSet.Unicode)]
  class DOCINFOA { public string pDocName; public string pOutputFile; public string pDataType; }
  [DllImport("winspool.drv", EntryPoint="OpenPrinterW", SetLastError=true, CharSet=CharSet.Unicode)]
  static extern bool OpenPrinter(string src, out IntPtr h, IntPtr pd);
  [DllImport("winspool.drv", SetLastError=true)] static extern bool ClosePrinter(IntPtr h);
  [DllImport("winspool.drv", EntryPoint="StartDocPrinterW", SetLastError=true, CharSet=CharSet.Unicode)]
  static extern bool StartDocPrinter(IntPtr h, int level, [In] DOCINFOA di);
  [DllImport("winspool.drv", SetLastError=true)] static extern bool EndDocPrinter(IntPtr h);
  [DllImport("winspool.drv", SetLastError=true)] static extern bool StartPagePrinter(IntPtr h);
  [DllImport("winspool.drv", SetLastError=true)] static extern bool EndPagePrinter(IntPtr h);
  [DllImport("winspool.drv", SetLastError=true)] static extern bool WritePrinter(IntPtr h, byte[] b, int c, out int w);
  static int Main(string[] a) {
    if (a.Length < 2) { Console.Error.WriteLine("uso: rawprint <printer> <file>"); return 2; }
    try {
      byte[] bytes = File.ReadAllBytes(a[1]);
      IntPtr h;
      if (!OpenPrinter(a[0], out h, IntPtr.Zero)) throw new Exception("OpenPrinter fallo (impresora no encontrada): " + Marshal.GetLastWin32Error());
      try {
        var di = new DOCINFOA(); di.pDocName = "ESC/POS Ticket"; di.pDataType = "RAW";
        if (!StartDocPrinter(h, 1, di)) throw new Exception("StartDocPrinter fallo: " + Marshal.GetLastWin32Error());
        try {
          if (!StartPagePrinter(h)) throw new Exception("StartPagePrinter fallo: " + Marshal.GetLastWin32Error());
          int w; if (!WritePrinter(h, bytes, bytes.Length, out w)) throw new Exception("WritePrinter fallo: " + Marshal.GetLastWin32Error());
          EndPagePrinter(h);
        } finally { EndDocPrinter(h); }
      } finally { ClosePrinter(h); }
      return 0;
    } catch (Exception e) { Console.Error.WriteLine(e.Message); return 1; }
  }
}
`;

function findCsc() {
  const win = process.env.WINDIR || 'C:\\Windows';
  const candidates = [
    path.join(win, 'Microsoft.NET', 'Framework64', 'v4.0.30319', 'csc.exe'),
    path.join(win, 'Microsoft.NET', 'Framework', 'v4.0.30319', 'csc.exe')
  ];
  return candidates.find((p) => { try { return fs.existsSync(p); } catch (_) { return false; } });
}

let exePathCache = null;
let compiling = null;

// Compila (si hace falta) rawprint.exe y devuelve su ruta. Cachea el resultado.
function ensureExe() {
  if (exePathCache && fs.existsSync(exePathCache)) return Promise.resolve(exePathCache);
  if (compiling) return compiling;

  const outExe = path.join(baseDir(), 'rawprint.exe');
  if (fs.existsSync(outExe)) { exePathCache = outExe; return Promise.resolve(outExe); }

  const csc = findCsc();
  if (!csc) return Promise.reject(new Error('CSC_NOT_FOUND'));

  compiling = new Promise((resolve, reject) => {
    const srcFile = path.join(os.tmpdir(), 'tpa-rawprint.cs');
    try { fs.writeFileSync(srcFile, CS_SOURCE, 'utf8'); } catch (e) { return reject(e); }

    const cp = spawn(csc, ['/nologo', '/target:exe', `/out:${outExe}`, srcFile], { windowsHide: true });
    let err = '';
    cp.stderr.on('data', (d) => { err += d.toString(); });
    cp.stdout.on('data', (d) => { err += d.toString(); });
    cp.on('error', (e) => { compiling = null; reject(e); });
    cp.on('close', (code) => {
      compiling = null;
      try { fs.unlinkSync(srcFile); } catch (_) {}
      if (code === 0 && fs.existsSync(outExe)) {
        exePathCache = outExe;
        log.info('rawprint.exe compilado en', outExe);
        resolve(outExe);
      } else {
        reject(new Error('csc fallo: ' + (err.trim() || 'codigo ' + code)));
      }
    });
  });
  return compiling;
}

// Pre-compila al arrancar para que la 1ra impresion ya sea rapida.
function warmup() {
  ensureExe().catch((e) => {
    if (e.message === 'CSC_NOT_FOUND') log.warn('csc.exe no encontrado; usare PowerShell (mas lento) para usb-printer.');
    else log.warn('No se pudo precompilar rawprint.exe:', e.message);
  });
}

function print(buffer, target) {
  const name = target && target.name;
  if (!name) return Promise.reject(new Error('Falta "name" de impresora para modo usb-printer'));

  const dataFile = path.join(os.tmpdir(), `tpa-${crypto.randomBytes(6).toString('hex')}.bin`);
  try { fs.writeFileSync(dataFile, buffer); } catch (e) { return Promise.reject(e); }

  return ensureExe()
    .then((exe) => runExe(exe, name, dataFile))
    .catch((e) => {
      if (e.message === 'CSC_NOT_FOUND') return runPowershellFallback(name, dataFile);
      throw e;
    })
    .finally(() => cleanup(dataFile));
}

function runExe(exe, name, dataFile) {
  return new Promise((resolve, reject) => {
    const cp = spawn(exe, [name, dataFile], { windowsHide: true });
    let err = '';
    cp.stderr.on('data', (d) => { err += d.toString(); });
    cp.on('error', (e) => reject(new Error('No se pudo ejecutar rawprint.exe: ' + e.message)));
    cp.on('close', (code) => code === 0 ? resolve() : reject(new Error(err.trim() || `rawprint.exe codigo ${code}`)));
  });
}

// Fallback lento (sin csc): PowerShell + Add-Type.
function runPowershellFallback(name, dataFile) {
  const script = `
$ErrorActionPreference='Stop'
Add-Type -TypeDefinition @"
using System;using System.IO;using System.Runtime.InteropServices;
public class RP{
[StructLayout(LayoutKind.Sequential,CharSet=CharSet.Unicode)] public class D{public string a;public string b;public string c;}
[DllImport("winspool.drv",EntryPoint="OpenPrinterW",SetLastError=true,CharSet=CharSet.Unicode)] public static extern bool O(string s,out IntPtr h,IntPtr p);
[DllImport("winspool.drv",SetLastError=true)] public static extern bool C(IntPtr h);
[DllImport("winspool.drv",EntryPoint="StartDocPrinterW",SetLastError=true,CharSet=CharSet.Unicode)] public static extern bool SD(IntPtr h,int l,[In]D d);
[DllImport("winspool.drv",SetLastError=true)] public static extern bool ED(IntPtr h);
[DllImport("winspool.drv",SetLastError=true)] public static extern bool SP(IntPtr h);
[DllImport("winspool.drv",SetLastError=true)] public static extern bool EP(IntPtr h);
[DllImport("winspool.drv",SetLastError=true)] public static extern bool W(IntPtr h,byte[] b,int c,out int w);
public static void S(string pr,string f){byte[] by=File.ReadAllBytes(f);IntPtr h;if(!O(pr,out h,IntPtr.Zero))throw new Exception("OpenPrinter "+Marshal.GetLastWin32Error());var d=new D();d.a="Ticket";d.c="RAW";SD(h,1,d);SP(h);int w;W(h,by,by.Length,out w);EP(h);ED(h);C(h);}
}
"@
[RP]::S('${name.replace(/'/g, "''")}','${dataFile.replace(/\\/g, '\\\\')}')
`;
  return new Promise((resolve, reject) => {
    const cp = spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command', script], { windowsHide: true });
    let err = '';
    cp.stderr.on('data', (d) => { err += d.toString(); });
    cp.on('error', (e) => reject(new Error('PowerShell fallback fallo: ' + e.message)));
    cp.on('close', (code) => code === 0 ? resolve() : reject(new Error(err.trim() || `PowerShell codigo ${code}`)));
  });
}

function cleanup(file) { try { fs.unlinkSync(file); } catch (_) {} }

module.exports = { print, warmup };
