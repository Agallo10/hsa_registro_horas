import {
  BadRequestException,
  ConflictException,
} from '@nestjs/common';
import {
  computeEndDate,
  overlaps,
  timeToMinutes,
  toTimestamp,
} from '../common/time.js';

export const MAX_BLOQUES_POR_DIA = 24;

export interface DayBlockInput {
  id?: string;
  fecha?: string;
  horaInicio: string;
  horaFin: string;
  observaciones?: string | null;
}

interface Interval {
  start: number;
  end: number;
}

export function assertValidDayBlocks(
  fecha: string,
  blocks: DayBlockInput[],
): void {
  if (blocks.length > MAX_BLOQUES_POR_DIA) {
    throw new BadRequestException(
      `Máximo ${MAX_BLOQUES_POR_DIA} bloques por día`,
    );
  }

  const seenIds = new Set<string>();
  const intervals: Interval[] = blocks.map((block) => {
    if (block.id) {
      if (seenIds.has(block.id)) {
        throw new BadRequestException('Bloque duplicado en la solicitud');
      }
      seenIds.add(block.id);
    }

    const start = timeToMinutes(block.horaInicio);
    const end = timeToMinutes(block.horaFin);

    if (!Number.isFinite(start) || !Number.isFinite(end)) {
      throw new BadRequestException('Hora inválida');
    }

    if (end === start) {
      throw new ConflictException(
        'La hora de fin no puede ser igual a la de inicio',
      );
    }

    const startDate = block.fecha ?? fecha;
    const endDate = computeEndDate(
      startDate,
      block.horaInicio,
      block.horaFin,
    );

    return {
      start: toTimestamp(startDate, block.horaInicio),
      end: toTimestamp(endDate, block.horaFin),
    };
  });

  const sorted = [...intervals].sort(
    (a, b) => a.start - b.start || a.end - b.end,
  );

  for (let i = 1; i < sorted.length; i += 1) {
    if (overlaps(sorted[i - 1].start, sorted[i - 1].end, sorted[i].start, sorted[i].end)) {
      throw new ConflictException(
        'El horario se solapa con otro registro del día',
      );
    }
  }
}
