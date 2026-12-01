import { describe, expect, it } from 'vitest';
import {
  addDays,
  computeEndDate,
  computeHours,
  minutesToTime,
  splitByDay,
} from './time.js';

describe('time helpers', () => {
  it('calcula horas de un bloque diurno', () => {
    expect(computeHours('08:00', '12:30')).toBe(4.5);
  });

  it('calcula horas de un bloque nocturno', () => {
    expect(computeHours('19:00', '07:00')).toBe(12);
    expect(computeEndDate('2026-11-20', '19:00', '07:00')).toBe(
      '2026-11-21',
    );
  });

  it('devuelve 0 para bloques vacíos', () => {
    expect(computeHours('08:00', '08:00')).toBe(0);
  });

  it('suma y resta días sin problemas de zona horaria', () => {
    expect(addDays('2026-11-20', 1)).toBe('2026-11-21');
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28');
  });

  it('divide un bloque nocturno en dos días', () => {
    expect(splitByDay('2026-11-20', '19:00', '07:00')).toEqual([
      {
        fecha: '2026-11-20',
        horaInicio: '19:00',
        horaFin: '24:00',
        minutes: 300,
      },
      {
        fecha: '2026-11-21',
        horaInicio: '00:00',
        horaFin: '07:00',
        minutes: 420,
      },
    ]);
  });

  it('formatea minutos incluyendo el borde de medianoche', () => {
    expect(minutesToTime(0)).toBe('00:00');
    expect(minutesToTime(1440)).toBe('24:00');
  });
});
