import type { Cell, CellValue } from 'exceljs';
import type { DetalleFila, Festivo, ResumenFila } from '../../types';

const MESES = [
  'ENERO',
  'FEBRERO',
  'MARZO',
  'ABRIL',
  'MAYO',
  'JUNIO',
  'JULIO',
  'AGOSTO',
  'SEPTIEMBRE',
  'OCTUBRE',
  'NOVIEMBRE',
  'DICIEMBRE',
];

const MESES_ABREV = [
  'Ene',
  'Feb',
  'Mar',
  'Abr',
  'May',
  'Jun',
  'Jul',
  'Ago',
  'Sep',
  'Oct',
  'Nov',
  'Dic',
];

const DIAS = [
  'Domingo',
  'Lunes',
  'Martes',
  'Miércoles',
  'Jueves',
  'Viernes',
  'Sábado',
];

const HOSPITAL = 'HOSPITAL SAN ANDRES';
const FACTURACION = 'FACTURACION';

const FIRMAS = [
  {
    nombre: 'ROBERTO YANEZ CONSTANTE',
    cargo: 'PROFESIONAL UNIVERSITARIO',
    entidad: 'HOSPITAL SAN ANDRES DE TUMACO',
    rol: 'Elaboró',
  },
  {
    nombre: 'YUDITH ELIANA BASTIDAS RIASCOS',
    cargo: 'SUBGERENTE ADMINISTRATIVO FINANCIERO',
    entidad: 'HOSPITAL SAN ANDRES DE TUMACO',
    rol: 'Aprobó',
  },
  {
    nombre: 'DIEGO FERNANDO CAMACHO',
    cargo: 'CONTRATISTA POR PRESTACION DE SERVICIOS',
    entidad: 'CON ACTIVIDADES DE COORDINADOR DE FACTURACION',
    rol: 'Proyectó',
  },
];

const EXCEL_EPOCH = Date.UTC(1899, 11, 30);

const THIN = { style: 'thin' as const, color: { argb: 'FF000000' } };
const BORDER = { top: THIN, left: THIN, bottom: THIN, right: THIN };
const HEADER_FILL = {
  type: 'pattern' as const,
  pattern: 'solid' as const,
  fgColor: { argb: 'FFD9E8D4' },
};
const HEADER_FONT = {
  name: 'Arial',
  size: 10,
  bold: true,
  charset: 1,
};
const BODY_FONT = { name: 'Arial', size: 10, charset: 1 };
const BLUE_FONT = {
  ...BODY_FONT,
  color: { argb: 'FF0000FF' },
};

export interface ReporteExportInput {
  filas: ResumenFila[];
  detalle: DetalleFila[];
  festivos: Festivo[];
  year: string;
  month: string;
}

export interface ResumenExportRow {
  personaId: string;
  nombre: string;
  documento: string;
  area: string;
  dias: string;
  diasCount: number;
  extra: number;
  ordinarioNocturno: number;
  festivoDiurno: number;
  festivoNocturno: number;
  total: number;
}

export interface DetalleExportRow {
  personaId: string;
  nombre: string;
  documento: string;
  area: string;
  fecha: string;
  dia: string;
  tipoDia: 'Ordinario' | 'Dominical/Festivo';
  extra: number;
  ordinarioNocturno: number;
  festivoDiurno: number;
  festivoNocturno: number;
  total: number;
  verificacion: string;
  observaciones: string;
}

function round(value: number): number {
  return Math.round(value * 100) / 100;
}

function excelDate(fecha: string): number {
  const [year, month, day] = fecha.split('-').map(Number);
  return Math.round(
    (Date.UTC(year, month - 1, day) - EXCEL_EPOCH) / 86_400_000,
  );
}

function nombreMes(month: string): string {
  return MESES[Number(month) - 1] ?? '';
}

function nombreMesAbrev(month: string): string {
  return MESES_ABREV[Number(month) - 1] ?? '';
}

function tipoDia(fecha: string, festivos: Set<string>) {
  const dow = new Date(`${fecha}T00:00:00Z`).getUTCDay();
  return dow === 0 || festivos.has(fecha)
    ? ('Dominical/Festivo' as const)
    : ('Ordinario' as const);
}

export function buildExportRows(input: ReporteExportInput): {
  resumen: ResumenExportRow[];
  detalle: DetalleExportRow[];
} {
  const festivos = new Set(
    input.festivos
      .filter((festivo) => festivo.activo)
      .map((festivo) => festivo.fecha),
  );
  const summaryById = new Map(
    input.filas.map((fila) => [fila.personaId, fila]),
  );

  const grouped = new Map<
    string,
    DetalleExportRow & { observacionesSet: Set<string> }
  >();

  for (const fila of input.detalle) {
    const total = round(
      fila.horasExtraordinarias +
        fila.recargoOrdinarioNocturno +
        fila.recargoFestivoDiurno +
        fila.recargoFestivoNocturno,
    );
    if (total <= 0) {
      continue;
    }

    const tipo = tipoDia(fila.fecha, festivos);
    const verificacion =
      tipo === 'Ordinario' &&
      fila.recargoFestivoDiurno + fila.recargoFestivoNocturno > 0
        ? 'Revisar: recargo festivo en día ordinario'
        : tipo === 'Dominical/Festivo' &&
            fila.recargoOrdinarioNocturno > 0
          ? 'Revisar: recargo ordinario en día festivo'
          : 'OK';

    const key = `${fila.personaId}|${fila.fecha}`;
    const current = grouped.get(key);
    if (current) {
      current.extra = round(current.extra + fila.horasExtraordinarias);
      current.ordinarioNocturno = round(
        current.ordinarioNocturno + fila.recargoOrdinarioNocturno,
      );
      current.festivoDiurno = round(
        current.festivoDiurno + fila.recargoFestivoDiurno,
      );
      current.festivoNocturno = round(
        current.festivoNocturno + fila.recargoFestivoNocturno,
      );
      current.total = round(current.total + total);
      if (fila.observaciones?.trim()) {
        current.observacionesSet.add(fila.observaciones.trim());
      }
      continue;
    }

    grouped.set(key, {
      personaId: fila.personaId,
      nombre: fila.nombre,
      documento: fila.documento,
      area: summaryById.get(fila.personaId)?.area ?? '',
      fecha: fila.fecha,
      dia: DIAS[new Date(`${fila.fecha}T00:00:00Z`).getUTCDay()],
      tipoDia: tipo,
      extra: round(fila.horasExtraordinarias),
      ordinarioNocturno: round(fila.recargoOrdinarioNocturno),
      festivoDiurno: round(fila.recargoFestivoDiurno),
      festivoNocturno: round(fila.recargoFestivoNocturno),
      total,
      verificacion,
      observaciones: '',
      observacionesSet: new Set(
        fila.observaciones?.trim() ? [fila.observaciones.trim()] : [],
      ),
    });
  }

  const detalle = [...grouped.values()]
    .map((fila) => ({
      ...fila,
      observaciones: [...fila.observacionesSet].join('; '),
    }))
    .sort(
      (a, b) =>
        a.nombre.localeCompare(b.nombre) || a.fecha.localeCompare(b.fecha),
    );

  const byPersona = new Map<
    string,
    {
      meta: DetalleExportRow;
      dias: Set<number>;
      extra: number;
      ordinarioNocturno: number;
      festivoDiurno: number;
      festivoNocturno: number;
      total: number;
    }
  >();

  for (const fila of detalle) {
    const current = byPersona.get(fila.personaId);
    if (current) {
      current.dias.add(Number(fila.fecha.slice(8, 10)));
      current.extra = round(current.extra + fila.extra);
      current.ordinarioNocturno = round(
        current.ordinarioNocturno + fila.ordinarioNocturno,
      );
      current.festivoDiurno = round(
        current.festivoDiurno + fila.festivoDiurno,
      );
      current.festivoNocturno = round(
        current.festivoNocturno + fila.festivoNocturno,
      );
      current.total = round(current.total + fila.total);
    } else {
      byPersona.set(fila.personaId, {
        meta: fila,
        dias: new Set([Number(fila.fecha.slice(8, 10))]),
        extra: fila.extra,
        ordinarioNocturno: fila.ordinarioNocturno,
        festivoDiurno: fila.festivoDiurno,
        festivoNocturno: fila.festivoNocturno,
        total: fila.total,
      });
    }
  }

  const resumen = [...byPersona.values()]
    .map((entry) => {
      const dias = [...entry.dias].sort((a, b) => a - b);
      return {
        personaId: entry.meta.personaId,
        nombre: entry.meta.nombre,
        documento: entry.meta.documento,
        area: entry.meta.area,
        dias: dias.join(', '),
        diasCount: dias.length,
        extra: entry.extra,
        ordinarioNocturno: entry.ordinarioNocturno,
        festivoDiurno: entry.festivoDiurno,
        festivoNocturno: entry.festivoNocturno,
        total: entry.total,
      };
    })
    .sort((a, b) => a.nombre.localeCompare(b.nombre));

  return { resumen, detalle };
}

function setHeader(cell: Cell): void {
  cell.font = HEADER_FONT;
  cell.fill = HEADER_FILL;
  cell.border = BORDER;
  cell.alignment = {
    horizontal: 'center',
    vertical: 'middle',
    wrapText: true,
  };
}

function setBody(
  cell: Cell,
  options: {
    blue?: boolean;
    align?: 'left' | 'center' | 'right';
    format?: string;
    bold?: boolean;
  } = {},
): void {
  cell.font = {
    ...(options.blue ? BLUE_FONT : BODY_FONT),
    ...(options.bold ? { bold: true } : {}),
  };
  cell.border = BORDER;
  cell.alignment = {
    horizontal: options.align ?? 'center',
    vertical: 'middle',
    wrapText: true,
  };
  if (options.format) {
    cell.numFmt = options.format;
  }
}

function setFormula(cell: Cell, formula: string, result: string | number) {
  cell.value = { formula, result } as CellValue;
}

async function fetchLogo(): Promise<ArrayBuffer | null> {
  try {
    const response = await fetch('/hospital-logo.png');
    if (!response.ok) {
      return null;
    }
    return await response.arrayBuffer();
  } catch {
    return null;
  }
}

function arrayBufferToBase64(buffer: ArrayBuffer): string {
  let binary = '';
  const bytes = new Uint8Array(buffer);
  for (const byte of bytes) {
    binary += String.fromCharCode(byte);
  }
  return btoa(binary);
}

function descargar(buffer: BlobPart, filename: string) {
  const blob = new Blob([buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export async function buildReporteWorkbook(
  input: ReporteExportInput,
  logoBase64: string | null = null,
): Promise<ArrayBuffer> {
  const ExcelJS = (await import('exceljs')).default;
  const { resumen, detalle } = buildExportRows(input);

  const year = input.year;
  const month = input.month;
  const mes = nombreMes(month);
  const wb = new ExcelJS.Workbook();
  wb.creator = 'Registro de Horas';
  wb.created = new Date();
  wb.modified = new Date();
  wb.calcProperties.fullCalcOnLoad = true;

  const detailByMonth = input.festivos
    .filter(
      (festivo) =>
        festivo.activo &&
        festivo.fecha.startsWith(`${year}-${month.padStart(2, '0')}`),
    )
    .sort((a, b) => a.fecha.localeCompare(b.fecha));

  buildReporteSheet(wb, resumen, detalle, year, mes, logoBase64);
  buildDetalleSheet(wb, detalle, detailByMonth, mes, year);
  buildFestivosSheet(wb, detailByMonth, mes, year);

  return (await wb.xlsx.writeBuffer()) as ArrayBuffer;
}

export async function exportarReporte(
  input: ReporteExportInput,
): Promise<void> {
  const logo = await fetchLogo();
  const logoBase64 = logo
    ? `data:image/png;base64,${arrayBufferToBase64(logo)}`
    : null;
  const buffer = await buildReporteWorkbook(input, logoBase64);
  descargar(
    buffer,
    `Reporte_Horas_Extra_Facturacion_${nombreMesAbrev(input.month)}${input.year}.xlsx`,
  );
}

function buildReporteSheet(
  wb: import('exceljs').Workbook,
  resumen: ResumenExportRow[],
  detalle: DetalleExportRow[],
  year: string,
  mes: string,
  logoBase64: string | null,
): void {
  const ws = wb.addWorksheet('Reporte');

  ws.columns = [
    { width: 36 },
    { width: 14 },
    { width: 16 },
    { width: 18 },
    { width: 15 },
    { width: 15 },
    { width: 16 },
    { width: 15 },
    { width: 14 },
  ];

  ws.mergeCells('A1:A3');
  ws.mergeCells('B1:I1');
  ws.mergeCells('B2:I2');
  ws.mergeCells('B3:I3');
  ws.getRow(1).height = 24;
  ws.getRow(2).height = 24;
  ws.getRow(3).height = 24;

  ws.getCell('B1').value = FACTURACION;
  ws.getCell('B2').value = `REPORTE DE HORAS EXTRA-RECARGOS ${mes} ${year}`;
  ws.getCell('B3').value = HOSPITAL;
  for (const ref of ['B1', 'B2', 'B3']) {
    const cell = ws.getCell(ref);
    cell.font = { name: 'Arial', size: 11, bold: true, charset: 1 };
    cell.border = BORDER;
    cell.alignment = { horizontal: 'center', vertical: 'middle' };
  }

  const headers = [
    'NOMBRE Y APELLIDOS',
    'CÉDULA',
    'ÁREA',
    'DÍAS',
    'HORAS EXTRA-ORDINARIAS',
    'RECARGOS ORDINARIOS NOCTURNOS',
    'RECARGOS FESTIVOS DIURNOS',
    'RECARGOS FESTIVOS NOCTURNOS',
    'TOTAL HORAS',
  ];
  ws.getRow(5).height = 48;
  headers.forEach((header, index) => {
    const cell = ws.getCell(5, index + 1);
    cell.value = header;
    setHeader(cell);
  });

  const firstRow = 6;
  const detailLast = 4 + detalle.length;
  resumen.forEach((fila, index) => {
    const row = firstRow + index;
    ws.getRow(row).height = 21.75;
    const values: Array<[number, string | number, 'left' | 'center']> = [
      [1, fila.nombre, 'left'],
      [2, fila.documento, 'center'],
      [3, fila.area, 'left'],
      [4, fila.dias, 'center'],
    ];
    for (const [col, value, align] of values) {
      const cell = ws.getCell(row, col);
      cell.value = value;
      setBody(cell, { align, format: col === 4 ? '@' : undefined });
    }

    const formulas: Array<[number, string, number]> = [
      [
        5,
        `SUMIFS(Detalle!$G$5:$G$${detailLast},Detalle!$A$5:$A$${detailLast},A${row})`,
        fila.extra,
      ],
      [
        6,
        `SUMIFS(Detalle!$H$5:$H$${detailLast},Detalle!$A$5:$A$${detailLast},A${row})`,
        fila.ordinarioNocturno,
      ],
      [
        7,
        `SUMIFS(Detalle!$I$5:$I$${detailLast},Detalle!$A$5:$A$${detailLast},A${row})`,
        fila.festivoDiurno,
      ],
      [
        8,
        `SUMIFS(Detalle!$J$5:$J$${detailLast},Detalle!$A$5:$A$${detailLast},A${row})`,
        fila.festivoNocturno,
      ],
    ];
    for (const [col, formula, result] of formulas) {
      const cell = ws.getCell(row, col);
      setFormula(cell, formula, result);
      setBody(cell, { format: '0.0;-0.0;0' });
    }

    const totalCell = ws.getCell(row, 9);
    setFormula(totalCell, `SUM(E${row}:H${row})`, fila.total);
    setBody(totalCell, { format: '0.0;-0.0;0', bold: true });
  });

  const lastDataRow = firstRow + resumen.length - 1;
  const totalRow = lastDataRow + 1;
  const controlRow = totalRow + 1;

  ws.mergeCells(`A${totalRow}:D${totalRow}`);
  const totalLabel = ws.getCell(`A${totalRow}`);
  totalLabel.value = 'TOTALES';
  totalLabel.font = { ...BODY_FONT, bold: true };
  totalLabel.border = BORDER;
  totalLabel.alignment = { horizontal: 'left', vertical: 'middle' };
  for (let col = 5; col <= 9; col += 1) {
    const letter = String.fromCharCode(64 + col);
    const cell = ws.getCell(totalRow, col);
    if (resumen.length > 0) {
      const total = resumen.reduce((sum, fila) => {
        const key =
          col === 5
            ? 'extra'
            : col === 6
              ? 'ordinarioNocturno'
              : col === 7
                ? 'festivoDiurno'
                : col === 8
                  ? 'festivoNocturno'
                  : 'total';
        return sum + fila[key];
      }, 0);
      setFormula(
        cell,
        `SUM(${letter}${firstRow}:${letter}${lastDataRow})`,
        round(total),
      );
    } else {
      cell.value = 0;
    }
    setBody(cell, { format: '0.0;-0.0;0', bold: true });
  }

  const controlLabel = ws.getCell(`A${controlRow}`);
  controlLabel.value = 'Control: totales del reporte = totales del detalle';
  controlLabel.font = { ...BODY_FONT, italic: true };
  controlLabel.border = { bottom: THIN };
  controlLabel.alignment = { horizontal: 'left', vertical: 'middle' };

  const totalReporte = round(
    resumen.reduce((sum, fila) => sum + fila.total, 0),
  );
  const totalDetalle = round(
    detalle.reduce((sum, fila) => sum + fila.total, 0),
  );
  const alertas = detalle.filter((fila) =>
    fila.verificacion.startsWith('Revisar'),
  ).length;

  const controlOk = ws.getCell(`E${controlRow}`);
  if (detalle.length > 0) {
    setFormula(
      controlOk,
      `IF(ROUND(I${totalRow}-SUM(Detalle!G5:J${detailLast}),2)=0,"OK","REVISAR")`,
      Math.abs(totalReporte - totalDetalle) < 0.01 ? 'OK' : 'REVISAR',
    );
  } else {
    controlOk.value = 'OK';
  }
  controlOk.font = { ...BODY_FONT, bold: true };
  controlOk.alignment = { horizontal: 'center', vertical: 'middle' };
  controlOk.border = BORDER;

  const controlAlert = ws.getCell(`F${controlRow}`);
  if (detalle.length > 0) {
    setFormula(
      controlAlert,
      `COUNTIF(Detalle!K5:K${detailLast},"Revisar*")&" alerta(s) en Detalle"`,
      `${alertas} alerta(s) en Detalle`,
    );
  } else {
    controlAlert.value = '0 alerta(s) en Detalle';
  }
  controlAlert.font = { ...BODY_FONT, bold: true };
  controlAlert.alignment = { horizontal: 'center', vertical: 'middle' };
  controlAlert.border = BORDER;

  const fechaRow = controlRow + 2;
  ws.getCell(`A${fechaRow}`).value = 'Fecha de elaboración:';
  ws.getCell(`A${fechaRow}`).font = { ...BODY_FONT, bold: true };
  const fechaCell = ws.getCell(`B${fechaRow}`);
  fechaCell.value = new Date();
  fechaCell.numFmt = 'dd/mm/yyyy';
  fechaCell.font = BODY_FONT;

  const firmaRow = fechaRow + 2;
  ws.getCell(`A${firmaRow}`).value = 'FIRMA';
  ws.getCell(`A${firmaRow}`).font = { ...BODY_FONT, bold: true };

  const namesRow = firmaRow + 2;
  const signatureColumns = [1, 4, 7];
  FIRMAS.forEach((firma, index) => {
    const col = signatureColumns[index];
    const span = index === 2 ? 3 : 2;
    const endCol = col + span - 1;
    const startLetter = String.fromCharCode(64 + col);
    const endLetter = String.fromCharCode(64 + endCol);

    ws.mergeCells(`${startLetter}${namesRow}:${endLetter}${namesRow}`);
    ws.mergeCells(`${startLetter}${namesRow + 1}:${endLetter}${namesRow + 1}`);
    ws.mergeCells(`${startLetter}${namesRow + 2}:${endLetter}${namesRow + 2}`);
    ws.mergeCells(`${startLetter}${namesRow + 3}:${endLetter}${namesRow + 3}`);

    const values = [
      firma.nombre,
      firma.cargo,
      firma.entidad,
      firma.rol,
    ];
    values.forEach((value, idx) => {
      const cell = ws.getCell(`${startLetter}${namesRow + idx}`);
      cell.value = value;
      cell.font = {
        ...BODY_FONT,
        bold: idx === 0,
        italic: idx === 3,
      };
      cell.alignment = {
        horizontal: 'center',
        vertical: 'middle',
        wrapText: true,
      };
    });
  });

  const noteRow = namesRow + 5;
  ws.mergeCells(`A${noteRow}:I${noteRow + 1}`);
  const note = ws.getCell(`A${noteRow}`);
  note.value =
    'Nota: el reporte se genera desde el sistema. La hoja "Detalle" muestra una fila por persona y día; los totales del resumen se calculan desde Detalle. Las horas extra quedan pendientes de regla.';
  note.font = { ...BODY_FONT, italic: true };
  note.alignment = { horizontal: 'left', vertical: 'middle', wrapText: true };

  if (logoBase64) {
    const imageId = wb.addImage({
      base64: logoBase64,
      extension: 'png',
    });
    ws.addImage(imageId, {
      tl: { col: 0.05, row: 0.02 },
      ext: { width: 143, height: 81 },
      editAs: 'oneCell',
    });
  }

  ws.pageSetup.orientation = 'landscape';
  ws.pageSetup.paperSize = 1 as unknown as import('exceljs').PaperSize;
  ws.pageSetup.fitToPage = true;
  ws.pageSetup.fitToWidth = 1;
  ws.pageSetup.fitToHeight = 0;
  ws.pageSetup.horizontalDpi = 300;
  ws.pageSetup.verticalDpi = 300;
}

function buildDetalleSheet(
  wb: import('exceljs').Workbook,
  detalle: DetalleExportRow[],
  festivosMes: Festivo[],
  mes: string,
  year: string,
): void {
  const ws = wb.addWorksheet('Detalle');
  ws.columns = [
    { width: 34 },
    { width: 13 },
    { width: 15 },
    { width: 13 },
    { width: 12 },
    { width: 18 },
    { width: 14 },
    { width: 16 },
    { width: 16 },
    { width: 16 },
    { width: 36 },
    { width: 50 },
  ];

  ws.mergeCells('A1:L1');
  ws.mergeCells('A2:L2');
  ws.getCell('A1').value =
    `DETALLE DE HORAS EXTRA Y RECARGOS - ${mes} ${year}`;
  ws.getCell('A1').font = { name: 'Arial', size: 12, bold: true, charset: 1 };
  ws.getCell('A1').alignment = { horizontal: 'center', vertical: 'middle' };
  ws.getCell('A2').value =
    'Una fila por persona y día. Las columnas Día, Tipo de día y Verificación se calculan solas. Los domingos y los festivos de la hoja "Festivos" se consideran festivos.';
  ws.getCell('A2').font = { name: 'Arial', size: 9, italic: true, charset: 1 };
  ws.getCell('A2').alignment = {
    horizontal: 'left',
    vertical: 'middle',
    wrapText: true,
  };
  ws.getRow(2).height = 30;

  const headers = [
    'NOMBRE Y APELLIDOS',
    'CÉDULA',
    'ÁREA',
    'FECHA',
    'DÍA',
    'TIPO DE DÍA',
    'HORAS EXTRA-ORDINARIAS',
    'RECARGOS ORDINARIOS NOCTURNOS',
    'RECARGOS FESTIVOS DIURNOS',
    'RECARGOS FESTIVOS NOCTURNOS',
    'VERIFICACIÓN',
    'OBSERVACIONES',
  ];
  ws.getRow(4).height = 45;
  headers.forEach((header, index) => {
    const cell = ws.getCell(4, index + 1);
    cell.value = header;
    setHeader(cell);
  });

  const festLast = festivosMes.length > 0 ? 5 + festivosMes.length : 6;
  detalle.forEach((fila, index) => {
    const row = 5 + index;
    ws.getRow(row).height = 23.85;
    const fecha = excelDate(fila.fecha);

    const a = ws.getCell(row, 1);
    a.value = fila.nombre;
    setBody(a, { blue: true, align: 'left' });
    const b = ws.getCell(row, 2);
    b.value = fila.documento;
    setBody(b, { blue: true });
    const c = ws.getCell(row, 3);
    c.value = fila.area;
    setBody(c, { blue: true, align: 'left' });
    const d = ws.getCell(row, 4);
    d.value = fecha;
    setBody(d, { blue: true, format: 'dd/mm/yyyy' });

    const e = ws.getCell(row, 5);
    setFormula(
      e,
      `IF($D${row}="","",CHOOSE(WEEKDAY($D${row},2),"Lunes","Martes","Miércoles","Jueves","Viernes","Sábado","Domingo"))`,
      fila.dia,
    );
    setBody(e);

    const f = ws.getCell(row, 6);
    setFormula(
      f,
      `IF($D${row}="","",IF(OR(WEEKDAY($D${row},2)=7,COUNTIF(Festivos!$A$6:$A$${festLast},$D${row})>0),"Dominical/Festivo","Ordinario"))`,
      fila.tipoDia,
    );
    setBody(f);

    const hours = [
      fila.extra,
      fila.ordinarioNocturno,
      fila.festivoDiurno,
      fila.festivoNocturno,
    ];
    hours.forEach((value, idx) => {
      const cell = ws.getCell(row, 7 + idx);
      cell.value = value;
      setBody(cell, { blue: true, format: '0.0;-0.0;-' });
    });

    const k = ws.getCell(row, 11);
    setFormula(
      k,
      `IF($D${row}="","",IF(AND(($I${row}+$J${row})>0,$F${row}="Ordinario"),"Revisar: recargo festivo en día ordinario",IF(AND($H${row}>0,$F${row}="Dominical/Festivo"),"Revisar: recargo ordinario en día festivo",IF(AND(($G${row}+$H${row}+$I${row}+$J${row})=0,$A${row}<>""),"Revisar: sin horas","OK"))))`,
      fila.verificacion,
    );
    setBody(k);

    const l = ws.getCell(row, 12);
    l.value = fila.observaciones;
    setBody(l, { blue: true, align: 'left' });
  });

  ws.views = [
    {
      state: 'frozen',
      ySplit: 4,
      xSplit: 0,
      topLeftCell: 'A5',
    },
  ];
  ws.pageSetup.orientation = 'landscape';
  ws.pageSetup.paperSize = 1 as unknown as import('exceljs').PaperSize;
  ws.pageSetup.fitToPage = true;
  ws.pageSetup.fitToWidth = 1;
  ws.pageSetup.fitToHeight = 0;
  ws.pageSetup.horizontalDpi = 300;
  ws.pageSetup.verticalDpi = 300;
}

function buildFestivosSheet(
  wb: import('exceljs').Workbook,
  festivos: Festivo[],
  mes: string,
  year: string,
): void {
  const ws = wb.addWorksheet('Festivos');
  ws.columns = [{ width: 18 }, { width: 40 }, { width: 14 }, { width: 14 }];
  ws.getCell('A1').value = 'Festivos a considerar (fecha)';
  ws.getCell('B1').value = 'Descripción';
  ws.getCell('A1').font = { name: 'Arial', size: 10, bold: true, charset: 1 };
  ws.getCell('B1').font = { name: 'Arial', size: 10, bold: true, charset: 1 };

  ws.mergeCells('A3:D4');
  const note = ws.getCell('A3');
  note.value =
    festivos.length > 0
      ? `Festivos configurados para ${mes} ${year}.`
      : `${mes} ${year} no tiene festivos configurados. Si hay un festivo local o decretado, agregalo en la configuración de festivos.`;
  note.font = { name: 'Arial', size: 9, italic: true, charset: 1 };
  note.alignment = {
    horizontal: 'left',
    vertical: 'middle',
    wrapText: true,
  };

  festivos.forEach((festivo, index) => {
    const row = 6 + index;
    const fecha = ws.getCell(row, 1);
    fecha.value = excelDate(festivo.fecha);
    fecha.numFmt = 'dd/mm/yyyy';
    fecha.font = BODY_FONT;
    const nombre = ws.getCell(row, 2);
    nombre.value = festivo.nombre;
    nombre.font = BODY_FONT;
    nombre.alignment = { horizontal: 'left', vertical: 'middle' };
  });

  ws.pageSetup.orientation = 'portrait';
  ws.pageSetup.paperSize = 9;
  ws.pageSetup.fitToPage = true;
  ws.pageSetup.fitToWidth = 1;
  ws.pageSetup.fitToHeight = 1;
}
