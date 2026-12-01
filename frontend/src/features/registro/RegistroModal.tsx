import { useState } from 'react';
import {
  ActionIcon,
  Alert,
  Box,
  Button,
  Group,
  Stack,
  Text,
  Textarea,
} from '@mantine/core';
import { TimeInput } from '@mantine/dates';
import { ContextModalProps, modals } from '@mantine/modals';
import { registrosApi } from '../../api/endpoints';
import { getErrorMessage } from '../../api/client';
import type { Registro } from '../../types';
import {
  blockInterval,
  hoursBetween,
  intervalsOverlap,
  toMinutes,
} from './time';

interface LocalBlock {
  id?: string;
  fecha?: string;
  horaInicio: string;
  horaFin: string;
  observaciones: string;
}

interface RegistroModalProps {
  personaId: string;
  fecha: string;
  registros: Registro[];
  onChanged: () => void | Promise<void>;
}

export function RegistroModal({
  context,
  id,
  innerProps,
}: ContextModalProps<RegistroModalProps>) {
  const { personaId, fecha, registros, onChanged } = innerProps;

  const [blocks, setBlocks] = useState<LocalBlock[]>(() =>
    registros.map((r) => ({
      id: r.id,
      fecha: r.fecha,
      horaInicio: r.horaInicio,
      horaFin: r.horaFin,
      observaciones: r.observaciones ?? '',
    })),
  );
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const updateBlock = (
    index: number,
    field: keyof LocalBlock,
    value: string,
  ) => {
    setBlocks((prev) =>
      prev.map((b, i) => (i === index ? { ...b, [field]: value } : b)),
    );
  };

  const addBlock = () => {
    setBlocks((prev) => [
      ...prev,
      { horaInicio: '', horaFin: '', observaciones: '' },
    ]);
  };

  const removeBlock = (index: number) => {
    setBlocks((prev) => prev.filter((_, i) => i !== index));
  };

  const validate = (): string | null => {
    const intervals: Array<{ start: number; end: number }> = [];

    for (const block of blocks) {
      if (!block.horaInicio || !block.horaFin) {
        return 'Todos los bloques deben tener hora de inicio y fin';
      }
      if (toMinutes(block.horaFin) === toMinutes(block.horaInicio)) {
        return 'La hora de fin no puede ser igual a la de inicio';
      }
      intervals.push(
        blockInterval(
          block.fecha ?? fecha,
          block.horaInicio,
          block.horaFin,
        ),
      );
    }

    for (let i = 0; i < intervals.length; i += 1) {
      for (let j = i + 1; j < intervals.length; j += 1) {
        if (
          intervalsOverlap(
            intervals[i].start,
            intervals[i].end,
            intervals[j].start,
            intervals[j].end,
          )
        ) {
          return 'El horario se solapa con otro bloque del día';
        }
      }
    }

    return null;
  };

  const save = async () => {
    setError(null);

    const validationError = validate();
    if (validationError) {
      setError(validationError);
      return;
    }

    setSaving(true);
    try {
      await registrosApi.saveDay({
        personaId,
        fecha,
        bloques: blocks.map((block) => ({
          id: block.id,
          fecha: block.fecha,
          horaInicio: block.horaInicio,
          horaFin: block.horaFin,
          observaciones: block.observaciones.trim() || undefined,
        })),
      });

      await onChanged();
      context.closeModal(id);
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const confirmDelete = (index: number) => {
    if (blocks[index].id) {
      modals.openConfirmModal({
        title: 'Eliminar bloque',
        children: (
          <Text size="sm">
            ¿Seguro que deseas eliminar este bloque de horas?
          </Text>
        ),
        labels: { confirm: 'Eliminar', cancel: 'Cancelar' },
        confirmProps: { color: 'red' },
        onConfirm: () => removeBlock(index),
      });
    } else {
      removeBlock(index);
    }
  };

  const total = blocks.reduce(
    (sum, b) =>
      sum + (b.horaInicio && b.horaFin ? hoursBetween(b.horaInicio, b.horaFin) : 0),
    0,
  );

  return (
    <Stack>
      <Text size="sm" c="dimmed">
        {fecha}
      </Text>

      {error && <Alert color="red">{error}</Alert>}

      {blocks.length === 0 && (
        <Text size="sm" c="dimmed">
          Sin horas registradas este día.
        </Text>
      )}

      {blocks.map((block, index) => (
        <Box
          key={block.id ?? `nuevo-${index}`}
          p="sm"
          style={{
            border: '1px solid #d0ecd8',
            borderRadius: 10,
            background: '#f7fcf8',
          }}
        >
          {block.fecha && block.fecha !== fecha && (
            <Text size="xs" c="dimmed" mb={6}>
              Continúa desde el {block.fecha}
            </Text>
          )}
          <Group align="flex-end" wrap="nowrap">
            <TimeInput
              label="Inicio"
              value={block.horaInicio}
              onChange={(e) =>
                updateBlock(
                  index,
                  'horaInicio',
                  e?.currentTarget?.value ??
                    (e?.target as HTMLInputElement | null)?.value ??
                    '',
                )
              }
              style={{ flex: 1 }}
            />
            <TimeInput
              label="Fin"
              value={block.horaFin}
              onChange={(e) =>
                updateBlock(
                  index,
                  'horaFin',
                  e?.currentTarget?.value ??
                    (e?.target as HTMLInputElement | null)?.value ??
                    '',
                )
              }
              style={{ flex: 1 }}
            />
            <Text size="sm" c="dimmed" mb={4}>
              {block.horaInicio && block.horaFin
                ? `${hoursBetween(block.horaInicio, block.horaFin)} h`
                : ''}
            </Text>
            <ActionIcon
              color="red"
              variant="subtle"
              mb={2}
              onClick={() => confirmDelete(index)}
            >
              ✕
            </ActionIcon>
          </Group>
          <Textarea
            mt="xs"
            placeholder="Observaciones (opcional)"
            autosize
            minRows={1}
            maxRows={3}
            value={block.observaciones}
            onChange={(e) =>
              updateBlock(index, 'observaciones', e.currentTarget.value)
            }
          />
        </Box>
      ))}

      <Button variant="light" onClick={addBlock}>
        + Agregar bloque
      </Button>

      <Group justify="space-between" mt="sm">
        <Text size="sm" fw={700} c="hsaGreen.7">
          Total: {total} h
        </Text>
        <Group gap="sm">
          <Button variant="default" onClick={() => context.closeModal(id)}>
            Cancelar
          </Button>
          <Button loading={saving} onClick={save}>
            Guardar
          </Button>
        </Group>
      </Group>
    </Stack>
  );
}
