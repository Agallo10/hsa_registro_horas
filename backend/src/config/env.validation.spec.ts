import { describe, expect, it } from 'vitest';
import { validateEnv } from './env.validation.js';

const strong = 'a'.repeat(32);

describe('validateEnv', () => {
  it('acepta placeholders en desarrollo', () => {
    expect(() =>
      validateEnv({
        NODE_ENV: 'development',
        JWT_ACCESS_SECRET: 'change-me-access-secret',
        JWT_REFRESH_SECRET: 'change-me-refresh-secret',
      }),
    ).not.toThrow();
  });

  it('exige secretos JWT', () => {
    expect(() => validateEnv({ NODE_ENV: 'development' })).toThrow(
      /JWT_ACCESS_SECRET/,
    );
  });

  it('rechaza placeholders en producción', () => {
    expect(() =>
      validateEnv({
        NODE_ENV: 'production',
        JWT_ACCESS_SECRET: 'cambia-este-secreto-access',
        JWT_REFRESH_SECRET: 'cambia-este-secreto-refresh',
        DB_SYNCHRONIZE: 'false',
      }),
    ).toThrow(/producción/);
  });

  it('rechaza secretos cortos en producción', () => {
    expect(() =>
      validateEnv({
        NODE_ENV: 'production',
        JWT_ACCESS_SECRET: 'short',
        JWT_REFRESH_SECRET: 'short',
        DB_SYNCHRONIZE: 'false',
      }),
    ).toThrow(/32 caracteres/);
  });

  it('rechaza synchronize en producción', () => {
    expect(() =>
      validateEnv({
        NODE_ENV: 'production',
        JWT_ACCESS_SECRET: strong,
        JWT_REFRESH_SECRET: strong,
        DB_SYNCHRONIZE: 'true',
      }),
    ).toThrow(/DB_SYNCHRONIZE/);
  });

  it('acepta configuración de producción válida', () => {
    expect(() =>
      validateEnv({
        NODE_ENV: 'production',
        JWT_ACCESS_SECRET: strong,
        JWT_REFRESH_SECRET: strong,
        DB_SYNCHRONIZE: 'false',
      }),
    ).not.toThrow();
  });
});
