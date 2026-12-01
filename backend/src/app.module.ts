import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuthModule } from './auth/auth.module.js';
import { UsersModule } from './users/users.module.js';
import { PersonasModule } from './personas/personas.module.js';
import { RegistrosModule } from './registros/registros.module.js';
import { ReportesModule } from './reportes/reportes.module.js';
import { ConfiguracionModule } from './configuracion/configuracion.module.js';
import { HealthController } from './health/health.controller.js';
import { JwtAuthGuard } from './common/guards/jwt-auth.guard.js';
import { RolesGuard } from './common/guards/roles.guard.js';
import { validateEnv } from './config/env.validation.js';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      // En desarrollo se usa .env.example como fallback para arrancar sin .env.
      // En producción el contenedor no incluye .env.example y validateEnv
      // rechaza cualquier secreto de ejemplo.
      envFilePath: ['.env', '.env.example'],
      validate: validateEnv,
    }),
    ThrottlerModule.forRootAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (config: ConfigService) => [
        {
          ttl: Number(config.get<string>('THROTTLE_TTL', '60000')),
          limit: Number(config.get<string>('THROTTLE_LIMIT', '100')),
        },
      ],
    }),
    TypeOrmModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => {
        const sync = config.get<string>('DB_SYNCHRONIZE', 'true') !== 'false';
        return {
          type: 'postgres' as const,
          host: config.get<string>('DATABASE_HOST', 'localhost'),
          port: Number(config.get('DATABASE_PORT', 5432)),
          username: config.get<string>('DATABASE_USER'),
          password: config.get<string>('DATABASE_PASSWORD', ''),
          database: config.get<string>('DATABASE_NAME', 'registro_horas'),
          autoLoadEntities: true,
          synchronize: sync,
          migrationsRun: !sync,
          migrations: ['dist/migrations/*.js'],
        };
      },
    }),
    AuthModule,
    UsersModule,
    PersonasModule,
    RegistrosModule,
    ReportesModule,
    ConfiguracionModule,
  ],
  controllers: [HealthController],
  providers: [
    { provide: APP_GUARD, useClass: ThrottlerGuard },
    { provide: APP_GUARD, useClass: JwtAuthGuard },
    { provide: APP_GUARD, useClass: RolesGuard },
  ],
})
export class AppModule {}
