import { describe, expect, it } from 'vitest';
import {
  blockDates,
  blockInterval,
  blocksOverlap,
  hoursBetween,
  hoursForDate,
  intervalsOverlap,
  toMinutes,
} from './time';

describe('registro time helpers', () => {
  it('convierte HH:mm a minutos', () => {
    expect(toMinutes('00:00')).toBe(0);
    expect(toMinutes('08:30')).toBe(510);
    expect(toMinutes('23:59')).toBe(1439);
  });

  it('calcula horas decimales', () => {
    expect(hoursBetween('08:00', '12:00')).toBe(4);
    expect(hoursBetween('08:00', '12:30')).toBe(4.5);
    expect(hoursBetween('08:15', '10:00')).toBe(1.75);
  });

  it('calcula horas de un bloque nocturno', () => {
    expect(hoursBetween('19:00', '07:00')).toBe(12);
    expect(hoursBetween('08:00', '08:00')).toBe(0);
  });

  it('detecta solapamiento y permite bordes', () => {
    expect(
      blocksOverlap(
        { horaInicio: '08:00', horaFin: '12:00' },
        { horaInicio: '11:00', horaFin: '13:00' },
      ),
    ).toBe(true);
    expect(
      blocksOverlap(
        { horaInicio: '08:00', horaFin: '12:00' },
        { horaInicio: '12:00', horaFin: '13:00' },
      ),
    ).toBe(false);
  });

  it('marca los dos días de un bloque nocturno', () => {
    expect(blockDates('2026-11-20', '19:00', '07:00')).toEqual([
      '2026-11-20',
      '2026-11-21',
    ]);
    expect(hoursForDate('2026-11-20', '19:00', '07:00', '2026-11-20')).toBe(
      5,
    );
    expect(hoursForDate('2026-11-20', '19:00', '07:00', '2026-11-21')).toBe(
      7,
    );
  });

  it('detecta solapamiento nocturno contra el día siguiente', () => {
    const nocturno = blockInterval('2026-11-20', '19:00', '07:00');
    const siguiente = blockInterval('2026-11-21', '06:00', '10:00');
    expect(
      intervalsOverlap(
        nocturno.start,
        nocturno.end,
        siguiente.start,
        siguiente.end,
      ),
    ).toBe(true);
  });
});
