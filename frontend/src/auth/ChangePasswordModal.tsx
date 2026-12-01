import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Alert,
  Button,
  Group,
  Modal,
  PasswordInput,
  Stack,
  Text,
} from '@mantine/core';
import { notifications } from '@mantine/notifications';
import { authApi } from '../api/endpoints';
import { getErrorMessage } from '../api/client';
import { useAuth } from './AuthContext';

interface ChangePasswordModalProps {
  opened: boolean;
  onClose: () => void;
}

export function ChangePasswordModal({
  opened,
  onClose,
}: ChangePasswordModalProps) {
  const { logout } = useAuth();
  const navigate = useNavigate();
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const reset = () => {
    setCurrentPassword('');
    setNewPassword('');
    setConfirmPassword('');
    setError(null);
  };

  const close = () => {
    reset();
    onClose();
  };

  const save = async () => {
    setError(null);

    if (!currentPassword) {
      setError('Ingresa tu contraseña actual');
      return;
    }
    if (newPassword.length < 8) {
      setError('La nueva contraseña debe tener al menos 8 caracteres');
      return;
    }
    if (newPassword !== confirmPassword) {
      setError('Las contraseñas nuevas no coinciden');
      return;
    }

    setSaving(true);
    try {
      await authApi.changePassword(currentPassword, newPassword);
      notifications.show({
        color: 'green',
        title: 'Contraseña actualizada',
        message: 'Inicia sesión nuevamente con tu nueva contraseña.',
      });
      close();
      logout();
      navigate('/login', { replace: true });
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      opened={opened}
      onClose={close}
      title="Cambiar contraseña"
      centered
    >
      <Stack>
        <Text size="sm" c="dimmed">
          Al cambiar la contraseña se cerrarán las sesiones activas.
        </Text>

        {error && <Alert color="red">{error}</Alert>}

        <PasswordInput
          label="Contraseña actual"
          value={currentPassword}
          onChange={(e) => setCurrentPassword(e.currentTarget.value)}
          required
        />
        <PasswordInput
          label="Nueva contraseña"
          description="Mínimo 8 caracteres"
          value={newPassword}
          onChange={(e) => setNewPassword(e.currentTarget.value)}
          required
        />
        <PasswordInput
          label="Confirmar nueva contraseña"
          value={confirmPassword}
          onChange={(e) => setConfirmPassword(e.currentTarget.value)}
          required
        />

        <Group justify="flex-end" mt="sm">
          <Button variant="default" onClick={close}>
            Cancelar
          </Button>
          <Button loading={saving} onClick={() => void save()}>
            Guardar
          </Button>
        </Group>
      </Stack>
    </Modal>
  );
}
