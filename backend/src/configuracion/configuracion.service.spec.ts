import { describe, expect, it } from 'vitest';
import { ConfiguracionService } from './configuracion.service.js';
import { REGLAS_POR_DEFECTO } from '../reportes/clasificacion.js';

const service = new ConfiguracionService(
  {} as never,
  {} as never,
);

const reglas = (diurnoFin: number) => ({
  ...REGLAS_POR_DEFECTO,
  diurnoFin,
});

describe('ConfiguracionService.buildReglasResolver', () => {
  it('usa la versión vigente en la fecha del bloque', () => {
    const resolver = service.buildReglasResolver([
      { vigenteDesde: '2000-01-01', reglas: reglas(21 * 60) },
      { vigenteDesde: '2026-06-01', reglas: reglas(22 * 60) },
    ]);

    expect(resolver('2026-05-31').diurnoFin).toBe(21 * 60);
    expect(resolver('2026-06-01').diurnoFin).toBe(22 * 60);
    expect(resolver('2026-12-01').diurnoFin).toBe(22 * 60);
  });

  it('usa los valores por defecto si no hay versiones', () => {
    const resolver = service.buildReglasResolver([]);
    expect(resolver('2026-01-01')).toEqual(REGLAS_POR_DEFECTO);
  });

  it('usa los valores por defecto para fechas anteriores a la primera versión', () => {
    const resolver = service.buildReglasResolver([
      { vigenteDesde: '2026-06-01', reglas: reglas(22 * 60) },
    ]);
    expect(resolver('2026-01-01')).toEqual(REGLAS_POR_DEFECTO);
  });
});
