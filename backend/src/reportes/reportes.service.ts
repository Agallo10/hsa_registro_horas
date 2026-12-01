import { Injectable } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { Persona } from '../personas/persona.entity.js';
import { ReporteQueryDto } from './dto/reporte-query.dto.js';
import { splitByDay } from '../common/time.js';
import { ConfiguracionService } from '../configuracion/configuracion.service.js';
import {
  Clasificacion,
  CLASIFICACION_VACIA,
  clasificarBloque,
} from './clasificacion.js';

export interface ResumenFila extends Clasificacion {
  personaId: string;
  nombre: string;
  documento: string;
  correo: string | null;
  area: string | null;
  activo: boolean;
  diasRegistrados: number;
  dias: number[];
  totalHoras: number;
}

export interface DetalleFila extends Clasificacion {
  personaId: string;
  nombre: string;
  documento: string;
  fecha: string;
  horaInicio: string;
  horaFin: string;
  observaciones: string | null;
}

interface RegistroFila {
  personaId: string;
  fecha: string;
  horaInicio: string;
  horaFin: string;
  observaciones?: string | null;
}

@Injectable()
export class ReportesService {
  constructor(
    private readonly dataSource: DataSource,
    private readonly configuracionService: ConfiguracionService,
  ) {}

  private rango(dto: ReporteQueryDto): { desde: string; hasta: string } {
    const month = String(dto.month).padStart(2, '0');
    const desde = `${dto.year}-${month}-01`;
    const lastDay = new Date(Date.UTC(dto.year, dto.month, 0)).getUTCDate();
    const hasta = `${dto.year}-${month}-${String(lastDay).padStart(2, '0')}`;
    return { desde, hasta };
  }

  private async cargarRegistros(
    desde: string,
    hasta: string,
  ): Promise<RegistroFila[]> {
    const rows: Array<{
      personaId: string;
      fecha: string;
      horaInicio: string;
      horaFin: string;
      observaciones: string | null;
    }> = await this.dataSource.query(
      `
      SELECT
        persona_id AS "personaId",
        fecha::text AS "fecha",
        to_char(hora_inicio, 'HH24:MI') AS "horaInicio",
        to_char(hora_fin, 'HH24:MI') AS "horaFin",
        observaciones AS "observaciones"
      FROM registro_hora
      WHERE fecha <= $2 AND fecha_fin >= $1
      ORDER BY fecha ASC, hora_inicio ASC
      `,
      [desde, hasta],
    );
    return rows;
  }

  async resumenMensual(dto: ReporteQueryDto): Promise<ResumenFila[]> {
    const { desde, hasta } = this.rango(dto);
    const [personas, registros, versiones, festivos] = await Promise.all([
      this.dataSource
        .getRepository(Persona)
        .find({ order: { nombre: 'ASC' } }),
      this.cargarRegistros(desde, hasta),
      this.configuracionService.getReglasVersiones(hasta),
      this.configuracionService.getFestivosSet(dto.year),
    ]);
    const reglasPara = this.configuracionService.buildReglasResolver(
      versiones,
    );

    const acumulado = new Map<string, Clasificacion & { dias: Set<string> }>();
    for (const p of personas) {
      acumulado.set(p.id, { ...CLASIFICACION_VACIA, dias: new Set<string>() });
    }

    for (const r of registros) {
      const bucket = acumulado.get(r.personaId);
      if (!bucket) {
        continue;
      }

      for (const segment of splitByDay(
        r.fecha,
        r.horaInicio,
        r.horaFin,
      )) {
        if (segment.fecha < desde || segment.fecha > hasta) {
          continue;
        }
        const c = clasificarBloque(
          segment.fecha,
          segment.horaInicio,
          segment.horaFin,
          festivos,
          reglasPara(segment.fecha),
        );
        const totalSegmento =
          c.recargoOrdinarioDiurno +
          c.recargoOrdinarioNocturno +
          c.recargoFestivoDiurno +
          c.recargoFestivoNocturno +
          c.horasExtraordinarias;
        if (totalSegmento <= 0) {
          continue;
        }

        bucket.recargoOrdinarioDiurno += c.recargoOrdinarioDiurno;
        bucket.recargoOrdinarioNocturno += c.recargoOrdinarioNocturno;
        bucket.recargoFestivoDiurno += c.recargoFestivoDiurno;
        bucket.recargoFestivoNocturno += c.recargoFestivoNocturno;
        bucket.horasExtraordinarias += c.horasExtraordinarias;
        bucket.dias.add(segment.fecha);
      }
    }

    return personas
      .filter((p) => (acumulado.get(p.id)?.dias.size ?? 0) > 0)
      .map((p) => {
        const bucket = acumulado.get(p.id)!;
        const fila: ResumenFila = {
          personaId: p.id,
          nombre: p.nombre,
          documento: p.documento,
          correo: p.correo,
          area: p.area,
          activo: p.activo,
          diasRegistrados: bucket.dias.size,
          dias: [...bucket.dias]
            .map((fecha) => Number(fecha.slice(8, 10)))
            .sort((a, b) => a - b),
          recargoOrdinarioDiurno: redondear(bucket.recargoOrdinarioDiurno),
          recargoOrdinarioNocturno: redondear(bucket.recargoOrdinarioNocturno),
          recargoFestivoDiurno: redondear(bucket.recargoFestivoDiurno),
          recargoFestivoNocturno: redondear(bucket.recargoFestivoNocturno),
          horasExtraordinarias: redondear(bucket.horasExtraordinarias),
          totalHoras: 0,
        };
        fila.totalHoras = redondear(
          fila.recargoOrdinarioDiurno +
            fila.recargoOrdinarioNocturno +
            fila.recargoFestivoDiurno +
            fila.recargoFestivoNocturno +
            fila.horasExtraordinarias,
        );
        return fila;
      });
  }

  async detalleMensual(dto: ReporteQueryDto): Promise<DetalleFila[]> {
    const { desde, hasta } = this.rango(dto);
    const [versiones, festivos] = await Promise.all([
      this.configuracionService.getReglasVersiones(hasta),
      this.configuracionService.getFestivosSet(dto.year),
    ]);
    const reglasPara = this.configuracionService.buildReglasResolver(
      versiones,
    );

    const rows: Array<{
      personaId: string;
      nombre: string;
      documento: string;
      fecha: string;
      horaInicio: string;
      horaFin: string;
      observaciones: string | null;
    }> = await this.dataSource.query(
      `
      SELECT
        p.id AS "personaId",
        p.nombre AS "nombre",
        p.documento AS "documento",
        r.fecha::text AS "fecha",
        to_char(r.hora_inicio, 'HH24:MI') AS "horaInicio",
        to_char(r.hora_fin, 'HH24:MI') AS "horaFin",
        r.observaciones AS "observaciones"
      FROM registro_hora r
      INNER JOIN persona p ON p.id = r.persona_id
      WHERE r.fecha <= $2 AND r.fecha_fin >= $1
      ORDER BY p.nombre ASC, r.fecha ASC, r.hora_inicio ASC
      `,
      [desde, hasta],
    );

    const filas: DetalleFila[] = [];
    for (const r of rows) {
      for (const segment of splitByDay(
        r.fecha,
        r.horaInicio,
        r.horaFin,
      )) {
        if (segment.fecha < desde || segment.fecha > hasta) {
          continue;
        }
        const c = clasificarBloque(
          segment.fecha,
          segment.horaInicio,
          segment.horaFin,
          festivos,
          reglasPara(segment.fecha),
        );
        const totalSegmento =
          c.recargoOrdinarioDiurno +
          c.recargoOrdinarioNocturno +
          c.recargoFestivoDiurno +
          c.recargoFestivoNocturno +
          c.horasExtraordinarias;
        if (totalSegmento <= 0) {
          continue;
        }
        filas.push({
          personaId: r.personaId,
          nombre: r.nombre,
          documento: r.documento,
          fecha: segment.fecha,
          horaInicio: segment.horaInicio,
          horaFin: segment.horaFin,
          observaciones: r.observaciones,
          ...c,
        });
      }
    }
    return filas;
  }
}

function redondear(n: number): number {
  return Math.round(n * 100) / 100;
}
