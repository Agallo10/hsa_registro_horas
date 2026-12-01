import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test as NestTest } from '@nestjs/testing';
import request, { type Test as SupertestTest } from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { DataSource } from 'typeorm';
import { AppModule } from '../src/app.module.js';
import { AuthService } from '../src/auth/auth.service.js';
import { UsersService } from '../src/users/users.service.js';
import { Role } from '../src/common/role.enum.js';

interface PersonaBody {
  id: string;
}

interface RegistroBody {
  id: string;
  horaInicio: string;
  horaFin: string;
}

describe('API e2e', () => {
  let app: INestApplication;
  let dataSource: DataSource;
  let usersService: UsersService;
  let authService: AuthService;
  let accessToken: string;
  let refreshToken: string;

  const api = () => request(app.getHttpServer());
  const authorized = (req: SupertestTest) =>
    req.set('Authorization', `Bearer ${accessToken}`);

  beforeAll(async () => {
    const moduleRef = await NestTest.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleRef.createNestApplication();
    app.setGlobalPrefix('api');
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
      }),
    );
    await app.init();

    dataSource = app.get(DataSource);
    usersService = app.get(UsersService);
    authService = app.get(AuthService);
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(async () => {
    await dataSource.query(
      'TRUNCATE TABLE registro_hora, persona, usuario, configuracion_clasificacion, festivo CASCADE',
    );
    const user = await usersService.create({
      nombre: 'Admin',
      correo: 'admin@hospital.local',
      password: 'admin1234',
      rol: Role.Administrador,
    });

    const tokens = await authService.login(user);
    accessToken = tokens.accessToken;
    refreshToken = tokens.refreshToken;
  });

  async function crearPersona(
    documento: string,
    correo?: string,
  ): Promise<PersonaBody> {
    const response = await authorized(api().post('/api/personas'))
      .send({
        nombre: `Persona ${documento}`,
        documento,
        ...(correo ? { correo } : {}),
      })
      .expect(201);
    return response.body as PersonaBody;
  }

  it('expone health sin autenticación', async () => {
    const response = await api().get('/api/health').expect(200);
    expect(response.body).toEqual({ status: 'ok' });
  });

  it('inicia sesión con credenciales válidas', async () => {
    const response = await api()
      .post('/api/auth/login')
      .send({ correo: 'admin@hospital.local', password: 'admin1234' })
      .expect(201);

    expect(response.body.accessToken).toBeTruthy();
    expect(response.body.refreshToken).toBeTruthy();
  });

  it('rechaza credenciales inválidas con 401', async () => {
    await api()
      .post('/api/auth/login')
      .send({ correo: 'admin@hospital.local', password: 'incorrecta' })
      .expect(401);
  });

  it('rota el refresh token y rechaza el anterior', async () => {
    const first = await api()
      .post('/api/auth/refresh')
      .send({ refreshToken })
      .expect(201);

    expect(first.body.refreshToken).not.toBe(refreshToken);

    await api()
      .post('/api/auth/refresh')
      .send({ refreshToken })
      .expect(401);
  });

  it('rechaza un refresh token usado como access token', async () => {
    await api()
      .get('/api/personas')
      .set('Authorization', `Bearer ${refreshToken}`)
      .expect(401);
  });

  it('valida documento y correo únicos y permite limpiar campos', async () => {
    await crearPersona('11111111', 'ana@hospital.local');

    await authorized(api().post('/api/personas'))
      .send({ nombre: 'Duplicada', documento: '11111111' })
      .expect(409);

    await authorized(api().post('/api/personas'))
      .send({
        nombre: 'Duplicada',
        documento: '22222222',
        correo: 'ana@hospital.local',
      })
      .expect(409);

    const persona = await crearPersona('33333333', 'luis@hospital.local');
    const updated = await authorized(api().patch(`/api/personas/${persona.id}`))
      .send({ correo: null, area: null })
      .expect(200);

    expect(updated.body.correo).toBeNull();
    expect(updated.body.area).toBeNull();
  });

  it('rechaza solapamiento de bloques el mismo día', async () => {
    const persona = await crearPersona('44444444');

    await authorized(api().post('/api/registros'))
      .send({
        personaId: persona.id,
        fecha: '2026-09-24',
        horaInicio: '08:00',
        horaFin: '12:00',
      })
      .expect(201);

    await authorized(api().post('/api/registros'))
      .send({
        personaId: persona.id,
        fecha: '2026-09-24',
        horaInicio: '11:00',
        horaFin: '13:00',
      })
      .expect(409);
  });

  it('permite bloques nocturnos, calcula 12 h y los devuelve en ambos días', async () => {
    const persona = await crearPersona('88888888');

    const created = await authorized(api().post('/api/registros'))
      .send({
        personaId: persona.id,
        fecha: '2026-11-20',
        horaInicio: '19:00',
        horaFin: '07:00',
      })
      .expect(201);

    expect(created.body.fechaFin).toBe('2026-11-21');
    expect(created.body.horasTotales).toBe(12);

    const secondDay = await authorized(api().get('/api/registros')).query({
      personaId: persona.id,
      fechaDesde: '2026-11-21',
      fechaHasta: '2026-11-21',
    });

    expect(secondDay.body).toHaveLength(1);
    expect(secondDay.body[0].id).toBe(created.body.id);
  });

  it('detecta solapamiento de un bloque nocturno con el día siguiente', async () => {
    const persona = await crearPersona('99999999');

    await authorized(api().post('/api/registros'))
      .send({
        personaId: persona.id,
        fecha: '2026-11-20',
        horaInicio: '19:00',
        horaFin: '07:00',
      })
      .expect(201);

    await authorized(api().post('/api/registros'))
      .send({
        personaId: persona.id,
        fecha: '2026-11-21',
        horaInicio: '06:00',
        horaFin: '10:00',
      })
      .expect(409);
  });

  it('cuenta un bloque nocturno en ambos días para el máximo de 4 personas', async () => {
    const personas: PersonaBody[] = [];
    for (let i = 1; i <= 5; i += 1) {
      personas.push(await crearPersona(`7777777${i}`));
    }

    for (let i = 0; i < 4; i += 1) {
      await authorized(api().post('/api/registros'))
        .send({
          personaId: personas[i].id,
          fecha: '2026-11-20',
          horaInicio: '19:00',
          horaFin: '07:00',
        })
        .expect(201);
    }

    await authorized(api().post('/api/registros'))
      .send({
        personaId: personas[4].id,
        fecha: '2026-11-21',
        horaInicio: '08:00',
        horaFin: '09:00',
      })
      .expect(409);
  });

  it('clasifica un bloque nocturno por día en el reporte', async () => {
    const persona = await crearPersona('10101010');

    await authorized(api().post('/api/registros'))
      .send({
        personaId: persona.id,
        fecha: '2026-11-20',
        horaInicio: '19:00',
        horaFin: '07:00',
      })
      .expect(201);

    const resumen = await authorized(api().get('/api/reportes/mensual'))
      .query({ year: 2026, month: 11 })
      .expect(200);

    const fila = (
      resumen.body.filas as Array<Record<string, number | string>>
    ).find((item) => item.personaId === persona.id);

    expect(fila).toMatchObject({
      diasRegistrados: 2,
      horasExtraordinarias: 0,
      recargoOrdinarioNocturno: 10,
      recargoOrdinarioDiurno: 0,
      recargoFestivoDiurno: 0,
      recargoFestivoNocturno: 0,
      totalHoras: 10,
    });

    const detalle = await authorized(api().get('/api/reportes/detalle'))
      .query({ year: 2026, month: 11 })
      .expect(200);

    const filas = detalle.body.filas as Array<{
      fecha: string;
      horaInicio: string;
      horaFin: string;
    }>;
    expect(filas.map((item) => item.fecha)).toEqual([
      '2026-11-20',
      '2026-11-21',
    ]);
    expect(filas[0]).toMatchObject({
      horaInicio: '19:00',
      horaFin: '24:00',
      recargoOrdinarioNocturno: 3,
    });
    expect(filas[1]).toMatchObject({
      horaInicio: '00:00',
      horaFin: '07:00',
      recargoOrdinarioNocturno: 7,
    });
  });

  it('no reporta horas diurnas de lunes a sábado', async () => {
    const persona = await crearPersona('40404040');

    await authorized(api().post('/api/registros'))
      .send({
        personaId: persona.id,
        fecha: '2026-09-26',
        horaInicio: '08:00',
        horaFin: '12:00',
      })
      .expect(201);

    const resumen = await authorized(api().get('/api/reportes/mensual'))
      .query({ year: 2026, month: 9 })
      .expect(200);

    const fila = (
      resumen.body.filas as Array<Record<string, number | string>>
    ).find((item) => item.personaId === persona.id);

    expect(fila).toBeUndefined();
  });

  it('permite configurar la ventana nocturna de lunes a sábado', async () => {
    const persona = await crearPersona('20202020');

    await authorized(api().post('/api/configuracion/reglas'))
      .send({
        vigenteDesde: '2026-01-01',
        horaInicioDiurno: '07:00',
        horaFinDiurno: '22:00',
      })
      .expect(201);

    await authorized(api().post('/api/registros'))
      .send({
        personaId: persona.id,
        fecha: '2026-09-24',
        horaInicio: '21:00',
        horaFin: '23:00',
      })
      .expect(201);

    const resumen = await authorized(api().get('/api/reportes/mensual'))
      .query({ year: 2026, month: 9 })
      .expect(200);

    const fila = (
      resumen.body.filas as Array<Record<string, number | string>>
    ).find((item) => item.personaId === persona.id);

    expect(fila?.recargoOrdinarioNocturno).toBe(1);
    expect(fila?.horasExtraordinarias).toBe(0);
  });

  it('permite agregar un festivo manual y lo usa en el reporte', async () => {
    const persona = await crearPersona('30303030');

    await authorized(api().post('/api/configuracion/festivos'))
      .send({
        fecha: '2026-09-24',
        nombre: 'Festivo de prueba',
      })
      .expect(201);

    await authorized(api().post('/api/registros'))
      .send({
        personaId: persona.id,
        fecha: '2026-09-24',
        horaInicio: '08:00',
        horaFin: '12:00',
      })
      .expect(201);

    const resumen = await authorized(api().get('/api/reportes/mensual'))
      .query({ year: 2026, month: 9 })
      .expect(200);

    const fila = (
      resumen.body.filas as Array<Record<string, number | string>>
    ).find((item) => item.personaId === persona.id);

    expect(fila?.recargoFestivoDiurno).toBe(4);
    expect(fila?.horasExtraordinarias).toBe(0);
  });

  it('lista los festivos calculados y permite desactivarlos', async () => {
    const festivos = await authorized(api().get('/api/configuracion/festivos'))
      .query({ year: 2026 })
      .expect(200);

    expect((festivos.body as Array<{ origen: string }>).length).toBeGreaterThan(
      0,
    );

    const manual = await authorized(api().post('/api/configuracion/festivos'))
      .send({ fecha: '2026-09-24', nombre: 'Manual' })
      .expect(201);

    await authorized(api().patch(`/api/configuracion/festivos/${manual.body.id}`))
      .send({ activo: false })
      .expect(200);

    const after = await authorized(api().get('/api/configuracion/festivos'))
      .query({ year: 2026 })
      .expect(200);

    const row = (after.body as Array<{ id: string; activo: boolean }>).find(
      (item) => item.id === manual.body.id,
    );
    expect(row?.activo).toBe(false);
  });

  it('impide más de 4 personas distintas por día', async () => {
    const personas: PersonaBody[] = [];
    for (let i = 1; i <= 5; i += 1) {
      personas.push(await crearPersona(`5555555${i}`));
    }

    for (let i = 0; i < 4; i += 1) {
      await authorized(api().post('/api/registros'))
        .send({
          personaId: personas[i].id,
          fecha: '2026-09-24',
          horaInicio: '08:00',
          horaFin: '09:00',
        })
        .expect(201);
    }

    await authorized(api().post('/api/registros'))
      .send({
        personaId: personas[4].id,
        fecha: '2026-09-24',
        horaInicio: '08:00',
        horaFin: '09:00',
      })
      .expect(409);
  });

  it('guarda el día completo de forma atómica y elimina bloques ausentes', async () => {
    const persona = await crearPersona('66666666');

    const created = await authorized(api().put('/api/registros/dia'))
      .send({
        personaId: persona.id,
        fecha: '2026-09-25',
        bloques: [
          { horaInicio: '08:00', horaFin: '12:00' },
          { horaInicio: '14:00', horaFin: '18:00' },
        ],
      })
      .expect(200);

    expect(created.body).toHaveLength(2);
    const firstBlock = created.body[0] as RegistroBody;

    const replaced = await authorized(api().put('/api/registros/dia'))
      .send({
        personaId: persona.id,
        fecha: '2026-09-25',
        bloques: [
          { id: firstBlock.id, horaInicio: '08:00', horaFin: '13:00' },
          { horaInicio: '15:00', horaFin: '17:00' },
        ],
      })
      .expect(200);

    expect(replaced.body).toHaveLength(2);

    const list = await authorized(api().get('/api/registros')).query({
      personaId: persona.id,
      fechaDesde: '2026-09-25',
      fechaHasta: '2026-09-25',
    });

    expect(list.body).toHaveLength(2);
    expect(
      (list.body as RegistroBody[]).map((registro) => registro.horaInicio),
    ).toEqual(['08:00', '15:00']);
  });

  it('no aplica cambios si el lote del día es inválido', async () => {
    const persona = await crearPersona('77777777');

    await authorized(api().put('/api/registros/dia'))
      .send({
        personaId: persona.id,
        fecha: '2026-09-26',
        bloques: [{ horaInicio: '08:00', horaFin: '12:00' }],
      })
      .expect(200);

    await authorized(api().put('/api/registros/dia'))
      .send({
        personaId: persona.id,
        fecha: '2026-09-26',
        bloques: [
          { horaInicio: '08:00', horaFin: '12:00' },
          { horaInicio: '11:00', horaFin: '13:00' },
        ],
      })
      .expect(409);

    const list = await authorized(api().get('/api/registros')).query({
      personaId: persona.id,
      fechaDesde: '2026-09-26',
      fechaHasta: '2026-09-26',
    });

    expect(list.body).toHaveLength(1);
  });
});
