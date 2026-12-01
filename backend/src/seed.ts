import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module.js';
import { UsersService } from './users/users.service.js';
import { PersonasService } from './personas/personas.service.js';
import { Role } from './common/role.enum.js';

const DEMO_PERSONAS: Array<{
  nombre: string;
  documento: string;
  correo?: string;
}> = [
  { nombre: 'Ana Gómez', documento: '12345678', correo: 'ana@hospital.local' },
  { nombre: 'Luis Pérez', documento: '23456789', correo: 'luis@hospital.local' },
  { nombre: 'María Ríos', documento: '34567890' },
];

async function run() {
  const app = await NestFactory.createApplicationContext(AppModule, {
    logger: ['error', 'warn'],
  });

  const usersService = app.get(UsersService);
  const personasService = app.get(PersonasService);
  const isProduction = process.env.NODE_ENV === 'production';

  const adminCorreo = process.env.SEED_ADMIN_CORREO ?? 'admin@hospital.local';
  const existingAdmin = await usersService.findByCorreo(adminCorreo);
  if (!existingAdmin) {
    const adminPassword =
      process.env.SEED_ADMIN_PASSWORD ?? (isProduction ? undefined : 'admin123');

    if (!adminPassword) {
      throw new Error(
        'SEED_ADMIN_PASSWORD es obligatorio para crear el supervisor en producción',
      );
    }
    if (isProduction && adminPassword === 'admin123') {
      throw new Error(
        'SEED_ADMIN_PASSWORD no puede ser la contraseña por defecto en producción',
      );
    }

    await usersService.create({
      nombre: process.env.SEED_ADMIN_NOMBRE ?? 'Administrador',
      correo: adminCorreo,
      password: adminPassword,
      rol: Role.Administrador,
    });
    console.log(`Supervisor "${adminCorreo}" creado.`);
  } else {
    console.log(`Supervisor "${adminCorreo}" ya existe.`);
  }

  const personas = await personasService.findAll();
  const seedDemo =
    process.env.SEED_DEMO_PERSONAS === 'true' ||
    (!isProduction && personas.length === 0);

  if (personas.length === 0 && seedDemo) {
    for (const p of DEMO_PERSONAS) {
      await personasService.create(p);
    }
    console.log('Personas de prueba creadas.');
  } else if (personas.length === 0) {
    console.log(
      'No se crean personas de prueba en producción (SEED_DEMO_PERSONAS=true para forzarlo).',
    );
  } else {
    console.log('Ya existen personas; se omitió el seed de personas.');
  }

  await app.close();
}

await run();
