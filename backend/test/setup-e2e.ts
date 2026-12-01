process.env.NODE_ENV ??= 'test';
process.env.DATABASE_HOST ??= 'localhost';
process.env.DATABASE_PORT ??= '5432';
process.env.DATABASE_USER ??= process.env.USER ?? 'postgres';
process.env.DATABASE_PASSWORD ??= '';
process.env.DATABASE_NAME ??= 'registro_horas_e2e';
process.env.DB_SYNCHRONIZE ??= 'true';
process.env.JWT_ACCESS_SECRET ??=
  'test-access-secret-with-enough-length-123';
process.env.JWT_REFRESH_SECRET ??=
  'test-refresh-secret-with-enough-length-123';
process.env.JWT_ACCESS_TTL ??= '15m';
process.env.JWT_REFRESH_TTL ??= '7d';
process.env.THROTTLE_TTL ??= '60000';
process.env.THROTTLE_LIMIT ??= '10000';
