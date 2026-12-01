import { useCallback, useEffect, useState } from 'react';
import {
  Alert,
  Badge,
  Box,
  Button,
  Group,
  Paper,
  Select,
  Stack,
  Table,
  Text,
  Title,
} from '@mantine/core';
import { notifications } from '@mantine/notifications';
import { configuracionApi, reportesApi } from '../../api/endpoints';
import { getErrorMessage } from '../../api/client';
import type { ReglaClasificacion, ResumenFila } from '../../types';
import { exportarReporte } from './exportar';

const MESES = [
  { value: '1', label: 'Enero' },
  { value: '2', label: 'Febrero' },
  { value: '3', label: 'Marzo' },
  { value: '4', label: 'Abril' },
  { value: '5', label: 'Mayo' },
  { value: '6', label: 'Junio' },
  { value: '7', label: 'Julio' },
  { value: '8', label: 'Agosto' },
  { value: '9', label: 'Septiembre' },
  { value: '10', label: 'Octubre' },
  { value: '11', label: 'Noviembre' },
  { value: '12', label: 'Diciembre' },
];

function years() {
  const current = new Date().getFullYear();
  const list: string[] = [];
  for (let y = current - 5; y <= current + 1; y += 1) {
    list.push(String(y));
  }
  return list;
}

export function ReporteView() {
  const now = new Date();
  const [year, setYear] = useState(String(now.getFullYear()));
  const [month, setMonth] = useState(String(now.getMonth() + 1));
  const [filas, setFilas] = useState<ResumenFila[]>([]);
  const [versiones, setVersiones] = useState<ReglaClasificacion[]>([]);
  const [loading, setLoading] = useState(true);
  const [exporting, setExporting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const cargar = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setFilas(await reportesApi.mensual(Number(year), Number(month)));
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [year, month]);

  useEffect(() => {
    void cargar();
  }, [cargar]);

  useEffect(() => {
    configuracionApi
      .reglas()
      .then((data) => setVersiones(data.versiones))
      .catch(() => undefined);
  }, []);

  const mesInicio = `${year}-${month.padStart(2, '0')}-01`;
  const reglaMes =
    versiones.find((version) => version.vigenteDesde <= mesInicio) ?? {
      vigenteDesde: '',
      horaInicioDiurno: '07:00',
      horaFinDiurno: '21:00',
      horaInicioExtraLaboral: '21:00',
    };

  const exportar = async () => {
    setExporting(true);
    try {
      const [detalle, festivos] = await Promise.all([
        reportesApi.detalle(Number(year), Number(month)),
        configuracionApi.festivos(Number(year)),
      ]);
      await exportarReporte({
        filas,
        detalle,
        festivos,
        year,
        month,
      });
    } catch (err) {
      notifications.show({
        color: 'red',
        title: 'No se pudo exportar',
        message: getErrorMessage(err),
      });
    } finally {
      setExporting(false);
    }
  };

  const totales = filas.reduce(
    (acc, f) => ({
      extra: acc.extra + f.horasExtraordinarias,
      ordNoct: acc.ordNoct + f.recargoOrdinarioNocturno,
      festD: acc.festD + f.recargoFestivoDiurno,
      festN: acc.festN + f.recargoFestivoNocturno,
      total: acc.total + f.totalHoras,
    }),
    { extra: 0, ordNoct: 0, festD: 0, festN: 0, total: 0 },
  );

  return (
    <Stack gap="lg">
      <div>
        <Title order={2}>Reporte mensual</Title>
        <Text c="dimmed" size="sm">
          Recargos nocturnos de lunes a sábado y recargos festivos de domingo o
          festivo.
        </Text>
      </div>

      <Paper withBorder p="md" radius="lg">
        <Group align="flex-end">
          <Select
            label="Año"
            data={years()}
            value={year}
            onChange={(v) => setYear(v ?? String(now.getFullYear()))}
            w={120}
          />
          <Select
            label="Mes"
            data={MESES}
            value={month}
            onChange={(v) => setMonth(v ?? String(now.getMonth() + 1))}
            w={160}
          />
          <Group ml="auto">
            <Button
              onClick={() => void exportar()}
              disabled={loading || exporting}
              loading={exporting}
            >
              Exportar Excel
            </Button>
          </Group>
        </Group>
      </Paper>

      {error && (
        <Alert color="red" title="No se pudo cargar el reporte">
          <Group justify="space-between">
            <Text size="sm">{error}</Text>
            <Button size="xs" variant="light" onClick={() => void cargar()}>
              Reintentar
            </Button>
          </Group>
        </Alert>
      )}

      <Paper withBorder p={0} radius="lg" style={{ overflow: 'hidden' }}>
        <Box p="md" pb={0}>
          <Group gap="lg" wrap="wrap">
            <Group gap={6}>
              <Box w={12} h={12} style={{ background: '#038C25', borderRadius: 3 }} />
              <Text size="xs" c="dimmed">
                Recargos ordinarios nocturnos · L-S {reglaMes.horaFinDiurno}–
                {reglaMes.horaInicioDiurno}
              </Text>
            </Group>
            <Group gap={6}>
              <Box w={12} h={12} style={{ background: '#F2E205', borderRadius: 3 }} />
              <Text size="xs" c="dimmed">
                Recargos festivos · domingo / festivo
              </Text>
            </Group>
            <Group gap={6}>
              <Box
                w={12}
                h={12}
                style={{
                  background: '#e8f6ec',
                  border: '1px solid #cfe9d6',
                  borderRadius: 3,
                }}
              />
              <Text size="xs" c="dimmed">
                Horas extra: pendiente de regla
              </Text>
            </Group>
          </Group>
        </Box>

        <Table.ScrollContainer minWidth={1050}>
          <Table className="hsa-table-report" highlightOnHover withTableBorder>
            <Table.Thead>
              <Table.Tr>
                <Table.Th>Persona</Table.Th>
                <Table.Th>Documento</Table.Th>
                <Table.Th>Área</Table.Th>
                <Table.Th ta="center">Días</Table.Th>
                <Table.Th ta="center">Horas extra</Table.Th>
                <Table.Th ta="center">Recargos ord. nocturnos</Table.Th>
                <Table.Th ta="center">Recargos fest. diurnos</Table.Th>
                <Table.Th ta="center">Recargos fest. nocturnos</Table.Th>
                <Table.Th ta="right">Total (h)</Table.Th>
              </Table.Tr>
            </Table.Thead>
            <Table.Tbody>
              {filas.map((f) => (
                <Table.Tr key={f.personaId}>
                  <Table.Td fw={600}>{f.nombre}</Table.Td>
                  <Table.Td>{f.documento}</Table.Td>
                  <Table.Td>{f.area ?? '—'}</Table.Td>
                  <Table.Td ta="center">{f.dias.join(', ')}</Table.Td>
                  <Table.Td ta="center">{f.horasExtraordinarias}</Table.Td>
                  <Table.Td ta="center">
                    {f.recargoOrdinarioNocturno}
                  </Table.Td>
                  <Table.Td ta="center" className="col-fest">
                    {f.recargoFestivoDiurno}
                  </Table.Td>
                  <Table.Td ta="center" className="col-fest">
                    {f.recargoFestivoNocturno}
                  </Table.Td>
                  <Table.Td ta="right" fw={700} c="hsaGreen.7">
                    {f.totalHoras}
                  </Table.Td>
                </Table.Tr>
              ))}
              {filas.length === 0 && !loading && !error && (
                <Table.Tr>
                  <Table.Td colSpan={9}>
                    <Text c="dimmed" ta="center" py="md">
                      Sin recargos en el mes.
                    </Text>
                  </Table.Td>
                </Table.Tr>
              )}
            </Table.Tbody>
            {filas.length > 0 && (
              <Table.Tfoot>
                <Table.Tr>
                  <Table.Td colSpan={4} fw={700}>
                    Totales
                  </Table.Td>
                  <Table.Td ta="center" fw={700}>
                    {totales.extra}
                  </Table.Td>
                  <Table.Td ta="center" fw={700}>
                    {totales.ordNoct}
                  </Table.Td>
                  <Table.Td ta="center" fw={700}>
                    {totales.festD}
                  </Table.Td>
                  <Table.Td ta="center" fw={700}>
                    {totales.festN}
                  </Table.Td>
                  <Table.Td ta="right" fw={700}>
                    {totales.total}
                  </Table.Td>
                </Table.Tr>
              </Table.Tfoot>
            )}
          </Table>
        </Table.ScrollContainer>

        <Group justify="flex-end" p="md" style={{ borderTop: '1px solid #e8f6ec' }}>
          <Badge size="lg" variant="light" color="hsaGreen">
            Total general: {totales.total} h
          </Badge>
        </Group>
      </Paper>
    </Stack>
  );
}
