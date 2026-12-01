export function toMinutes(time: string): number {
  const [h, m] = time.split(':').map(Number);
  return h * 60 + m;
}

function dayTimestamp(fecha: string): number {
  const [year, month, day] = fecha.split('-').map(Number);
  return Date.UTC(year, month - 1, day);
}

export function addDays(fecha: string, days: number): string {
  const date = new Date(`${fecha}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

export function computeEndDate(
  fecha: string,
  horaInicio: string,
  horaFin: string,
): string {
  return toMinutes(horaFin) < toMinutes(horaInicio)
    ? addDays(fecha, 1)
    : fecha;
}

export function hoursBetween(inicio: string, fin: string): number {
  const diff = toMinutes(fin) - toMinutes(inicio);
  if (diff === 0) {
    return 0;
  }
  const minutes = diff > 0 ? diff : diff + 24 * 60;
  return Math.round((minutes / 60) * 100) / 100;
}

export function blockInterval(
  fecha: string,
  horaInicio: string,
  horaFin: string,
): { start: number; end: number } {
  const start = dayTimestamp(fecha) + toMinutes(horaInicio) * 60_000;
  const end =
    dayTimestamp(computeEndDate(fecha, horaInicio, horaFin)) +
    toMinutes(horaFin) * 60_000;
  return { start, end };
}

export function intervalsOverlap(
  aStart: number,
  aEnd: number,
  bStart: number,
  bEnd: number,
): boolean {
  return aStart < bEnd && bStart < aEnd;
}

export function blocksOverlap(
  a: { horaInicio: string; horaFin: string },
  b: { horaInicio: string; horaFin: string },
): boolean {
  return intervalsOverlap(
    toMinutes(a.horaInicio),
    toMinutes(a.horaFin),
    toMinutes(b.horaInicio),
    toMinutes(b.horaFin),
  );
}

export function blockDates(
  fecha: string,
  horaInicio: string,
  horaFin: string,
): string[] {
  if (toMinutes(horaInicio) === toMinutes(horaFin)) {
    return [];
  }
  const endDate = computeEndDate(fecha, horaInicio, horaFin);
  const dates: string[] = [];
  let current = fecha;
  while (current <= endDate) {
    dates.push(current);
    current = addDays(current, 1);
  }
  return dates;
}

export function hoursForDate(
  fecha: string,
  horaInicio: string,
  horaFin: string,
  date: string,
): number {
  let start = toMinutes(horaInicio);
  let end = toMinutes(horaFin);
  if (end < start) {
    end += 24 * 60;
  }
  if (end === start) {
    return 0;
  }

  const offset = Math.round(
    (dayTimestamp(date) - dayTimestamp(fecha)) / 86_400_000,
  );
  if (offset < 0 || offset > 1) {
    return 0;
  }

  const dayStart = offset * 24 * 60;
  const minutes = Math.max(
    0,
    Math.min(end, dayStart + 24 * 60) - Math.max(start, dayStart),
  );
  return Math.round((minutes / 60) * 100) / 100;
}
