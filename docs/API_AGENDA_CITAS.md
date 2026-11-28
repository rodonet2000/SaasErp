# API de Agenda de Citas — Especificación para integraciones externas

API REST para que una aplicación externa (sitio web, app móvil, chatbot) consulte el catálogo,
verifique disponibilidad, registre pacientes y reserve/cancele citas en la agenda de la clínica.

## Datos generales

| Concepto | Valor |
|---|---|
| URL base | `https://example.com/api/webhooks/agenda` |
| Autenticación | Header `x-api-key: <API_KEY>` en **todas** las peticiones |
| Formato | JSON (`Content-Type: application/json` en POST) |
| Zona horaria | Hora local de México (America/Mexico_City) |
| Fechas | `YYYY-MM-DD` · Horas: `HH:MM` (24 hrs) |

Sin API key o con una inválida, todos los endpoints responden `401 {"error":"No autorizado"}`.

### Reglas de negocio importantes

1. **No se elige doctor.** Toda cita creada por esta API queda asignada automáticamente al
   doctor genérico "A QUIEN CORRESPONDA". Si se envía `doctor_id` se ignora.
2. **La disponibilidad es por sucursal**: un horario ocupado en la sucursal bloquea ese
   horario para cualquier otra cita (mismo equipo/espacio).
3. Cada estudio tiene una **duración en minutos**; si no se envía `hora_fin`, se calcula
   automáticamente con la duración del estudio (default 30 min si no se envía estudio).
4. Algunos estudios **solo están disponibles en ciertas sucursales** — el campo
   `sucursal_ids` del catálogo lo indica; el servidor también lo valida al crear la cita.
5. No se puede agendar en fechas pasadas, fuera del horario de la sucursal, ni en domingo
   (sucursales cerradas).
6. Al crear o cancelar una cita se envían **notificaciones** automáticas al paciente por
   correo (si tiene email registrado) y WhatsApp (si está configurado); el resultado viene
   en el campo `notificaciones` de la respuesta.

---

## 1. Catálogos

### GET /sucursales

Sucursales activas donde se puede agendar.

```bash
curl https://example.com/api/webhooks/agenda/sucursales \
  -H "x-api-key: TU_API_KEY"
```

```json
[
  { "sucursal_id": "22222222-2222-2222-2222-222222222222", "nombre": "Sucursal A" },
  { "sucursal_id": "11111111-1111-1111-1111-111111111111", "nombre": "Sucursal B" },
  { "sucursal_id": "00000000-0000-0000-0000-000000000003", "nombre": "Sucursal C" }
]
```

### GET /estudios

Catálogo de estudios con duración y disponibilidad por sucursal.
`sucursal_ids` vacío (`[]`) = disponible en **todas** las sucursales;
con valores = disponible **solo** en esas sucursales.

Parámetro opcional: `?sucursal_id=<uuid>` — regresa solo los estudios disponibles en esa sucursal.

```bash
curl "https://example.com/api/webhooks/agenda/estudios?sucursal_id=22222222-2222-2222-2222-222222222222" \
  -H "x-api-key: TU_API_KEY"
```

```json
[
  {
    "estudio_id": "02e508fe-67d2-4083-96dd-dba921e9acd2",
    "nombre": "ESCANEO INTRAORAL",
    "duracion_minutos": 60,
    "sucursal_ids": ["00000000-0000-0000-0000-000000000003", "22222222-2222-2222-2222-222222222222"]
  },
  {
    "estudio_id": "…",
    "nombre": "ORTOPANTOMOGRAFIA O  RX PANORAMICA",
    "duracion_minutos": 10,
    "sucursal_ids": []
  }
]
```

---

## 2. Disponibilidad

### GET /disponibilidad

Slots de horario de un día en una sucursal, marcados como disponibles u ocupados.

| Parámetro | Requerido | Descripción |
|---|---|---|
| `sucursal_id` | Sí | UUID de la sucursal |
| `fecha` | Sí | `YYYY-MM-DD` |
| `duracion_minutos` | No | Tamaño del slot (5-240; default 30). Usar la `duracion_minutos` del estudio elegido |

```bash
curl "https://example.com/api/webhooks/agenda/disponibilidad?sucursal_id=00000000-0000-0000-0000-000000000003&fecha=2026-07-10&duracion_minutos=60" \
  -H "x-api-key: TU_API_KEY"
```

```json
{
  "fecha": "2026-07-10",
  "sucursal_id": "00000000-0000-0000-0000-000000000003",
  "abierto": true,
  "horario": { "apertura": "08:00", "cierre": "20:00" },
  "slots": [
    { "hora_inicio": "08:00", "hora_fin": "09:00", "disponible": true },
    { "hora_inicio": "09:00", "hora_fin": "10:00", "disponible": false },
    { "hora_inicio": "10:00", "hora_fin": "11:00", "disponible": true }
  ]
}
```

Si la sucursal está cerrada ese día (domingo): `{ "abierto": false, "slots": [] }`.

---

## 3. Pacientes

### POST /pacientes — registrar (o actualizar) un paciente

El teléfono es la llave de identidad: si ya existe un paciente con ese teléfono se
actualizan sus datos y se regresa el mismo `paciente_id` (no se duplica).

| Campo | Requerido | Descripción |
|---|---|---|
| `nombre` | Sí | Mínimo 2 caracteres |
| `telefono` | Sí | 7-15 dígitos (se aceptan espacios/guiones, se normaliza) |
| `email` | No | Para notificaciones por correo |
| `fecha_nacimiento` | No | `YYYY-MM-DD` |

```bash
curl -X POST https://example.com/api/webhooks/agenda/pacientes \
  -H "x-api-key: TU_API_KEY" -H "Content-Type: application/json" \
  -d '{
    "nombre": "María López Hernández",
    "telefono": "555 000 0000",
    "email": "maria@example.com"
  }'
```

```json
{
  "paciente_id": "33333333-e681-497b-9442-146b6a56bbbf",
  "nombre": "María López Hernández",
  "telefono": "5550000000",
  "email": "maria@example.com"
}
```

**Guarda el `paciente_id`** — se usa para agendar, consultar y cancelar.

### GET /pacientes/{paciente_id}/citas — consultar citas del paciente

Requiere `?telefono=` como verificación de identidad (debe coincidir con el registrado;
si no coincide responde `404` sin revelar información).

```bash
curl "https://example.com/api/webhooks/agenda/pacientes/33333333-.../citas?telefono=5550000000" \
  -H "x-api-key: TU_API_KEY"
```

```json
[
  {
    "cita_id": "44444444-0ea2-439f-b38f-f53d546c50e1",
    "fecha": "2026-07-10",
    "hora_inicio": "10:00:00",
    "hora_fin": "11:00:00",
    "status": "agendada",
    "sucursal": "Sucursal C",
    "estudio": "ESCANEO INTRAORAL",
    "notas": null
  }
]
```

Status posibles: `agendada`, `confirmada`, `atendida`, `cancelada`, `reagendada`.

### DELETE /pacientes/{paciente_id}/citas/{cita_id} — cancelar cita del paciente

Verificación por `?telefono=`. Opcional `&motivo=texto`.
Solo cancela citas **futuras** con status `agendada` o `confirmada`.

```bash
curl -X DELETE "https://example.com/api/webhooks/agenda/pacientes/33333333-.../citas/44444444-...?telefono=5550000000&motivo=No%20podre%20asistir" \
  -H "x-api-key: TU_API_KEY"
```

```json
{ "success": true, "notificaciones": { "email": "enviado", "whatsapp": "no_configurado" } }
```

Errores: `409` si la cita ya está cancelada o atendida · `422` si la cita ya pasó ·
`404` si la cita no pertenece al paciente o el teléfono no coincide.

---

## 4. Citas

### POST /citas — reservar una cita

| Campo | Requerido | Descripción |
|---|---|---|
| `sucursal_id` | Sí | UUID de la sucursal |
| `fecha` | Sí | `YYYY-MM-DD` (no pasada) |
| `hora_inicio` | Sí | `HH:MM` dentro del horario de la sucursal |
| `paciente_id` | No* | UUID del paciente registrado (recomendado) |
| `paciente_nombre` | No* | Requerido si no se envía `paciente_id` |
| `paciente_telefono` | No | Se toma del paciente registrado si no viene |
| `estudio_id` | No | UUID del estudio — define la duración y valida disponibilidad en la sucursal |
| `hora_fin` | No | Se calcula con la duración del estudio si se omite |
| `notas` | No | Máx. 1000 caracteres |

\* Al menos uno de `paciente_id` o `paciente_nombre` es obligatorio.

```bash
curl -X POST https://example.com/api/webhooks/agenda/citas \
  -H "x-api-key: TU_API_KEY" -H "Content-Type: application/json" \
  -d '{
    "sucursal_id": "00000000-0000-0000-0000-000000000003",
    "estudio_id": "02e508fe-67d2-4083-96dd-dba921e9acd2",
    "paciente_id": "33333333-e681-497b-9442-146b6a56bbbf",
    "fecha": "2026-07-10",
    "hora_inicio": "10:00",
    "notas": "Paciente pediátrico, requiere acompañante"
  }'
```

Respuesta `201`:

```json
{
  "id": "44444444-0ea2-439f-b38f-f53d546c50e1",
  "fecha": "2026-07-10",
  "hora_inicio": "10:00:00",
  "hora_fin": "11:00:00",
  "status": "agendada",
  "paciente_nombre": "María López Hernández",
  "estudio_nombre": "ESCANEO INTRAORAL",
  "notificaciones": { "email": "enviado", "whatsapp": "no_configurado" }
}
```

Errores posibles:

| Código | Causa |
|---|---|
| `400` | Datos inválidos (detalle en `detalles`), fecha pasada, o falta paciente |
| `404` | Sucursal, paciente o estudio no encontrado/inactivo |
| `409` | Sucursal cerrada ese día · fuera de horario · **horario ya ocupado** |
| `422` | El estudio no está disponible en esa sucursal |

El choque de horarios está protegido contra concurrencia: dos peticiones simultáneas
por el mismo horario nunca crean dos citas — una recibe `409`.

### DELETE /citas/{cita_id} — cancelación administrativa

Cancela cualquier cita por su ID (uso del sistema integrador, sin verificación de paciente).
Para cancelaciones hechas por el propio paciente usar el endpoint de pacientes (sección 3).

```bash
curl -X DELETE https://example.com/api/webhooks/agenda/citas/44444444-... \
  -H "x-api-key: TU_API_KEY"
```

---

## 5. Flujo recomendado para reservar

```
1. GET /sucursales                        → usuario elige sucursal
2. GET /estudios?sucursal_id=…            → usuario elige estudio (usar duracion_minutos)
3. GET /disponibilidad?sucursal_id=…&fecha=…&duracion_minutos=…
                                          → usuario elige un slot con disponible: true
4. POST /pacientes                        → registrar/recuperar paciente_id
5. POST /citas                            → reservar (guardar el id de la cita)
6. (después) GET /pacientes/{id}/citas    → "mis citas"
7. (si aplica) DELETE /pacientes/{id}/citas/{cita_id} → cancelar
```

## 6. Notas de seguridad

- La API key identifica a la **aplicación integradora**, no al paciente. Nunca la expongas
  en código JavaScript del navegador: haz las llamadas desde tu backend.
- La verificación del paciente en consulta/cancelación es por teléfono; tu aplicación debe
  validar la identidad del usuario antes de hacer esas llamadas en su nombre.
- El campo `notificaciones` es informativo: `enviado`, `fallo`, `sin_email`/`sin_telefono`
  o `no_configurado` por canal. La cita se crea/cancela aunque una notificación falle.
