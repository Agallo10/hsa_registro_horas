export interface Clasificacion {
  recargoOrdinarioDiurno: number;
  recargoOrdinarioNocturno: number;
  recargoFestivoDiurno: number;
  recargoFestivoNocturno: number;
  horasExtraordinarias: number;
}

export const CLASIFICACION_VACIA: Clasificacion = {
  recargoOrdinarioDiurno: 0,
  recargoOrdinarioNocturno: 0,
  recargoFestivoDiurno: 0,
  recargoFestivoNocturno: 0,
  horasExtraordinarias: 0,
};

export interface ReglasClasificacion {
  diurnoInicio: number;
  diurnoFin: number;
}

export const REGLAS_POR_DEFECTO: ReglasClasificacion = {
  diurnoInicio: 7 * 60,
  diurnoFin: 21 * 60,
};

export const timeToMinutes = (time: string): number => {
  const [h, m] = time.split(':').map(Number);
  return h * 60 + m;
};

const overlap = (
  inicio: number,
  fin: number,
  desde: number,
  hasta: number,
): number => Math.max(0, Math.min(fin, hasta) - Math.max(inicio, desde));

const redondear = (minutos: number): number =>
  Math.round((minutos / 60) * 100) / 100;

export function dayOfWeek(fecha: string): number {
  return new Date(`${fecha}T00:00:00Z`).getUTCDay();
}

/**
 * Clasifica un bloque de horas (dentro de un mismo día) en las categorías del reporte.
 * - domingo/festivo -> recargo festivo (diurno/nocturno), todo el día.
 * - lunes a sábado -> solo el tramo nocturno (complemento de la jornada diurna)
 *   genera recargo ordinario nocturno; el resto es jornada ordinaria.
 * Las horas extra quedan sin regla por ahora y siempre valen 0.
 */
export function clasificarBloque(
  fecha: string,
  horaInicio: string,
  horaFin: string,
  festivos: Set<string>,
  reglas: ReglasClasificacion = REGLAS_POR_DEFECTO,
): Clasificacion {
  const resultado: Clasificacion = { ...CLASIFICACION_VACIA };

  const inicio = timeToMinutes(horaInicio);
  const fin = timeToMinutes(horaFin);
  if (fin <= inicio) {
    return resultado;
  }

  const dow = dayOfWeek(fecha);
  const esFestivo = dow === 0 || festivos.has(fecha);

  const diurno = overlap(inicio, fin, reglas.diurnoInicio, reglas.diurnoFin);
  const nocturno = fin - inicio - diurno;

  if (esFestivo) {
    resultado.recargoFestivoDiurno = redondear(diurno);
    resultado.recargoFestivoNocturno = redondear(nocturno);
  } else {
    resultado.recargoOrdinarioNocturno = redondear(nocturno);
  }

  return resultado;
}
