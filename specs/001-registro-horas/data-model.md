# Data Model: Registro de Horas

## Entidades

### `usuario` (login del supervisor)
| columna | tipo | constraints |
|---|---|---|
| id | uuid | PK |
| nombre | varchar(120) | not null |
| correo | varchar(160) | unique, not null |
| password_hash | varchar(255) | not null |
| refresh_token_hash | varchar(64) | null (SHA-256 del refresh vigente) |
| rol | enum `administrador` | default `administrador` |
| activo | boolean | default true |
| created_at / updated_at | timestamptz | |

### `persona` (facturador/a; no inicia sesión)
| columna | tipo | constraints |
|---|---|---|
| id | uuid | PK |
| nombre | varchar(120) | not null |
| documento | varchar(30) | unique, not null |
| correo | varchar(160) | null, unique |
| area | varchar(120) | null |
| activo | boolean | default true |
| created_at / updated_at | timestamptz | |

### `registro_hora`
| columna | tipo | constraints |
|---|---|---|
| id | uuid | PK |
| persona_id | uuid | FK → `persona.id` ON DELETE CASCADE, index |
| fecha | date | not null (día de inicio) |
| fecha_fin | date | generado: `fecha + (hora_fin < hora_inicio ? 1 : 0)` |
| hora_inicio | time | not null |
| hora_fin | time | not null; no puede ser igual a `hora_inicio` |
| horas_totales | numeric(4,2) | not null (calculado) |
| observaciones | text | null |
| created_at / updated_at | timestamptz | |

Índices: `(persona_id, fecha)`, `fecha`, `fecha_fin`.

### `configuracion_clasificacion`
| columna | tipo | constraints |
|---|---|---|
| id | uuid | PK |
| vigente_desde | date | unique, not null |
| hora_inicio_diurno | time | not null |
| hora_fin_diurno | time | not null, `hora_inicio_diurno < hora_fin_diurno` |
| hora_inicio_extra | time | legado, sin uso |
| created_at / updated_at | timestamptz | |

### `festivo`
| columna | tipo | constraints |
|---|---|---|
| id | uuid | PK |
| fecha | date | unique, not null |
| nombre | varchar(160) | not null |
| origen | varchar(20) | `calculado` \| `manual` |
| activo | boolean | default true |
| created_at / updated_at | timestamptz | |

## Relaciones

- `Persona` 1 — N `RegistroHora`.
- Un día puede tener N bloques de una misma persona (turno partido).
- `configuracion_clasificacion` y `festivo` son catálogos globales administrados por el supervisor.

## Reglas de negocio

- `horas_totales` se calcula en backend. Si `hora_fin < hora_inicio` se suma 24 h
  (turno que cruza medianoche); `hora_fin == hora_inicio` no se permite.
- No se permiten bloques solapados para la misma persona. La comparación usa una línea
  de tiempo absoluta, por lo que un turno nocturno se solapa con bloques del día siguiente.
- **Máximo 4 personas distintas** con horas en un mismo día. Un bloque nocturno cuenta
  en ambos días que toca.
- El guardado de un día completo (`PUT /registros/dia`) es transaccional y usa un lock
  por fecha; los cambios se confirman o se revierten completos.
- Una persona inactiva no recibe bloques nuevos, pero conserva su histórico.
- `configuracion_clasificacion` se versiona por `vigente_desde`: el reporte usa la
  versión activa para la fecha de cada tramo.
- Los festivos calculados se generan por año; el admin puede agregar manuales,
  corregir nombres, desactivar o reactivar. Solo los activos afectan el reporte.
- El cliente nunca envía `horas_totales` ni `fecha_fin`; los calcula el backend/DB.

## Clasificación de horas (reporte)

Por defecto la jornada diurna es 07:00–21:00 y el recargo nocturno 21:00–07:00
(configurable con vigencia por fecha). Si un bloque cruza la medianoche, se parte en
tramos y cada tramo se clasifica con **su día calendario**.

| Día | Regla | Columnas afectadas |
|---|---|---|
| Domingo / festivo de Colombia | todo el día | Recargos festivos (diurno 07:00–21:00 / nocturno 21:00–07:00) |
| Lunes a sábado | 21:00–07:00 del día siguiente | Recargo ordinario nocturno |
| Lunes a sábado | 07:00–21:00 | Jornada ordinaria, excluida del reporte |
| Horas extra | pendiente de regla | Se reportan en 0 por ahora |

Ejemplo: viernes 19:00 → sábado 07:00 = 10 h de recargo ordinario nocturno
(3 h del viernes 21–24 + 7 h del sábado 00–07). Las 2 h de 19–21 son jornada
ordinaria y no se reportan.
