import { describe, expect, it } from 'vitest';
import ExcelJS from 'exceljs';
import type {
  DetalleFila,
  Festivo,
  ResumenFila,
} from '../../types';
import {
  buildExportRows,
  buildReporteWorkbook,
  type ReporteExportInput,
} from './exportar';

const persona: ResumenFila = {
  personaId: 'p1',
  nombre: 'JHONNY JESUS ANGULO CORTES',
  documento: '12.914.371',
  correo: null,
  area: 'FACTURACION',
  activo: true,
  diasRegistrados: 3,
  dias: [20, 21, 22],
  recargoOrdinarioDiurno: 0,
  recargoOrdinarioNocturno: 10,
  recargoFestivoDiurno: 4,
  recargoFestivoNocturno: 0,
  horasExtraordinarias: 0,
  totalHoras: 14,
};

function detalle(
  fecha: string,
  categories: Partial<DetalleFila> = {},
): DetalleFila {
  return {
    personaId: 'p1',
    nombre: persona.nombre,
    documento: persona.documento,
    fecha,
    horaInicio: '00:00',
    horaFin: '00:00',
    observaciones: null,
    recargoOrdinarioDiurno: 0,
    recargoOrdinarioNocturno: 0,
    recargoFestivoDiurno: 0,
    recargoFestivoNocturno: 0,
    horasExtraordinarias: 0,
    ...categories,
  };
}

const festivo: Festivo = {
  id: 'f1',
  fecha: '2026-11-18',
  nombre: 'Festivo manual',
  origen: 'manual',
  activo: true,
};

const input: ReporteExportInput = {
  filas: [persona],
  detalle: [
    detalle('2026-11-20', { recargoOrdinarioNocturno: 3 }),
    detalle('2026-11-21', { recargoOrdinarioNocturno: 7 }),
    detalle('2026-11-22', { recargoFestivoDiurno: 4 }),
    detalle('2026-11-23', {}),
  ],
  festivos: [festivo],
  year: '2026',
  month: '11',
};

describe('buildExportRows', () => {
  it('agrupa por persona/día y descarta filas sin recargo', () => {
    const { resumen, detalle: rows } = buildExportRows(input);

    expect(rows).toHaveLength(3);
    expect(rows.map((row) => row.fecha)).toEqual([
      '2026-11-20',
      '2026-11-21',
      '2026-11-22',
    ]);
    expect(rows[0]).toMatchObject({
      tipoDia: 'Ordinario',
      ordinarioNocturno: 3,
      total: 3,
    });
    expect(rows[2]).toMatchObject({
      tipoDia: 'Dominical/Festivo',
      festivoDiurno: 4,
      total: 4,
    });
    expect(resumen).toHaveLength(1);
    expect(resumen[0]).toMatchObject({
      dias: '20, 21, 22',
      diasCount: 3,
      extra: 0,
      ordinarioNocturno: 10,
      festivoDiurno: 4,
      total: 14,
    });
  });
});

describe('buildReporteWorkbook', () => {
  it('incluye una imagen en el reporte', async () => {
    const png =
      'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9Y9Zl0sAAAAASUVORK5CYII=';
    const buffer = await buildReporteWorkbook(input, png);
    expect(buffer.byteLength).toBeGreaterThan(0);
  });

  it('genera las tres hojas con los datos y el control', async () => {
    const buffer = await buildReporteWorkbook(input, null);
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(buffer);

    expect(wb.worksheets.map((sheet) => sheet.name)).toEqual([
      'Reporte',
      'Detalle',
      'Festivos',
    ]);

    const reporte = wb.getWorksheet('Reporte')!;
    expect(reporte.getCell('A6').value).toBe(persona.nombre);
    expect(reporte.getCell('D6').value).toBe('20, 21, 22');
    expect(reporte.getCell('F6').value).toMatchObject({ result: 10 });
    expect(
      (reporte.getCell('F6').value as { formula: string }).formula,
    ).toContain('SUMIFS');
    expect(reporte.getCell('I6').value).toMatchObject({ result: 14 });

    const detalleSheet = wb.getWorksheet('Detalle')!;
    expect(detalleSheet.getCell('A5').value).toBe(persona.nombre);
    expect(detalleSheet.getCell('H5').value).toBe(3);
    expect(detalleSheet.getCell('H6').value).toBe(7);
    expect(detalleSheet.getCell('I7').value).toBe(4);
    expect(detalleSheet.getCell('F7').value).toMatchObject({
      result: 'Dominical/Festivo',
    });

    const festivosSheet = wb.getWorksheet('Festivos')!;
    expect(festivosSheet.getCell('B6').value).toBe('Festivo manual');
    expect(festivosSheet.getCell('A6').value).toBeTruthy();
  });
});
