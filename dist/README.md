# ThermalPrintAgent

Servicio local de impresión térmica **ESC/POS** para punto de venta en Windows.
Corre en la PC de la caja, escucha en `127.0.0.1:9100`, recibe el ticket por HTTP
y lo imprime en una térmica de **80mm / 58mm** con **corte de papel** automático.
Diseñado para la **ZKTeco ZKP8008**, pero sirve con cualquier clon ESC/POS.

---

## Índice
1. [Cómo funciona](#cómo-funciona)
2. [¿Pesa en la PC?](#pesa-en-la-pc)
3. [Impresora detectada en esta PC](#impresora-detectada-en-esta-pc)
4. [Modos de conexión](#modos-de-conexión)
5. [Configuración (`agent.config.json`)](#configuración-agentconfigjson)
6. [Correr en desarrollo](#correr-en-desarrollo)
7. [Estructura del proyecto](#estructura-del-proyecto)
8. [Empaquetar a `.exe`](#empaquetar-a-exe)
9. [Instalar como servicio (NSSM)](#instalar-como-servicio-nssm)
10. [Administración (todo doble clic en el kit)](#administración-todo-doble-clic-en-el-kit)
11. [Contrato HTTP](#contrato-http)
12. [Integración con el sistema (heartbeat)](#integración-con-el-sistema-heartbeat)
13. [Instalar en una PC (cero código, doble clic)](#instalar-en-una-pc-cero-código-doble-clic)
13. [Logs](#logs)

---

## Cómo funciona

```
PC de la caja                                  Tu sistema (admin + backend)
─────────────                                  ────────────────────────────
Navegador (POS) ──POST /print──► Agent.exe ──► Impresora térmica (USB o red)
                 127.0.0.1:9100     │
                                    └── heartbeat (opcional, Bearer token) ──►
                                        POST /api/print-agents/heartbeat
                                        (el admin ve la caja ONLINE + sus impresoras)
```

- La impresión es **LOCAL**: el navegador de ESA caja habla con `127.0.0.1:9100`.
- El **heartbeat** es opcional: solo le da al admin visibilidad (estación online +
  inventario de impresoras). Si lo apagas, la impresión sigue funcionando igual.
- Los navegadores permiten `https://tu-web → http://127.0.0.1` (localhost está exento
  del bloqueo de *mixed content*), así que funciona aunque tu web sea HTTPS.

---

## ¿Pesa en la PC?

**Casi nada.** Es un servicio Node en reposo:

| Recurso | En reposo | Al imprimir |
|---|---|---|
| RAM | ~40–60 MB (un proceso) | igual |
| CPU | ~0% (solo escucha + heartbeat cada 30s) | pico de ~100 ms (lanza `rawprint.exe`) |

No ralentiza la PC ni se nota. Corriendo como servicio es **invisible** (sin ventana).

---

## Impresora detectada en esta PC

| Dato | Valor |
|---|---|
| Nombre en Windows (`usb-printer`) | `ZKP8008` |
| Dispositivo USB | STMicroelectronics USB POS Printer |
| VID / PID (`usb-raw`) | `0x0456` / `0x0808` |

El modo por defecto es `usb-printer` → RAW al spooler por nombre `ZKP8008`.

---

## Modos de conexión

Cada impresora **lógica** de `printers[]` apunta a una impresora física por uno de 3 modos:

- **`usb-printer`** — impresora instalada con driver. Envía ESC/POS **RAW** al spooler
  vía `winspool.drv` (sin módulos nativos). **← el que funciona ahora.** Campo clave: `os`.
- **`network`** — socket TCP a `IP:9100`. La impresora debe tener IP en la red. Campos: `ip`, `port`.
- **`usb-raw`** — libusb directo por `vendorId/productId`. Requiere liberar el dispositivo
  con **Zadig** (WinUSB) y `npm i usb`. Frágil; úsalo solo si no puedes instalar driver.

### Cómo obtener el `os` (nombre de la impresora en Windows)
Es el nombre EXACTO que aparece en Windows. Lo sacas con cualquiera de:
- Doble clic en `VER-ESTADO.bat` (lista las impresoras al final) o corre `printers.ps1`.
- PowerShell: `Get-Printer | Select-Object Name`
- Configuración → Bluetooth y dispositivos → Impresoras y escáneres
- Con el agente corriendo: `GET http://127.0.0.1:9100/status` → array `osPrinters`

### Red / WiFi (modo `network`)
- La PC del agente y la impresora **deben estar en la misma red local (mismo router)**.
  Da igual que una esté por cable y la otra por WiFi; lo que importa es el **mismo router/subred**.
- **No** sirve si están en redes distintas o por internet: la IP de la impresora es **privada**
  (`192.168.x.x`) y no es alcanzable desde afuera (necesitarías VPN, no recomendado).
- **Cómo obtener la IP de la impresora:** imprime su página de autoprueba (mantén **FEED** al
  encender, o combo de botones), o míralo en el panel del router (tabla DHCP). **Dale IP fija**
  (reserva DHCP) para que no cambie.
- Ejemplo (comanda en una impresora de cocina en red):
  ```json
  { "name": "comanda", "mode": "network", "ip": "192.168.0.50", "port": 9100 }
  ```

---

## Configuración (`agent.config.json`)

Va **junto al `.exe`**. En el repo se versiona `agent.config.example.json`: cópialo a
`agent.config.json` y edítalo por máquina (el real está gitignoreado para no subir tokens).

```json
{
  "port": 9100,
  "allowOrigins": ["*"],
  "paperSize": "80",
  "openDrawer": false,

  "station": { "token": "OKT-XXXX-XXXX", "name": "Caja1" },

  "cloud": {
    "enabled": true,
    "registerUrl": "https://tu-sistema.com/api/print-agents/heartbeat",
    "intervalSeconds": 30
  },

  "defaultPrinter": "venta",
  "printers": [
    { "name": "venta",   "mode": "usb-printer", "os": "ZKP8008" },
    { "name": "comanda", "mode": "usb-printer", "os": "ZKP8008" }
  ]
}
```

| Campo | Qué es |
|---|---|
| `port` | Puerto local donde escucha (default 9100). |
| `allowOrigins` | Orígenes CORS permitidos. `["*"]` acepta todos (es localhost, es seguro). |
| `paperSize` | Ancho por defecto: `"80"` (48 car.) o `"58"` (32 car.). |
| `openDrawer` | Abrir cajón de dinero al imprimir (si la impresora lo soporta). |
| `station.name` | Nombre de la caja que verás en el admin (ej. `Caja1`). |
| `station.token` | Token generado en tu admin (Configuración → Impresora → Crear estación). |
| `cloud.enabled` | `true` = manda heartbeat al backend. `false` = modo local puro (sin nube). |
| `cloud.registerUrl` | URL del heartbeat de tu sistema (`.../api/print-agents/heartbeat`). |
| `cloud.intervalSeconds` | Cada cuánto manda el heartbeat (default 30s). |
| `defaultPrinter` | Impresora lógica usada si el request no manda `printer` ni `target`. |
| `printers[]` | Impresoras **lógicas** (ver abajo). |

**`printers[]` — una entrada por impresora lógica:**
- `name` → el nombre lógico que tú eliges (`venta`, `comanda`, `barra`…). La web imprime con
  `"printer": "venta"` y el agente busca por este `name`. Puedes tener varias apuntando a la
  misma o a distintas impresoras físicas.
- `mode` → `usb-printer` | `network` | `usb-raw` (ver [Modos de conexión](#modos-de-conexión)).
- `os` → nombre en Windows (solo `usb-printer`).
- `ip` / `port` → solo `network`.
- `vendorId` / `productId` → solo `usb-raw`.

---

## Correr en desarrollo

```powershell
npm install
npm start
```

Previsualizar el layout sin imprimir:
```powershell
node scripts/preview.js venta 80
node scripts/preview.js comanda 80
node scripts/preview.js venta 58
```

Probar imprimiendo (con el agente corriendo):
```powershell
Invoke-RestMethod http://127.0.0.1:9100/status
Invoke-RestMethod -Uri http://127.0.0.1:9100/print -Method Post -ContentType 'application/json' -Body (Get-Content test-venta.json -Raw)
```

---

## Estructura del proyecto

```
src/                     código del agente (lo que se empaqueta en el .exe)
  server.js              servidor HTTP (/status, /print, CORS)
  escpos/                builder.js (bytes ESC/POS) + render.js (layout venta/comanda)
  transports/            usb-printer | network | usb-raw
  station.js cloud.js config.js printers.js autostart.js tray.js logger.js
installer/               PLANTILLAS de despliegue: los .bat + los .ps1
scripts/                 solo build/dev: copy-assets.js (postbuild), preview.js
agent.config.example.json  template de config (sin token)
dist/                    SALIDA generada por "npm run build" = el KIT listo
```
Regla: `src/` = agente, `installer/` = cómo se instala, `scripts/` = build, `dist/` = salida.

---

## Empaquetar a `.exe`

```powershell
npm install        # trae @yao-pkg/pkg (y usb opcional)
npm run build      # genera dist\ThermalPrintAgent.exe (Node 22 x64) + copia assets
```

Queda en `dist\ThermalPrintAgent.exe`. Al lado debe ir el `agent.config.json`.

> El `.exe` auto-registra autostart (`HKCU\Run`) la primera vez que corre empaquetado.
> Para que sea 100% invisible y con auto-reinicio, mejor instálalo como **servicio** (abajo).

---

## Instalar como servicio (NSSM)

**NSSM** ("Non-Sucking Service Manager") es un `.exe` chiquito que convierte el agente en un
**Servicio de Windows**: corre **invisible**, arranca con la PC **antes del login** y **se
reinicia solo si se cae**. Es la forma recomendada en producción.

En el **kit** (`dist/`) solo tienes que hacer **doble clic en `INSTALAR.bat`** (acepta el UAC).
Por dentro corre `install-service.ps1`, que se auto-eleva, **descarga NSSM solo** si no lo
tienes, crea el servicio `ThermalPrintAgent` con auto-reinicio y lo inicia.

> Alternativa sin servicio (invisible) para autostart: un `.vbs` que lo lance oculto
> `CreateObject("WScript.Shell").Run """C:\ruta\ThermalPrintAgent.exe""", 0, False` en `HKCU\Run`.

### Bandeja del sistema (opcional)
Si instalas `systray2` antes de compilar (`npm i systray2`), aparece un ícono en la bandeja
con menú **Estado · Abrir config · Reiniciar · Salir**.

---

## Administración (todo doble clic en el kit)

En `dist/` (o la carpeta copiada a la caja):

| Doble clic | Qué hace | (motor) |
|---|---|---|
| `INSTALAR.bat` | Instala el servicio (invisible + autostart + auto-reinicio). | `install-service.ps1` |
| `DESINSTALAR.bat` | Quita el servicio. | `uninstall-service.ps1` |
| `VER-ESTADO.bat` | Diagnóstico: si escucha, `/status`, servicio, config e impresoras. | `info.ps1` |
| `REINICIAR.bat` | Reinicia el agente. | `restart.ps1` |

Los `.ps1` son el motor de cada `.bat` (puedes correrlos sueltos si quieres). `printers.ps1`
lista los nombres de impresoras para el campo `os`.

---

## Contrato HTTP

Solo escucha en `127.0.0.1`. CORS según `allowOrigins`. Maneja preflight `OPTIONS`.

### `GET /status`
```json
{
  "ok": true,
  "version": "1.0.0",
  "station": { "name": "Caja1", "paired": true },
  "printers": [ { "name": "venta", "mode": "usb-printer", "os": "ZKP8008", "default": true } ],
  "osPrinters": ["ZKP8008", "EPSON L3110 Series", "Microsoft Print to PDF"]
}
```

### `POST /print`
Imprime y corta. Responde `200 {"ok":true}` o `4xx/5xx {"ok":false,"error":"..."}`.
Nunca cuelga más de ~8s. Elige impresora con `"printer"` (lógico) o `"target"` (explícito);
si falta, usa `defaultPrinter`.

```json
{
  "format": "venta",
  "printer": "venta",
  "paperSize": "80",
  "copies": 1,
  "openDrawer": false,
  "company": {
    "name": "OKTAVA", "owner": "...", "taxId": "679490034",
    "phone": "77958109", "locality": "Sacaba - Bolivia",
    "address": ["AV VILLAZON KM 8 ..."]
  },
  "receiptTitle": "NOTA DE PEDIDO",
  "receiptFooter": "Gracias por su compra",
  "ticket": {
    "numero": 19332, "pedido": 19, "fecha": "2026-11-12 14:13:09", "tipo": "LOCAL",
    "cajero": "ANDRES", "cliente": "CONTROL TRIBUTARIO", "clienteDoc": "99002",
    "metodoPago": "EFECTIVO",
    "items": [ { "nombre": "FANTA (190 ML)", "cantidad": 2, "precio": 3.0, "descuento": 0.0, "subtotal": 6.0 } ],
    "subtotal": 6.0, "descuento": 0.0, "total": 6.0, "cambio": 0.0,
    "pagos": [ { "label": "EFECTIVO", "amount": 6.0 } ],
    "son": "Seis 00/100 Bs."
  }
}
```

Para **comanda**, `format: "comanda"`, `printer: "comanda"` y el `ticket` es:
```json
{ "numero": 19, "fecha": "12-11-2026 14:13:09", "tipo": "LOCAL",
  "items": [ { "nombre": "FANTA (190 ML)", "cantidad": 2, "precio": 3.0, "total": 6.0 } ] }
```

---

## Integración con el sistema (heartbeat)

El agente hace `POST {cloud.registerUrl}` cada `intervalSeconds` con
`Authorization: Bearer {station.token}` y un body con `name`, `printers`, `osPrinters`,
`host`, `platform`, `version`, `port`. El backend hace **upsert por token** y marca `last_seen`.
El admin lista las estaciones y las muestra **online** si el último heartbeat fue hace < 90s.

Para registrar una caja: en el admin → **Configuración → Impresora → Crear estación** →
genera un **token** → pégalo en `station.token` y pon `cloud.enabled: true` con tu `registerUrl`.

---

## Instalar en una PC (cero código, doble clic)

No hace falta instalar Node ni escribir comandos. El `.exe` ya trae Node adentro.

### El "kit" que llevas a cada caja = la carpeta `dist/` (todo plano)
```
dist/
  ThermalPrintAgent.exe      <- el agente
  agent.config.json          <- tu config (token + os) — se edita por PC
  INSTALAR.bat               <- doble clic: instala todo (servicio invisible)
  DESINSTALAR.bat            <- doble clic: lo quita del sistema
  VER-ESTADO.bat             <- doble clic: estado, impresoras y logs
  REINICIAR.bat              <- doble clic: lo reinicia
  *.ps1                      <- el motor de los .bat (incluidos)
  nssm.exe (opcional)        <- ponlo aquí para instalar sin internet
```
> `npm run build` arma esta carpeta `dist/` completa (el `.exe` + config + `.bat` + `.ps1`).
> Es lo único que copias/clonas a cada PC.

### Pasos en la PC
1. **Copia la carpeta** del kit a la PC (USB/red).
2. **Instala el driver de la impresora** (ZKTeco) y conéctala; comprueba que imprime desde Windows.
3. Abre **`agent.config.json`** y pon:
   - `station.token` (creado en tu admin: Configuración → Impresora → Crear estación) y `station.name`.
   - `cloud.enabled: true` y tu `cloud.registerUrl`.
   - En `printers[]`, el **`os`** correcto (míralo con `VER-ESTADO.bat`) o `ip`/`port` si es de red.
   - ⚠️ **Cada PC = su propio token** (no reutilices el mismo en dos cajas).
4. **Doble clic en `INSTALAR.bat`** → aparece el **UAC**, acepta → queda instalado como
   servicio **invisible**, arranca con Windows y se reinicia solo. **Listo.**
5. Verifica con **`VER-ESTADO.bat`** (debe decir que escucha + servicio corriendo) y en el
   admin que la estación salga **En línea**.

### Operación diaria (todo doble clic)
- **`VER-ESTADO.bat`** → estado, `/status`, impresoras de Windows y config. *(Los logs están en
  `logs\agent.log`, dentro de la misma carpeta del `.exe`.)*
- **`REINICIAR.bat`** → reinicia el agente si se traba.
- **`DESINSTALAR.bat`** → lo quita del sistema (ya no arranca con Windows). Luego borras la carpeta.

Agregar **otra impresora** a la caja → sumar una entrada en `printers[]` (y `REINICIAR.bat`).
Agregar **otra caja** → repetir el kit con otro token/nombre.

---

## Logs

Rotativos en `logs\agent.log` (junto al `.exe`). Guardan requests y errores de impresión.
