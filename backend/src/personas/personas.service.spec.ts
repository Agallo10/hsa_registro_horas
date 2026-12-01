import { ConflictException } from '@nestjs/common';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Repository } from 'typeorm';
import { PersonasService } from './personas.service.js';
import type { Persona } from './persona.entity.js';

function persona(overrides: Partial<Persona> = {}): Persona {
  return {
    id: '11111111-1111-1111-1111-111111111111',
    nombre: 'Ana Gómez',
    documento: '12345678',
    correo: 'ana@hospital.local',
    area: 'Urgencias',
    activo: true,
    createdAt: new Date(),
    updatedAt: new Date(),
    ...overrides,
  } as Persona;
}

function makeRepository() {
  return {
    find: vi.fn(),
    findOne: vi.fn(),
    create: vi.fn((value) => value),
    save: vi.fn((value) => Promise.resolve(value)),
  };
}

describe('PersonasService', () => {
  let repository: ReturnType<typeof makeRepository>;
  let service: PersonasService;

  beforeEach(() => {
    repository = makeRepository();
    service = new PersonasService(
      repository as unknown as Repository<Persona>,
    );
  });

  it('rechaza documento duplicado', async () => {
    repository.findOne.mockResolvedValueOnce(persona());

    await expect(
      service.create({
        nombre: 'Otra',
        documento: '12345678',
      }),
    ).rejects.toBeInstanceOf(ConflictException);
  });

  it('rechaza correo duplicado aunque el documento sea nuevo', async () => {
    repository.findOne
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce(persona());

    await expect(
      service.create({
        nombre: 'Otra',
        documento: '99999999',
        correo: 'ana@hospital.local',
      }),
    ).rejects.toBeInstanceOf(ConflictException);
  });

  it('normaliza correo y area al crear', async () => {
    repository.findOne.mockResolvedValue(null);

    await service.create({
      nombre: '  Nueva Persona  ',
      documento: ' 99999999 ',
      correo: '  Nueva@Hospital.Local ',
      area: '  Facturación  ',
    });

    expect(repository.create).toHaveBeenCalledWith({
      nombre: 'Nueva Persona',
      documento: '99999999',
      correo: 'nueva@hospital.local',
      area: 'Facturación',
      activo: true,
    });
  });

  it('permite limpiar correo y area con null', async () => {
    const existing = persona();
    repository.findOne.mockResolvedValueOnce(existing);

    const updated = await service.update(existing.id, {
      correo: null,
      area: null,
    });

    expect(updated.correo).toBeNull();
    expect(updated.area).toBeNull();
  });

  it('rechaza correo duplicado al actualizar', async () => {
    const existing = persona();
    repository.findOne
      .mockResolvedValueOnce(existing)
      .mockResolvedValueOnce(persona({ id: '22222222-2222-2222-2222-222222222222' }));

    await expect(
      service.update(existing.id, { correo: 'ana@hospital.local' }),
    ).rejects.toBeInstanceOf(ConflictException);
  });

  it('convierte violación de unicidad de la base en conflicto', async () => {
    repository.findOne.mockResolvedValue(null);
    repository.save.mockRejectedValueOnce({
      driverError: { code: '23505' },
    });

    await expect(
      service.create({ nombre: 'Otra', documento: '99999999' }),
    ).rejects.toBeInstanceOf(ConflictException);
  });
});
