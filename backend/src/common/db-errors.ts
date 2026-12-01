interface DriverError {
  code?: string;
  constraint?: string;
}

export function isUniqueViolation(error: unknown): boolean {
  const driverError = (error as { driverError?: DriverError }).driverError;
  return driverError?.code === '23505';
}
