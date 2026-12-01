import { describe, it, expect } from 'vitest';
import {
  clasificarBloque,
  REGLAS_POR_DEFECTO,
} from './clasificacion.js';

const SIN_FESTIVOS = new Set<string>();
const FESTIVO = new Set<string>(['2026-09-25']);

describe('clasificarBloque', () => {
  it('domingo -> recargo festivo diurno', () => {
    const c = clasificarBloque('2026-09-27', '08:00', '12:00', SIN_FESTIVOS);
    expect(c.recargoFestivoDiurno).toBe(4);
    expect(c.recargoFestivoNocturno).toBe(0);
  });

  it('domingo nocturno -> recargo festivo nocturno', () => {
    const c = clasificarBloque('2026-09-27', '22:00', '23:00', SIN_FESTIVOS);
    expect(c.recargoFestivoNocturno).toBe(1);
  });

  it('día festivo -> recargo festivo', () => {
    const c = clasificarBloque('2026-09-25', '08:00', '12:00', FESTIVO);
    expect(c.recargoFestivoDiurno).toBe(4);
  });

  it('sábado es día normal: solo el tramo nocturno genera recargo', () => {
    const diurno = clasificarBloque(
      '2026-09-26',
      '08:00',
      '12:00',
      SIN_FESTIVOS,
    );
    expect(diurno.recargoOrdinarioDiurno).toBe(0);
    expect(diurno.recargoOrdinarioNocturno).toBe(0);
    expect(diurno.horasExtraordinarias).toBe(0);

    const nocturno = clasificarBloque(
      '2026-09-26',
      '22:00',
      '23:00',
      SIN_FESTIVOS,
    );
    expect(nocturno.recargoOrdinarioNocturno).toBe(1);
  });

  it('lunes-viernes diurno no genera recargo', () => {
    const c = clasificarBloque('2026-09-24', '08:00', '18:00', SIN_FESTIVOS);
    expect(c.recargoOrdinarioDiurno).toBe(0);
    expect(c.recargoOrdinarioNocturno).toBe(0);
    expect(c.horasExtraordinarias).toBe(0);
  });

  it('lunes-viernes nocturno genera recargo ordinario nocturno', () => {
    const c = clasificarBloque('2026-09-24', '20:00', '23:00', SIN_FESTIVOS);
    expect(c.recargoOrdinarioNocturno).toBe(2);
    expect(c.horasExtraordinarias).toBe(0);
  });

  it('bloque festivo que cruza 21:00 se divide diurno/nocturno', () => {
    const c = clasificarBloque('2026-09-25', '20:00', '22:00', FESTIVO);
    expect(c.recargoFestivoDiurno).toBe(1);
    expect(c.recargoFestivoNocturno).toBe(1);
  });

  it('respeta una ventana diurna personalizada', () => {
    const reglas = { ...REGLAS_POR_DEFECTO, diurnoFin: 22 * 60 };

    const festivo = clasificarBloque(
      '2026-09-25',
      '21:00',
      '23:00',
      FESTIVO,
      reglas,
    );
    expect(festivo.recargoFestivoDiurno).toBe(1);
    expect(festivo.recargoFestivoNocturno).toBe(1);

    const ordinario = clasificarBloque(
      '2026-09-24',
      '21:00',
      '23:00',
      SIN_FESTIVOS,
      reglas,
    );
    expect(ordinario.recargoOrdinarioNocturno).toBe(1);
  });
});
