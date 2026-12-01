import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { isUniqueViolation } from '../common/db-errors.js';
import { Persona } from './persona.entity.js';
import { CreatePersonaDto, UpdatePersonaDto } from './dto/persona.dto.js';

export interface PersonaDto {
  id: string;
  nombre: string;
  documento: string;
  correo: string | null;
  area: string | null;
  activo: boolean;
}

export const toPersonaDto = (p: Persona): PersonaDto => ({
  id: p.id,
  nombre: p.nombre,
  documento: p.documento,
  correo: p.correo,
  area: p.area,
  activo: p.activo,
});

function normalizeText(value?: string | null): string | null {
  const normalized = value?.trim();
  return normalized ? normalized : null;
}

@Injectable()
export class PersonasService {
  constructor(
    @InjectRepository(Persona)
    private readonly personasRepository: Repository<Persona>,
  ) {}

  async findAll(): Promise<Persona[]> {
    return this.personasRepository.find({ order: { nombre: 'ASC' } });
  }

  async findById(id: string): Promise<Persona | null> {
    return this.personasRepository.findOne({ where: { id } });
  }

  async create(dto: CreatePersonaDto): Promise<Persona> {
    const documento = dto.documento.trim();
    const correo = normalizeText(dto.correo)?.toLowerCase() ?? null;

    await this.assertDocumentoUnico(documento);
    if (correo) {
      await this.assertCorreoUnico(correo);
    }

    const persona = this.personasRepository.create({
      nombre: dto.nombre.trim(),
      documento,
      correo,
      area: normalizeText(dto.area),
      activo: true,
    });

    try {
      return await this.personasRepository.save(persona);
    } catch (error) {
      this.rethrowUniqueViolation(error);
      throw error;
    }
  }

  async update(id: string, dto: UpdatePersonaDto): Promise<Persona> {
    const persona = await this.findById(id);
    if (!persona) {
      throw new NotFoundException('Persona no encontrada');
    }

    if (dto.nombre !== undefined) {
      persona.nombre = dto.nombre.trim();
    }

    if (dto.documento !== undefined) {
      const documento = dto.documento.trim();
      if (documento !== persona.documento) {
        await this.assertDocumentoUnico(documento, id);
        persona.documento = documento;
      }
    }

    if (dto.correo !== undefined) {
      const correo = normalizeText(dto.correo)?.toLowerCase() ?? null;
      if (correo) {
        await this.assertCorreoUnico(correo, id);
      }
      persona.correo = correo;
    }

    if (dto.area !== undefined) {
      persona.area = normalizeText(dto.area);
    }

    if (dto.activo !== undefined) {
      persona.activo = dto.activo;
    }

    try {
      return await this.personasRepository.save(persona);
    } catch (error) {
      this.rethrowUniqueViolation(error);
      throw error;
    }
  }

  private async assertDocumentoUnico(
    documento: string,
    excludeId?: string,
  ): Promise<void> {
    const existing = await this.personasRepository.findOne({
      where: { documento },
    });
    if (existing && existing.id !== excludeId) {
      throw new ConflictException('El documento ya está registrado');
    }
  }

  private async assertCorreoUnico(
    correo: string,
    excludeId?: string,
  ): Promise<void> {
    const existing = await this.personasRepository.findOne({
      where: { correo },
    });
    if (existing && existing.id !== excludeId) {
      throw new ConflictException('El correo ya está registrado');
    }
  }

  private rethrowUniqueViolation(error: unknown): void {
    if (isUniqueViolation(error)) {
      throw new ConflictException(
        'El documento o correo ya está registrado',
      );
    }
  }
}
