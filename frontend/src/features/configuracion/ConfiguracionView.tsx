import { useCallback, useEffect, useState } from 'react';
import {
  Alert,
  Badge,
  Button,
  Group,
  Paper,
  Select,
  SimpleGrid,
  Stack,
  Switch,
  Table,
  Tabs,
  Text,
  TextInput,
  Title,
} from '@mantine/core';
import { DateInput, TimeInput } from '@mantine/dates';
import { notifications } from '@mantine/notifications';
import { configuracionApi } from '../../api/endpoints';
import { getErrorMessage } from '../../api/client';
import type { Festivo, ReglaClasificacion } from '../../types';
import { toMinutes } from '../registro/time';

const FECHA_BASE = '2000-01-01';

function years() {
  const current = new Date().getFullYear();
  const list: string[] = [];
  for (let year = current - 5; year <= current + 2; year += 1) {
    list.push(String(year));
  }
  return list;
}

function emptyReglas(): ReglaClasificacion {
  return {
    vigenteDesde: new Date().toISOString().slice(0, 10),
    horaInicioDiurno: '07:00',
    horaFinDiurno: '21:00',
    horaInicioExtraLaboral: '21:00',
  };
}

export function ConfiguracionView() {
  return (
    <Stack gap="lg">
      <div>
        <Title order={2}>Configuración</Title>
        <Text c="dimmed" size="sm">
          Reglas de clasificación de horas y calendario de festivos. Los cambios
          de reglas aplican desde la fecha de vigencia indicada.
        </Text>
      </div>

      <Tabs defaultValue="reglas" variant="outline">
        <Tabs.List>
          <Tabs.Tab value="reglas">Reglas de clasificación</Tabs.Tab>
          <Tabs.Tab value="festivos">Festivos</Tabs.Tab>
        </Tabs.List>

        <Tabs.Panel value="reglas" pt="md">
          <ReglasPanel />
        </Tabs.Panel>
        <Tabs.Panel value="festivos" pt="md">
          <FestivosPanel />
        </Tabs.Panel>
      </Tabs>
    </Stack>
  );
}

function ReglasPanel() {
  const [form, setForm] = useState<ReglaClasificacion>(emptyReglas);
  const [versiones, setVersiones] = useState<ReglaClasificacion[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const cargar = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await configuracionApi.reglas();
      setVersiones(data.versiones);
      setForm(
        data.actual.vigenteDesde === FECHA_BASE
          ? { ...data.actual, vigenteDesde: new Date().toISOString().slice(0, 10) }
          : data.actual,
      );
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void cargar();
  }, [cargar]);

  const guardar = async () => {
    setError(null);

    if (!form.vigenteDesde) {
      setError('Ingresá la fecha desde la que aplican las reglas');
      return;
    }
    if (
      toMinutes(form.horaInicioDiurno) >= toMinutes(form.horaFinDiurno)
    ) {
      setError('La hora de inicio diurno debe ser menor a la de fin');
      return;
    }
    if (toMinutes(form.horaInicioExtraLaboral) >= 24 * 60) {
      setError('La hora de inicio de extras es inválida');
      return;
    }

    setSaving(true);
    try {
      await configuracionApi.saveReglas({
        ...form,
        horaInicioExtraLaboral: form.horaFinDiurno,
      });
      notifications.show({
        color: 'green',
        title: 'Reglas guardadas',
        message: `Aplican desde el ${form.vigenteDesde}.`,
      });
      await cargar();
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Stack gap="lg">
      {error && (
        <Alert color="red" title="No se pudieron cargar o guardar las reglas">
          <Group justify="space-between">
            <Text size="sm">{error}</Text>
            <Button size="xs" variant="light" onClick={() => void cargar()}>
              Reintentar
            </Button>
          </Group>
        </Alert>
      )}

      <Paper withBorder p="lg">
        <Stack>
          <Text fw={600}>Nueva vigencia</Text>
          <Text size="sm" c="dimmed">
            Si cambiás una franja, los reportes de fechas anteriores conservan
            la configuración que estaba vigente en ese momento.
          </Text>

          <SimpleGrid cols={{ base: 1, sm: 2, lg: 3 }}>
            <DateInput
              label="Vigente desde"
              value={form.vigenteDesde}
              onChange={(value) =>
                setForm((prev) => ({
                  ...prev,
                  vigenteDesde: value ?? '',
                }))
              }
              required
            />
            <TimeInput
              label="Inicio del día"
              value={form.horaInicioDiurno}
              onChange={(event) => {
                const value =
                  event?.currentTarget?.value ??
                  (event?.target as HTMLInputElement | null)?.value ??
                  '';
                setForm((prev) => ({ ...prev, horaInicioDiurno: value }));
              }}
              required
            />
            <TimeInput
              label="Fin del día"
              value={form.horaFinDiurno}
              onChange={(event) => {
                const value =
                  event?.currentTarget?.value ??
                  (event?.target as HTMLInputElement | null)?.value ??
                  '';
                setForm((prev) => ({ ...prev, horaFinDiurno: value }));
              }}
              required
            />
          </SimpleGrid>

          <Text size="sm" c="dimmed">
            Lunes a sábado: recargo nocturno de {form.horaFinDiurno} a{' '}
            {form.horaInicioDiurno} del día siguiente. Domingo y festivo: todo
            el día es recargo; diurno {form.horaInicioDiurno}–{form.horaFinDiurno}
            {' '}y nocturno {form.horaFinDiurno}–{form.horaInicioDiurno}. El
            resto de la jornada ordinaria no se incluye en el reporte.
          </Text>

          <Group justify="flex-end">
            <Button onClick={() => void guardar()} loading={saving}>
              Guardar vigencia
            </Button>
          </Group>
        </Stack>
      </Paper>

      <Paper withBorder p={0} style={{ overflow: 'hidden' }}>
        <Table highlightOnHover>
          <Table.Thead>
            <Table.Tr>
              <Table.Th>Vigente desde</Table.Th>
              <Table.Th>Jornada diurna</Table.Th>
              <Table.Th>Recargo nocturno L-S</Table.Th>
            </Table.Tr>
          </Table.Thead>
          <Table.Tbody>
            {versiones.map((version) => (
              <Table.Tr key={version.vigenteDesde}>
                <Table.Td fw={600}>{version.vigenteDesde}</Table.Td>
                <Table.Td>
                  {version.horaInicioDiurno}–{version.horaFinDiurno}
                </Table.Td>
                <Table.Td>
                  {version.horaFinDiurno}–{version.horaInicioDiurno}
                </Table.Td>
              </Table.Tr>
            ))}
            {!loading && versiones.length === 0 && (
              <Table.Tr>
                <Table.Td colSpan={3}>
                  <Text c="dimmed" ta="center" py="md">
                    Todavía no hay configuraciones guardadas; se usan los
                    valores por defecto (día 07:00–21:00, recargo nocturno
                    21:00–07:00).
                  </Text>
                </Table.Td>
              </Table.Tr>
            )}
          </Table.Tbody>
        </Table>
      </Paper>
    </Stack>
  );
}

function FestivosPanel() {
  const now = new Date();
  const [year, setYear] = useState(String(now.getFullYear()));
  const [festivos, setFestivos] = useState<Festivo[]>([]);
  const [fecha, setFecha] = useState<string | null>(null);
  const [nombre, setNombre] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const cargar = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setFestivos(await configuracionApi.festivos(Number(year)));
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [year]);

  useEffect(() => {
    void cargar();
  }, [cargar]);

  const agregar = async () => {
    setError(null);
    if (!fecha || !nombre.trim()) {
      setError('Ingresá la fecha y el nombre del festivo');
      return;
    }

    setSaving(true);
    try {
      await configuracionApi.addFestivo({
        fecha,
        nombre: nombre.trim(),
      });
      notifications.show({
        color: 'green',
        title: 'Festivo guardado',
        message: `${nombre.trim()} (${fecha})`,
      });
      const addedYear = fecha.slice(0, 4);
      setFecha(null);
      setNombre('');
      if (addedYear !== year) {
        setYear(addedYear);
      } else {
        await cargar();
      }
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const toggle = async (festivo: Festivo, activo: boolean) => {
    try {
      await configuracionApi.updateFestivo(festivo.id, { activo });
      await cargar();
    } catch (err) {
      setError(getErrorMessage(err));
    }
  };

  return (
    <Stack gap="lg">
      {error && (
        <Alert color="red" title="No se pudieron cargar o guardar los festivos">
          <Group justify="space-between">
            <Text size="sm">{error}</Text>
            <Button size="xs" variant="light" onClick={() => void cargar()}>
              Reintentar
            </Button>
          </Group>
        </Alert>
      )}

      <Paper withBorder p="lg">
        <Stack>
          <Group justify="space-between" align="flex-end">
            <Select
              label="Año"
              data={years()}
              value={year}
              onChange={(value) =>
                setYear(value ?? String(now.getFullYear()))
              }
              w={140}
            />
            <Text size="sm" c="dimmed">
              Los festivos calculados se pueden desactivar y los manuales se
              agregan o reactivan.
            </Text>
          </Group>

          <SimpleGrid cols={{ base: 1, sm: 3 }}>
            <DateInput
              label="Fecha"
              value={fecha}
              onChange={setFecha}
              placeholder="Agregar festivo"
            />
            <TextInput
              label="Nombre"
              value={nombre}
              onChange={(event) => setNombre(event.currentTarget.value)}
              placeholder="Ej. Día de la Secretaria"
            />
            <Group align="flex-end">
              <Button
                onClick={() => void agregar()}
                loading={saving}
                fullWidth
              >
                Agregar / reactivar
              </Button>
            </Group>
          </SimpleGrid>
        </Stack>
      </Paper>

      <Paper withBorder p={0} style={{ overflow: 'hidden' }}>
        <Table highlightOnHover>
          <Table.Thead>
            <Table.Tr>
              <Table.Th>Fecha</Table.Th>
              <Table.Th>Nombre</Table.Th>
              <Table.Th>Origen</Table.Th>
              <Table.Th>Activo</Table.Th>
            </Table.Tr>
          </Table.Thead>
          <Table.Tbody>
            {festivos.map((festivo) => (
              <Table.Tr key={festivo.id}>
                <Table.Td fw={600}>{festivo.fecha}</Table.Td>
                <Table.Td>{festivo.nombre}</Table.Td>
                <Table.Td>
                  <Badge
                    variant="light"
                    color={festivo.origen === 'manual' ? 'grape' : 'blue'}
                  >
                    {festivo.origen}
                  </Badge>
                </Table.Td>
                <Table.Td>
                  <Switch
                    checked={festivo.activo}
                    onChange={(event) =>
                      void toggle(festivo, event.currentTarget.checked)
                    }
                    color="hsaGreen"
                    aria-label={`Activar ${festivo.nombre}`}
                  />
                </Table.Td>
              </Table.Tr>
            ))}
            {!loading && festivos.length === 0 && (
              <Table.Tr>
                <Table.Td colSpan={4}>
                  <Text c="dimmed" ta="center" py="md">
                    No hay festivos para este año.
                  </Text>
                </Table.Td>
              </Table.Tr>
            )}
          </Table.Tbody>
        </Table>
      </Paper>
    </Stack>
  );
}
