# Registro de Horas — Facturadores

Sistema web para que el supervisor de un hospital registre las horas trabajadas por cada
persona (facturador/a) y genere un reporte mensual consolidado, exportable a Excel.

## Stack

- **Backend**: NestJS 12 + TypeORM + PostgreSQL (JWT access + refresh con rotación,
  rate limiting y Helmet)
- **Frontend**: React + Vite + Mantine (`@mantine/core`, `@mantine/dates`, `@mantine/modals`)
- **Exportación**: `exceljs` (Excel en el cliente, cargado bajo demanda)
- **Despliegue**: Docker + Docker Compose (nginx para el frontend, Node para el backend,
  PostgreSQL) con healthchecks

## Modelo de uso

- Un único usuario inicia sesión: el **supervisor** (`administrador`). Puede cambiar su
  contraseña desde el header; al hacerlo se revocan las sesiones activas.
- El supervisor gestiona **personas** (facturadores) y, al seleccionar una, registra sus
  horas en un calendario mensual.
- Las personas **no inician sesión**; son entidades gestionadas (nombre, documento único,
  correo y área opcionales). Pueden desactivarse conservando su histórico.
- Un día puede tener como máximo **4 personas distintas** con horas registradas.
- El **reporte mensual** clasifica automáticamente las horas y se exporta a Excel en el
  formato "horas extras - recargos".

## Clasificación de horas (reporte)

| Día | Regla | Columnas |
|---|---|---|
| Domingo / festivo de Colombia | todo el día | Recargos festivos (diurno / nocturno) |
| Lunes a sábado | 21:00–07:00 del día siguiente | Recargo ordinario nocturno |
| Lunes a sábado | 07:00–21:00 | Jornada ordinaria, no se reporta |
| Horas extra | pendiente de regla | Se dejan en 0 por ahora |

- Por defecto: jornada diurna 07:00–21:00 y recargo nocturno 21:00–07:00.
  Es configurable desde **Configuración → Reglas de clasificación** y aplica con
  vigencia por fecha.
- Sábado es un día normal, igual que lunes a viernes.
- Si un bloque cruza la medianoche, cada tramo se clasifica con el día que le
  corresponde. Ej.: viernes 19:00 → sábado 07:00 = 10 h de recargo ordinario
  nocturno (3 h del viernes 21–24 + 7 h del sábado 00–07); las 2 h de 19–21 son
  jornada ordinaria y no se reportan.
- Los festivos de Colombia se calculan automáticamente (fijos, Emiliani y Semana Santa),
  pero el admin puede agregar, corregir o desactivar festivos por año.

### Exportación Excel

El botón **Exportar Excel** genera un libro con tres hojas:

- **Reporte**: resumen por persona con días, horas extra (en 0 por ahora), recargos
  ordinarios nocturnos, recargos festivos diurnos/nocturnos y total.
- **Detalle**: una fila por persona/día con día, tipo de día, verificación y observaciones.
- **Festivos**: festivos configurados para el mes.

Incluye logo institucional, firmas, control de totales y fórmulas con resultado cacheado.

## Estructura

```
hsa_registro_horas/
├── backend/            API NestJS (+ Dockerfile, tests unitarios y e2e)
├── frontend/           SPA React + Mantine (+ Dockerfile, nginx)
├── docker-compose.yml  db + backend + frontend
├── specs/001-registro-horas/   Especificación (Spec Kit)
├── .specify/           Constitución y flujo Spec Kit
└── .github/workflows/  CI (lint, typecheck, tests, build)
```

## Requisitos

- Node.js ≥ 20 (probado con Node 25) — solo para desarrollo
- PostgreSQL ≥ 14 (probado con PostgreSQL 18 / Postgres.app) — o Docker
- Docker + Docker Compose (para despliegue)

## Desarrollo local

### 1. Base de datos

```bash
createdb registro_horas
```

### 2. Backend

```bash
cd backend
npm install
cp .env.example .env      # ajustar DATABASE_*, JWT_* si hace falta
npm run seed              # crea el supervisor y personas de prueba (solo dev)
npm run start:dev         # http://localhost:3000/api
```

En desarrollo el seed crea personas de ejemplo. En producción solo crea el supervisor:
`SEED_ADMIN_PASSWORD` es obligatorio y no puede ser `admin123`; las personas demo se
omiten salvo `SEED_DEMO_PERSONAS=true`.

Credencial inicial (cámbiala tras el primer acceso):

| Correo | Contraseña | Rol |
|--------|------------|-----|
| `admin@hospital.local` | `admin123` | administrador (supervisor) |

### 3. Frontend (otra terminal)

```bash
cd frontend
npm install
cp .env.example .env      # opcional: VITE_PORT, VITE_BACKEND_URL
npm run dev               # http://localhost:5173 (proxy /api -> backend)
```

Variables de entorno del frontend en desarrollo (`frontend/.env`):

| Variable | Default | Descripción |
|---|---|---|
| `VITE_PORT` | `5173` | Puerto del servidor de desarrollo (Vite) |
| `VITE_BACKEND_URL` | `http://localhost:3000` | Destino del proxy `/api` |
| `VITE_API_URL` | (vacío) | URL base de la API si se quiere fijar en build |

> `frontend/.env` es **solo para desarrollo**. En Docker no se usa: la configuración del
> frontend viene de `docker-compose.yml` (`FRONTEND_PORT`, `BACKEND_URL`, `API_URL`) y se
> inyecta en runtime mediante `config.js`.

## Migraciones

En desarrollo el esquema se crea con `DB_SYNCHRONIZE=true` (por defecto). Para producción
se usa el esquema gestionado por migraciones:

```bash
cd backend

# Generar una migración a partir de cambios en las entidades
npm run migration:generate -- src/migrations/<Nombre>

# Aplicar migraciones
npm run migration:run

# Revertir la última
npm run migration:revert
```

Las migraciones crean las tablas `usuario`, `persona`, `registro_hora`,
`configuracion_clasificacion` y `festivo`, el enum `usuario_rol_enum`, el índice
compuesto `(persona_id, fecha)`, un índice por `fecha` para reportes, la columna
`refresh_token_hash` para rotar refresh tokens y un trigger de integridad que refuerza
solapamientos y el máximo de 4 personas por día. También siembran la configuración
de clasificación por defecto.

> La migración histórica `IntroducePersona` recrea la tabla `registro_hora` (hace
> `DROP TABLE`) por el cambio de modelo `usuario` → `persona`. No la apliques sobre una
> base con datos que necesites conservar; en un entorno existente, respaldá antes y
> planificá la migración de datos.

## Modelo de datos

- **`usuario`**: cuenta de login del supervisor. id (uuid), nombre, correo (único),
  password_hash (bcrypt), refresh_token_hash (SHA-256 del refresh vigente), rol
  (`administrador`), activo, timestamps.
- **`persona`**: facturador/a (no inicia sesión). id (uuid), nombre, documento (único),
  correo (opcional), área (opcional), activo, timestamps.
- **`registro_hora`**: un bloque de horas. id (uuid), persona_id (FK), fecha (date),
  fecha_fin (date), hora_inicio (time), hora_fin (time), horas_totales
  (numeric(4,2), calculado), observaciones, timestamps. Un día puede tener varios
  bloques (turno partido). Si `hora_fin < hora_inicio`, el bloque termina al día
  siguiente (`fecha_fin = fecha + 1`).
- **`configuracion_clasificacion`**: versiones de las reglas. `vigente_desde` (date),
  `hora_inicio_diurno`, `hora_fin_diurno` y `hora_inicio_extra` (legado, sin uso).
  Los reportes usan la versión vigente para la fecha de cada tramo, así no se
  reescribe el histórico.
- **`festivo`**: calendario editable. `fecha` (única), `nombre`, `origen`
  (`calculado`/`manual`), `activo`. Los calculados se generan por año y el admin
  puede desactivarlos o agregar manuales.

Reglas de negocio (en el backend):

- `horas_totales = (hora_fin - hora_inicio)` en horas decimales; si el bloque cruza
  la medianoche se suman las 24 h correspondientes (ej. 19:00–07:00 = 12 h).
- No se permite `hora_fin == hora_inicio`.
- Un bloque nocturno se marca en los dos días que ocupa; para el reporte se divide
  por día calendario (ej. 19:00–24:00 del día inicial y 00:00–07:00 del siguiente).
- No se permiten bloques solapados para la misma persona, incluso entre días
  (un bloque nocturno choca con el bloque de la mañana siguiente).
- Máximo **4 personas distintas** con horas registradas en un mismo día.
- El guardado de un día completo es transaccional (`PUT /registros/dia`) y usa un lock
  por fecha; el trigger de base de datos es la última defensa ante escrituras externas.
- No se pueden registrar ni modificar horas de una persona inactiva; sí se conserva y
  reporta su histórico.

## API (prefijo `/api`)

- `GET /health` (público)
- `POST /auth/login`, `POST /auth/refresh`, `POST /auth/logout`,
  `POST /auth/change-password`
- `GET|POST|PATCH /personas`, `GET /personas/:id`
- `GET|POST /registros`, `GET|PATCH|DELETE /registros/:id`
- `PUT /registros/dia` (reemplazo atómico de todos los bloques que tocan un día,
  incluidos los que vienen del día anterior o terminan al siguiente)
- `GET /reportes/mensual?year=&month=`, `GET /reportes/detalle?year=&month=`
- `GET|POST /configuracion/reglas`
- `GET|POST /configuracion/festivos?year=`, `PATCH|DELETE /configuracion/festivos/:id`

El reporte mensual omite a las personas sin horas reportables (recargos) en el mes;
si una persona inactiva tiene recargos históricos, aparece. Contrato completo en
`specs/001-registro-horas/contracts/api.md`.

## Configuración (admin)

Desde **Configuración** el supervisor puede:

- Crear una nueva vigencia de la jornada diurna (por defecto 07:00–21:00). El
  recargo nocturno de lunes a sábado es el complemento (21:00–07:00). Los reportes
  usan la versión activa para la fecha de cada bloque.
- Gestionar el calendario de festivos por año: agregar manuales, corregir nombres,
  desactivar calculados y reactivarlos.

Los cambios no son monetarios: solo afectan la clasificación de horas del reporte.

## Verificación

```bash
cd backend  && npm run lint && npm run typecheck && npm test && npm run build
cd frontend && npm run lint && npm run typecheck && npm test && npm run build
```

### Tests e2e del backend

Necesitan una base PostgreSQL de pruebas (no usan tu base de desarrollo). En local:

```bash
createdb registro_horas_e2e

cd backend
DATABASE_USER="$(whoami)" DATABASE_NAME=registro_horas_e2e npm run test:e2e
```

El setup usa `DB_SYNCHRONIZE=true` y limpia las tablas antes de cada test. La CI levanta
un servicio PostgreSQL y ejecuta esta misma suite.

En producción, `NODE_ENV=production` exige secretos JWT de al menos 32 caracteres
(distintos de los de ejemplo) y `DB_SYNCHRONIZE=false`; si no, el backend no arranca.

## Build de producción

```bash
cd backend  && npm run build       # -> dist/
cd frontend && npm run build       # -> frontend/dist/
```

## Despliegue con Docker

Arquitectura: **nginx** sirve la SPA y hace proxy de `/api` → **backend** (NestJS) →
**db** (PostgreSQL). Todo en una red interna de Compose; solo el frontend se publica al host.

### 1. Configuración

```bash
cp .env.example .env
# editar .env: contraseñas de PostgreSQL, secretos JWT y puertos
```

`.env` (raíz) controla los puertos y la conexión:

| Variable | Default | Descripción |
|---|---|---|
| `FRONTEND_PORT` | `81` | Puerto del frontend (nginx lo escucha y se publica al host) |
| `BACKEND_PORT` | `3000` | Puerto interno del backend (nginx enruta `/api` aquí) |
| `API_URL` | `/api` | URL que consume la SPA. `/api` usa el proxy de nginx |
| `POSTGRES_*` | `registro` | Credenciales de PostgreSQL |
| `JWT_*` | — | Secretos y TTL de los tokens |
| `TRUST_PROXY` | `true` en Compose | Usa `X-Forwarded-For` para el rate limit |
| `THROTTLE_TTL` / `THROTTLE_LIMIT` | `60000` / `100` | Rate limit global por IP |
| `SEED_*` | — | Credenciales del supervisor inicial (solo al ejecutar el seed) |

### 2. Levantar

```bash
docker compose up -d --build
```

- Frontend: `http://localhost:${FRONTEND_PORT}` (por defecto `http://localhost:81`).
- El backend **no** se publica al host; nginx lo alcanza por `http://backend:${BACKEND_PORT}`.
- El backend expone `GET /api/health` y Docker lo usa como healthcheck; el frontend
  espera a que el backend esté sano antes de arrancar.

### 3. Base de datos y usuario inicial

En producción `DB_SYNCHRONIZE=false`: el backend aplica las migraciones automáticamente al
arrancar. Para crear el supervisor inicial, ejecutar el seed una vez:

```bash
docker compose exec backend node dist/seed.js
```

Credencial inicial (cámbiala tras el primer acceso):

| Correo | Contraseña | Rol |
|--------|------------|-----|
| `admin@hospital.local` | `admin123` | administrador (supervisor) |

### 4. Cambiar puertos

- **Puerto del frontend**: cambia `FRONTEND_PORT` en `.env` y `docker compose up -d`.
- **Puerto del backend**: cambia `BACKEND_PORT` en `.env`; nginx ajusta el proxy
  (`BACKEND_URL`) automáticamente vía `http://backend:${BACKEND_PORT}`.

### 5. API en otro host (opcional)

Si el frontend debe llamar a una API externa en lugar de usar el proxy de nginx:

1. Define `API_URL=http://mi-host:3000/api` en `.env` (se inyecta en tiempo de ejecución
   mediante `config.js`).
2. Define `CORS_ORIGIN=https://mi-frontend` en el backend para permitir el origen.

### Comandos útiles

```bash
docker compose logs -f backend     # logs del API
docker compose exec backend node dist/seed.js   # seed inicial
docker compose down                # detener (conserva el volumen de datos)
docker compose down -v             # detener y borrar la base de datos
```

## Backups

Los datos viven en el volumen `pgdata`. Backup lógico recomendado:

```bash
docker compose exec -T db pg_dump -U "${POSTGRES_USER:-registro}" \
  "${POSTGRES_DB:-registro_horas}" > backup_$(date +%F).sql
```

Programá este comando (cron del host o un sidecar) y probá la restauración
periódicamente. El volumen de Docker **no** reemplaza un backup externo.

## Notas de seguridad

- Las contraseñas se guardan con bcrypt y el refresh token vigente se guarda hasheado
  (SHA-256). Cada refresh rota el token y el anterior deja de servir.
- Cambiar la contraseña o cerrar sesión revoca el refresh token; el access token sigue
  siendo válido hasta su expiración corta (15 min por defecto). Al desplegar la versión
  con rotación de refresh tokens, las sesiones existentes deberán iniciar sesión de nuevo.
- Rate limiting global por IP y límite estricto en login (5 intentos/minuto).
- Helmet en el backend y headers de seguridad en nginx (nosniff, frame deny, referrer,
  permissions policy).
- Autorización en el backend (guards); el frontend solo oculta opciones.
- En producción usá HTTPS: terminá TLS en un reverse proxy delante de nginx. En Compose
  `TRUST_PROXY` es `true` por defecto porque el backend solo es alcanzable vía nginx; si
  exponés el backend directamente, ponelo en `false` para evitar spoofing de IP.
- Cambia los secretos JWT y las contraseñas de seed antes de producción.
- No subas `.env` al repositorio (está en `.gitignore`).
