# API Contracts

Base URL: `/api`. Auth: `Authorization: Bearer <accessToken>` (excepto `@public`).
Único rol que inicia sesión: `administrador`. Todos los endpoints de negocio requieren
sesión autenticada.

## Auth

### `POST /auth/login` (public)
Body: `{ correo, password }` → `{ accessToken, refreshToken, user }`

### `POST /auth/refresh` (public)
Body: `{ refreshToken }` → `{ accessToken, refreshToken }`
- Rota el refresh token: el token anterior deja de ser válido.

### `POST /auth/logout`
Revoca el refresh token vigente del usuario autenticado.

### `POST /auth/change-password`
Body: `{ currentPassword, newPassword }` (mínimo 8 caracteres)
- Revoca el refresh token vigente; el usuario debe iniciar sesión de nuevo.

## Health

### `GET /health` (public)
Respuesta: `{ status: 'ok' }`. Verifica también la conexión a la base de datos.

## Personas

### `GET /personas`
Respuesta: `PersonaDto[]` (id, nombre, documento, correo, area, activo)

### `GET /personas/:id`
Respuesta: `PersonaDto`

### `POST /personas`
Body: `{ nombre, documento, correo?, area? }` → `PersonaDto`

### `PATCH /personas/:id`
Body parcial: `{ nombre?, documento?, correo?, area?, activo? }` → `PersonaDto`
- Enviar `correo: null` o `area: null` limpia el campo.
- Documento y correo se validan como únicos (409).

## Registros de horas

### `GET /registros?personaId&fechaDesde&fechaHasta`
Respuesta: `RegistroHoraDto[]` (id, personaId, fecha, fechaFin, horaInicio, horaFin,
horasTotales, observaciones)
- Devuelve los bloques que **tocan** el rango, aunque empiecen el día anterior.
- Si `horaFin < horaInicio`, el bloque termina al día siguiente (`fechaFin = fecha + 1`).

### `POST /registros`
Body: `{ personaId, fecha: 'YYYY-MM-DD', horaInicio: 'HH:mm', horaFin: 'HH:mm', observaciones? }`
- Valida solapamiento (incluso entre días) y máximo 4 personas distintas por día
  (un bloque nocturno cuenta en ambos días).
- `horaFin` puede ser menor que `horaInicio` (bloque nocturno); no puede ser igual.
Respuesta: `RegistroHoraDto`

### `PUT /registros/dia`
Body:
```json
{
  "personaId": "...",
  "fecha": "YYYY-MM-DD",
  "bloques": [
    {
      "id": "opcional-uuid",
      "fecha": "YYYY-MM-DD (solo si el bloque empezó otro día)",
      "horaInicio": "HH:mm",
      "horaFin": "HH:mm",
      "observaciones": "opcional"
    }
  ]
}
```
- Reemplaza atómicamente el estado de los bloques que tocan el día para esa persona:
  los bloques con `id` se actualizan (conservando su fecha de inicio original), los
  que no traen `id` se crean en `fecha` y los ausentes se eliminan.
- Un array vacío elimina todos los bloques que tocan el día.
- Valida solapamiento (incluso entre días) y máximo 4 personas por día bajo lock
  transaccional.
Respuesta: `RegistroHoraDto[]`

### `PATCH /registros/:id`
Body parcial: `{ horaInicio?, horaFin?, observaciones? }`

### `DELETE /registros/:id`

## Configuración (solo administrador)

### `GET /configuracion/reglas`
Respuesta:
```json
{
  "actual": {
    "vigenteDesde": "2000-01-01",
    "horaInicioDiurno": "07:00",
    "horaFinDiurno": "21:00",
    "horaInicioExtraLaboral": "21:00"
  },
  "versiones": [ ... ]
}
```
- `horaInicioExtraLaboral` queda como campo legado; no se usa para clasificar.

### `POST /configuracion/reglas`
Body: `{ vigenteDesde: 'YYYY-MM-DD', horaInicioDiurno, horaFinDiurno }`
- Crea o actualiza la vigencia para esa fecha.
- Lunes a sábado: el recargo ordinario nocturno es el complemento de la jornada
  diurna. Domingo/festivo: todo el día es recargo festivo.
- Los reportes usan la versión activa para la fecha de cada tramo.

### `GET /configuracion/festivos?year=`
Respuesta: `[{ id, fecha, nombre, origen: 'calculado'|'manual', activo }]`
- Genera y persiste los festivos calculados del año si aún no existen.

### `POST /configuracion/festivos`
Body: `{ fecha: 'YYYY-MM-DD', nombre }`
- Agrega un festivo manual o reactiva/corrige uno existente.

### `PATCH /configuracion/festivos/:id`
Body: `{ nombre?, activo? }`

### `DELETE /configuracion/festivos/:id`
Desactiva el festivo (soft delete).

## Reportes

### `GET /reportes/mensual?year=&month=`
Respuesta:
```json
{
  "year": 2026,
  "month": 9,
  "filas": [
    {
      "personaId": "...",
      "nombre": "...",
      "documento": "...",
      "correo": "...",
      "area": "...",
      "activo": true,
      "diasRegistrados": 2,
      "dias": [20, 21],
      "recargoOrdinarioDiurno": 0,
      "recargoOrdinarioNocturno": 10,
      "recargoFestivoDiurno": 0,
      "recargoFestivoNocturno": 0,
      "horasExtraordinarias": 0,
      "totalHoras": 10
    }
  ]
}
```
- Solo se devuelven personas con horas reportables (recargos) en el mes.
- `dias` contiene los días del mes con recargo; `diasRegistrados` es su cantidad.
- `recargoOrdinarioDiurno` y `horasExtraordinarias` quedan en 0 con la regla actual.

### `GET /reportes/detalle?year=&month=`
Respuesta: `{ year, month, filas: [{ personaId, nombre, documento, fecha, horaInicio, horaFin, observaciones, recargoOrdinarioDiurno, recargoOrdinarioNocturno, recargoFestivoDiurno, recargoFestivoNocturno, horasExtraordinarias }] }`
- Solo devuelve tramos con horas reportables.
- Un bloque nocturno genera una fila por día calendario. El tramo que termina a
  medianoche se informa con `horaFin: '24:00'`.
