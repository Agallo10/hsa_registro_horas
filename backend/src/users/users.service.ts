import {
  ConflictException,
  Injectable,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import * as bcrypt from 'bcrypt';
import { isUniqueViolation } from '../common/db-errors.js';
import { Usuario } from './usuario.entity.js';
import { CreateUserDto } from './dto/user.dto.js';

export interface UserDto {
  id: string;
  nombre: string;
  correo: string;
  rol: string;
  activo: boolean;
}

export const toUserDto = (user: Usuario): UserDto => ({
  id: user.id,
  nombre: user.nombre,
  correo: user.correo,
  rol: user.rol,
  activo: user.activo,
});

@Injectable()
export class UsersService {
  constructor(
    @InjectRepository(Usuario)
    private readonly usersRepository: Repository<Usuario>,
  ) {}

  findByCorreo(correo: string): Promise<Usuario | null> {
    return this.usersRepository.findOne({
      where: { correo: correo.trim().toLowerCase() },
    });
  }

  findById(id: string): Promise<Usuario | null> {
    return this.usersRepository.findOne({ where: { id } });
  }

  async create(dto: CreateUserDto): Promise<Usuario> {
    const correo = dto.correo.trim().toLowerCase();
    const existing = await this.findByCorreo(correo);
    if (existing) {
      throw new ConflictException('El correo ya está registrado');
    }
    const passwordHash = await bcrypt.hash(dto.password, 10);
    const user = this.usersRepository.create({
      nombre: dto.nombre.trim(),
      correo,
      passwordHash,
      refreshTokenHash: null,
      rol: dto.rol,
      activo: true,
    });

    try {
      return await this.usersRepository.save(user);
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw new ConflictException('El correo ya está registrado');
      }
      throw error;
    }
  }

  async setPasswordHash(id: string, passwordHash: string): Promise<void> {
    await this.usersRepository.update(id, { passwordHash });
  }

  async setRefreshTokenHash(
    id: string,
    refreshTokenHash: string | null,
  ): Promise<void> {
    await this.usersRepository.update(id, { refreshTokenHash });
  }
}
