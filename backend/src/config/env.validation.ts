const PLACEHOLDER_SECRETS = new Set([
  'cambia-este-secreto-access',
  'cambia-este-secreto-refresh',
  'change-me-access-secret',
  'change-me-refresh-secret',
]);

export function validateEnv(
  config: Record<string, unknown>,
): Record<string, unknown> {
  const env = { ...config };
  const nodeEnv = String(env.NODE_ENV ?? 'development');
  const isProduction = nodeEnv === 'production';

  const accessSecret = String(env.JWT_ACCESS_SECRET ?? '');
  const refreshSecret = String(env.JWT_REFRESH_SECRET ?? '');

  if (!accessSecret || !refreshSecret) {
    throw new Error(
      'JWT_ACCESS_SECRET y JWT_REFRESH_SECRET son obligatorios',
    );
  }

  if (isProduction) {
    if (
      PLACEHOLDER_SECRETS.has(accessSecret) ||
      PLACEHOLDER_SECRETS.has(refreshSecret)
    ) {
      throw new Error(
        'Los secretos JWT no pueden ser los valores de ejemplo en producción',
      );
    }

    if (accessSecret.length < 32 || refreshSecret.length < 32) {
      throw new Error(
        'Los secretos JWT deben tener al menos 32 caracteres en producción',
      );
    }

    if (String(env.DB_SYNCHRONIZE ?? 'true') !== 'false') {
      throw new Error('DB_SYNCHRONIZE debe ser false en producción');
    }
  }

  return env;
}
