export const timeToMinutes = (time: string): number => {
  const [h, m] = time.split(':').map(Number);
  return h * 60 + m;
};

export const minutesToHours = (minutes: number): number =>
  Math.round((minutes / 60) * 100) / 100;

export const minutesToTime = (minutes: number): string => {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
};

export const addDays = (fecha: string, days: number): string => {
  const date = new Date(`${fecha}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
};

export const toTimestamp = (fecha: string, time: string): number => {
  const [year, month, day] = fecha.split('-').map(Number);
  return Date.UTC(year, month - 1, day) + timeToMinutes(time) * 60_000;
};

export const computeEndDate = (
  fecha: string,
  horaInicio: string,
  horaFin: string,
): string =>
  timeToMinutes(horaFin) < timeToMinutes(horaInicio)
    ? addDays(fecha, 1)
    : fecha;

export const computeHours = (horaInicio: string, horaFin: string): number => {
  const diff = timeToMinutes(horaFin) - timeToMinutes(horaInicio);
  if (diff === 0) {
    return 0;
  }
  const minutes = diff > 0 ? diff : diff + 24 * 60;
  return minutesToHours(minutes);
};

export const overlaps = (
  aStart: number,
  aEnd: number,
  bStart: number,
  bEnd: number,
): boolean => aStart < bEnd && bStart < aEnd;

export interface DaySegment {
  fecha: string;
  horaInicio: string;
  horaFin: string;
  minutes: number;
}

/**
 * Divide un bloque (posiblemente nocturno) en segmentos por día calendario.
 * Un bloque 19:00-07:00 genera 19:00-24:00 del día inicial y 00:00-07:00 del
 * día siguiente.
 */
export function splitByDay(
  fecha: string,
  horaInicio: string,
  horaFin: string,
): DaySegment[] {
  const start = timeToMinutes(horaInicio);
  let end = timeToMinutes(horaFin);
  if (end < start) {
    end += 24 * 60;
  }
  if (end <= start) {
    return [];
  }

  const segments: DaySegment[] = [];
  let cursor = start;

  while (cursor < end) {
    const dayOffset = Math.floor(cursor / (24 * 60));
    const dayStart = dayOffset * 24 * 60;
    const segmentStart = cursor - dayStart;
    const segmentEnd = Math.min(end - dayStart, 24 * 60);
    segments.push({
      fecha: addDays(fecha, dayOffset),
      horaInicio: minutesToTime(segmentStart),
      horaFin: minutesToTime(segmentEnd),
      minutes: segmentEnd - segmentStart,
    });
    cursor = dayStart + segmentEnd;
  }

  return segments;
}
