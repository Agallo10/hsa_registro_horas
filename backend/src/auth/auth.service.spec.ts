import { UnauthorizedException } from '@nestjs/common';
import * as bcrypt from 'bcrypt';
import { createHash } from 'node:crypto';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthService } from './auth.service.js';
import { Role } from '../common/role.enum.js';
import type { Usuario } from '../users/usuario.entity.js';

const hash = (value: string) =>
  createHash('sha256').update(value).digest('hex');

function user(overrides: Partial<Usuario> = {}): Usuario {
  return {
    id: '11111111-1111-1111-1111-111111111111',
    nombre: 'Admin',
    correo: 'admin@hospital.local',
    passwordHash: 'hash',
    refreshTokenHash: null,
    rol: Role.Administrador,
    activo: true,
    createdAt: new Date(),
    updatedAt: new Date(),
    ...overrides,
  } as Usuario;
}

function makeUsersService() {
  return {
    findByCorreo: vi.fn(),
    findById: vi.fn(),
    setRefreshTokenHash: vi.fn(),
    setPasswordHash: vi.fn(),
  };
}

function makeJwtService() {
  return {
    sign: vi.fn(),
    verifyAsync: vi.fn(),
  };
}

describe('AuthService', () => {
  let usersService: ReturnType<typeof makeUsersService>;
  let jwtService: ReturnType<typeof makeJwtService>;
  let service: AuthService;

  beforeEach(() => {
    usersService = makeUsersService();
    jwtService = makeJwtService();
    const config = {
      get: vi.fn((key: string) => {
        const values: Record<string, string> = {
          JWT_ACCESS_SECRET: 'access-secret',
          JWT_REFRESH_SECRET: 'refresh-secret',
          JWT_ACCESS_TTL: '15m',
          JWT_REFRESH_TTL: '7d',
        };
        return values[key];
      }),
    };

    service = new AuthService(
      usersService as never,
      jwtService as never,
      config as never,
    );
  });

  it('guarda el hash del refresh token al iniciar sesión', async () => {
    jwtService.sign
      .mockReturnValueOnce('access-token')
      .mockReturnValueOnce('refresh-token');

    await service.login(user());

    expect(usersService.setRefreshTokenHash).toHaveBeenCalledWith(
      '11111111-1111-1111-1111-111111111111',
      hash('refresh-token'),
    );
  });

  it('rota el refresh token y guarda el nuevo hash', async () => {
    const current = user({ refreshTokenHash: hash('old-refresh') });
    jwtService.verifyAsync.mockResolvedValue({
      sub: current.id,
      correo: current.correo,
      role: current.rol,
      type: 'refresh',
    });
    usersService.findById.mockResolvedValue(current);
    jwtService.sign
      .mockReturnValueOnce('new-access')
      .mockReturnValueOnce('new-refresh');

    const tokens = await service.refresh('old-refresh');

    expect(tokens).toEqual({
      accessToken: 'new-access',
      refreshToken: 'new-refresh',
    });
    expect(usersService.setRefreshTokenHash).toHaveBeenCalledWith(
      current.id,
      hash('new-refresh'),
    );
  });

  it('rechaza un refresh token que ya fue rotado', async () => {
    const current = user({ refreshTokenHash: hash('new-refresh') });
    jwtService.verifyAsync.mockResolvedValue({
      sub: current.id,
      correo: current.correo,
      role: current.rol,
      type: 'refresh',
    });
    usersService.findById.mockResolvedValue(current);

    await expect(service.refresh('old-refresh')).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
  });

  it('rechaza un access token usado como refresh', async () => {
    jwtService.verifyAsync.mockResolvedValue({
      sub: 'u1',
      correo: 'admin@hospital.local',
      role: Role.Administrador,
      type: 'access',
    });

    await expect(service.refresh('access-token')).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
  });

  it('revoca el refresh token al cerrar sesión', async () => {
    await service.logout('u1');
    expect(usersService.setRefreshTokenHash).toHaveBeenCalledWith('u1', null);
  });

  it('revoca el refresh token al cambiar la contraseña', async () => {
    const current = user({
      passwordHash: await bcrypt.hash('old-password', 4),
    });
    usersService.findById.mockResolvedValue(current);

    await service.changePassword(current.id, 'old-password', 'new-password');

    expect(usersService.setPasswordHash).toHaveBeenCalled();
    expect(usersService.setRefreshTokenHash).toHaveBeenCalledWith(
      current.id,
      null,
    );
  });
});
