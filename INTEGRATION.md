# Integración con tu sistema (Oktava)

Arquitectura elegida: **impresión LOCAL** (navegador de la caja → `127.0.0.1:9100`)
+ **registro centralizado** (el agente manda un *heartbeat* a tu backend con un token).

```
PC de la caja                                 Tu sistema (admin + backend)
─────────────                                 ────────────────────────────
Agent.exe ── heartbeat (Bearer token) ──────► POST /api/print-agents/heartbeat
 │  127.0.0.1:9100                             (upsert estacion por token,
 │  printers: venta, comanda                    guarda lastSeen + inventario)
 ▲
 │ POST /print {printer:"comanda"}  ← el navegador de ESA caja imprime local
Navegador (misma PC) ──────────┘
```

## Flujo para instalar una caja nueva ("super horizontal")

1. En el **admin**: *Crear estación* → nombre (ej. `Caja1`) → el sistema genera un **token**
   (ej. `OKT-4F9A-2C7B`).
2. En la **PC de la caja**: instalar `ThermalPrintAgent.exe` (un doble clic / instalador).
3. Editar `agent.config.json` (o el instalador lo pide): pegar `station.token`, poner
   `station.name`, `cloud.enabled = true` y la `cloud.registerUrl`. Definir las impresoras
   lógicas (`venta`, `comanda`, …) apuntando a la impresora de Windows.
4. El agente arranca solo (autostart), manda heartbeat → en el admin aparece **🟢 online**
   con su lista de impresoras. Listo.

Para agregar **otra impresora** a la misma caja: sumás una entrada en `printers[]` con otro
`name` lógico. Para **otra caja**: repetís con otro token/nombre.

---

## 1) Endpoint que debe implementar tu backend: heartbeat

El agente hace `POST` cada `cloud.intervalSeconds` (por defecto 30s):

```
POST {cloud.registerUrl}
Authorization: Bearer {station.token}
Content-Type: application/json
```

Body:

```json
{
  "token": "OKT-4F9A-2C7B",
  "name": "Caja1",
  "version": "1.0.0",
  "host": "DESKTOP-ABC",
  "platform": "win32 10.0.26300",
  "port": 9100,
  "printers": [
    { "name": "venta",   "mode": "usb-printer", "os": "ZKP8008", "ip": null, "default": true },
    { "name": "comanda", "mode": "usb-printer", "os": "ZKP8008", "ip": null, "default": false }
  ],
  "osPrinters": ["ZKP8008", "EPSON L3110 Series", "Microsoft Print to PDF"],
  "ts": 1764300000000
}
```

Qué debe hacer el backend:
- Validar el `token` (Bearer). Si no es válido → `401`.
- **Upsert** de la estación por `token`: guardar `name`, `printers`, `osPrinters`, `host`,
  `lastSeenAt = now`.
- Responder `200` (el body no importa).
- En el **admin**: listar estaciones. `online = (now - lastSeenAt) < 90s`.

Tabla sugerida `print_stations`:

| campo | tipo |
|---|---|
| id / token | pk |
| name | string |
| printers | json |
| os_printers | json |
| host, platform, version | string |
| last_seen_at | datetime |

Con esto el admin ya "ve" la caja y sus impresoras. **No necesitás más** para el modelo local.

---

## 2) Contrato del agente (lo que ya expone en la caja)

### `GET http://127.0.0.1:9100/status`
```json
{
  "ok": true,
  "version": "1.0.0",
  "station": { "name": "Caja1", "paired": true },
  "printers": [ { "name": "venta", "mode": "usb-printer", "os": "ZKP8008", "default": true }, ... ],
  "osPrinters": ["ZKP8008", "..."]
}
```

### `POST http://127.0.0.1:9100/print`
El cuerpo es el ticket "aplanado". Para elegir impresora, lo normal es mandar el **nombre
lógico**:

```json
{ "format": "venta", "printer": "venta", "paperSize": "80", "company": {...}, "ticket": {...} }
```

- `"printer": "comanda"` → el agente lo mapea a la impresora física según su config.
- También acepta `"target": { "mode": "...", ... }` explícito (tiene prioridad).
- Si no mandás ninguno, usa `defaultPrinter`.
- Respuesta: `200 {"ok":true}` o `4xx/5xx {"ok":false,"error":"..."}`. Nunca cuelga > 8s.

---

## 3) Lado web: `useReceiptPrint` (POST local con fallback)

```ts
const AGENT = 'http://127.0.0.1:9100';

async function agentAlive(): Promise<boolean> {
  try {
    const r = await fetch(`${AGENT}/status`, { signal: AbortSignal.timeout(1500) });
    return r.ok;
  } catch { return false; }
}

export async function printReceipt(payload: PrintPayload) {
  // payload lo arma tu SaleReceiptBuilder a partir del ticket + storeSettings.
  // Incluí "printer": "venta" | "comanda" segun el caso.
  if (await agentAlive()) {
    const r = await fetch(`${AGENT}/print`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = await r.json().catch(() => ({ ok: false }));
    if (data.ok) return;              // impreso OK
    // si fallo, podés mostrar el error o caer al fallback:
  }
  window.print();                     // fallback si el agente no responde
}
```

> Los navegadores permiten `https://tu-web → http://127.0.0.1` (localhost está exento del
> bloqueo de *mixed content*), así que funciona aunque tu web sea HTTPS.
