import { BadRequestException, ConflictException } from '@nestjs/common';
import { describe, expect, it } from 'vitest';
import { assertValidDayBlocks, MAX_BLOQUES_POR_DIA } from './day-blocks.js';

const FECHA = '2026-11-20';

const block = (
  horaInicio: string,
  horaFin: string,
  id?: string,
  fecha?: string,
) => ({ horaInicio, horaFin, id, fecha });

describe('assertValidDayBlocks', () => {
  it('acepta bloques separados y bloques que se tocan en el borde', () => {
    expect(() =>
      assertValidDayBlocks(FECHA, [
        block('08:00', '12:00'),
        block('12:00', '16:00'),
        block('18:00', '20:00'),
      ]),
    ).not.toThrow();
  });

  it('acepta un bloque nocturno', () => {
    expect(() =>
      assertValidDayBlocks(FECHA, [block('19:00', '07:00')]),
    ).not.toThrow();
  });

  it('rechaza bloques solapados', () => {
    expect(() =>
      assertValidDayBlocks(FECHA, [
        block('08:00', '12:00'),
        block('11:00', '13:00'),
      ]),
    ).toThrow(ConflictException);
  });

  it('rechaza un bloque contenido en otro', () => {
    expect(() =>
      assertValidDayBlocks(FECHA, [
        block('08:00', '18:00'),
        block('10:00', '11:00'),
      ]),
    ).toThrow(ConflictException);
  });

  it('rechaza hora fin igual a inicio', () => {
    expect(() =>
      assertValidDayBlocks(FECHA, [block('12:00', '12:00')]),
    ).toThrow(ConflictException);
  });

  it('detecta solapamiento entre un bloque nocturno y el día siguiente', () => {
    expect(() =>
      assertValidDayBlocks(FECHA, [
        block('19:00', '07:00'),
        block('06:00', '10:00', undefined, '2026-11-21'),
      ]),
    ).toThrow(ConflictException);
  });

  it('rechaza ids duplicados', () => {
    expect(() =>
      assertValidDayBlocks(FECHA, [
        block('08:00', '10:00', '11111111-1111-1111-1111-111111111111'),
        block('10:00', '12:00', '11111111-1111-1111-1111-111111111111'),
      ]),
    ).toThrow(BadRequestException);
  });

  it('rechaza más bloques que el máximo permitido', () => {
    const bloques = Array.from(
      { length: MAX_BLOQUES_POR_DIA + 1 },
      (_, i) =>
        block(
          `${String(i).padStart(2, '0')}:00`,
          `${String(i).padStart(2, '0')}:30`,
        ),
    );
    expect(() => assertValidDayBlocks(FECHA, bloques)).toThrow(
      BadRequestException,
    );
  });
});
