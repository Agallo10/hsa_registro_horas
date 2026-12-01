import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import {
  DataSource,
  EntityManager,
  LessThanOrEqual,
  MoreThanOrEqual,
  Repository,
} from 'typeorm';
import { Persona } from '../personas/persona.entity.js';
import {
  addDays,
  computeEndDate,
  computeHours,
  overlaps,
  timeToMinutes,
  toTimestamp,
} from '../common/time.js';
import { RegistroHora } from './registro-hora.entity.js';
import {
  CreateRegistroDto,
  DayBlockDto,
  QueryRegistroDto,
  SaveDayDto,
  UpdateRegistroDto,
} from './dto/registro.dto.js';
import { assertValidDayBlocks } from './day-blocks.js';

export { computeHours as computeHoras, overlaps, timeToMinutes };

const MAX_PERSONAS_POR_DIA = 4;

export interface RegistroDto {
  id: string;
  personaId: string;
  fecha: string;
  fechaFin: string;
  horaInicio: string;
  horaFin: string;
  horasTotales: number;
  observaciones: string | null;
}

export const toRegistroDto = (r: RegistroHora): RegistroDto => ({
  id: r.id,
  personaId: r.personaId,
  fecha: r.fecha,
  fechaFin: r.fechaFin,
  horaInicio: r.horaInicio.slice(0, 5),
  horaFin: r.horaFin.slice(0, 5),
  horasTotales: Number(r.horasTotales),
  observaciones: r.observaciones,
});

interface PlannedBlock {
  block: DayBlockDto;
  startDate: string;
  fechaFin: string;
  horasTotales: number;
}

@Injectable()
export class RegistrosService {
  constructor(
    @InjectRepository(RegistroHora)
    private readonly registrosRepository: Repository<RegistroHora>,
    private readonly dataSource: DataSource,
  ) {}

  async findAll(query: QueryRegistroDto): Promise<RegistroHora[]> {
    const where: Record<string, unknown> = {};

    if (query.personaId) {
      where.personaId = query.personaId;
    }

    // Un bloque puede empezar antes del rango y terminar dentro (nocturno).
    if (query.fechaDesde) {
      where.fechaFin = MoreThanOrEqual(query.fechaDesde);
    }
    if (query.fechaHasta) {
      where.fecha = LessThanOrEqual(query.fechaHasta);
    }

    return this.registrosRepository.find({
      where,
      order: { fecha: 'ASC', horaInicio: 'ASC' },
    });
  }

  async findById(id: string): Promise<RegistroHora | null> {
    return this.registrosRepository.findOne({ where: { id } });
  }

  async create(dto: CreateRegistroDto): Promise<RegistroHora> {
    const fechaFin = computeEndDate(
      dto.fecha,
      dto.horaInicio,
      dto.horaFin,
    );

    return this.dataSource.transaction(async (manager) => {
      await this.lockAround(manager, dto.fecha);
      await this.assertPersonaRegistrable(manager, dto.personaId, true);
      await this.assertNoOverlap(
        manager,
        dto.personaId,
        dto.fecha,
        dto.horaInicio,
        fechaFin,
        dto.horaFin,
      );
      await this.assertMaxForDates(manager, dto.personaId, [
        dto.fecha,
        fechaFin,
      ]);

      const repo = manager.getRepository(RegistroHora);
      const registro = repo.create({
        personaId: dto.personaId,
        fecha: dto.fecha,
        horaInicio: dto.horaInicio,
        horaFin: dto.horaFin,
        horasTotales: computeHours(dto.horaInicio, dto.horaFin),
        observaciones: dto.observaciones ?? null,
      });
      const saved = await repo.save(registro);
      saved.fechaFin = fechaFin;
      return saved;
    });
  }

  /**
   * Reemplaza de forma atómica el estado de un día para una persona.
   * Incluye bloques nocturnos que empiezan el día anterior o terminan el
   * siguiente. Los bloques ausentes se eliminan, los que traen id se
   * actualizan y los que no traen id se crean.
   */
  async saveDay(dto: SaveDayDto): Promise<RegistroHora[]> {
    assertValidDayBlocks(dto.fecha, dto.bloques);

    return this.dataSource.transaction(async (manager) => {
      await this.lockAround(manager, dto.fecha);
      await this.assertPersonaRegistrable(
        manager,
        dto.personaId,
        dto.bloques.length > 0,
      );

      const repo = manager.getRepository(RegistroHora);
      const existing = await repo.find({
        where: {
          personaId: dto.personaId,
          fecha: LessThanOrEqual(dto.fecha),
          fechaFin: MoreThanOrEqual(dto.fecha),
        },
        order: { fecha: 'ASC', horaInicio: 'ASC' },
      });
      const existingById = new Map(
        existing.map((registro) => [registro.id, registro]),
      );

      for (const block of dto.bloques) {
        if (block.id && !existingById.has(block.id)) {
          throw new NotFoundException(
            'Bloque no encontrado para esa persona y fecha',
          );
        }
      }

      const planned: PlannedBlock[] = dto.bloques.map((block) => {
        const startDate = block.id
          ? existingById.get(block.id)!.fecha
          : dto.fecha;
        return {
          block,
          startDate,
          fechaFin: computeEndDate(
            startDate,
            block.horaInicio,
            block.horaFin,
          ),
          horasTotales: computeHours(block.horaInicio, block.horaFin),
        };
      });

      const incomingIds = new Set(
        dto.bloques
          .map((block) => block.id)
          .filter((id): id is string => Boolean(id)),
      );
      const toDelete = existing.filter(
        (registro) => !incomingIds.has(registro.id),
      );
      const deletedIds = new Set(toDelete.map((registro) => registro.id));

      if (planned.length > 0) {
        const dates = new Set<string>();
        for (const item of planned) {
          dates.add(item.startDate);
          dates.add(item.fechaFin);
        }
        for (const date of dates) {
          await this.assertMaxPersonasPorDia(
            manager,
            dto.personaId,
            date,
          );
        }
      }

      await this.assertNoOverlapInFinalState(
        manager,
        dto.personaId,
        planned,
        deletedIds,
      );

      if (toDelete.length > 0) {
        await repo.remove(toDelete);
      }

      const saved: RegistroHora[] = [];
      for (const item of planned) {
        if (item.block.id) {
          const registro = existingById.get(item.block.id)!;
          registro.horaInicio = item.block.horaInicio;
          registro.horaFin = item.block.horaFin;
          registro.horasTotales = item.horasTotales;
          registro.observaciones = item.block.observaciones ?? null;
          const persisted = await repo.save(registro);
          persisted.fechaFin = item.fechaFin;
          saved.push(persisted);
        } else {
          const registro = repo.create({
            personaId: dto.personaId,
            fecha: dto.fecha,
            horaInicio: item.block.horaInicio,
            horaFin: item.block.horaFin,
            horasTotales: item.horasTotales,
            observaciones: item.block.observaciones ?? null,
          });
          const persisted = await repo.save(registro);
          persisted.fechaFin = item.fechaFin;
          saved.push(persisted);
        }
      }

      return saved.sort(
        (a, b) =>
          toTimestamp(a.fecha, a.horaInicio) -
          toTimestamp(b.fecha, b.horaInicio),
      );
    });
  }

  async update(id: string, dto: UpdateRegistroDto): Promise<RegistroHora> {
    return this.dataSource.transaction(async (manager) => {
      const repo = manager.getRepository(RegistroHora);
      const found = await repo.findOne({ where: { id } });
      if (!found) {
        throw new NotFoundException('Registro no encontrado');
      }

      await this.lockAround(manager, found.fecha);

      const registro = await repo.findOne({ where: { id } });
      if (!registro) {
        throw new NotFoundException('Registro no encontrado');
      }

      await this.assertPersonaRegistrable(manager, registro.personaId, true);

      const horaInicio = dto.horaInicio ?? registro.horaInicio;
      const horaFin = dto.horaFin ?? registro.horaFin;
      const fechaFin = computeEndDate(registro.fecha, horaInicio, horaFin);

      await this.assertNoOverlap(
        manager,
        registro.personaId,
        registro.fecha,
        horaInicio,
        fechaFin,
        horaFin,
        id,
      );
      await this.assertMaxForDates(manager, registro.personaId, [
        fechaFin,
      ]);

      registro.horaInicio = horaInicio;
      registro.horaFin = horaFin;
      registro.horasTotales = computeHours(horaInicio, horaFin);
      if (dto.observaciones !== undefined) {
        registro.observaciones = dto.observaciones;
      }
      const saved = await repo.save(registro);
      saved.fechaFin = fechaFin;
      return saved;
    });
  }

  async remove(id: string): Promise<void> {
    await this.dataSource.transaction(async (manager) => {
      const repo = manager.getRepository(RegistroHora);
      const registro = await repo.findOne({ where: { id } });
      if (!registro) {
        throw new NotFoundException('Registro no encontrado');
      }

      await this.lockAround(manager, registro.fecha);
      await repo.delete(id);
    });
  }

  private async lockAround(
    manager: EntityManager,
    fecha: string,
  ): Promise<void> {
    await this.lockDates(manager, [
      addDays(fecha, -1),
      fecha,
      addDays(fecha, 1),
    ]);
  }

  private async lockDates(
    manager: EntityManager,
    dates: string[],
  ): Promise<void> {
    const unique = [...new Set(dates)].sort();
    for (const date of unique) {
      await manager.query(
        'SELECT pg_advisory_xact_lock(hashtext($1), hashtext($2))',
        ['registro_hora', date],
      );
    }
  }

  private async assertPersonaRegistrable(
    manager: EntityManager,
    personaId: string,
    requireActive: boolean,
  ): Promise<Persona> {
    const persona = await manager.findOne(Persona, {
      where: { id: personaId },
    });
    if (!persona) {
      throw new NotFoundException('Persona no encontrada');
    }
    if (requireActive && !persona.activo) {
      throw new ConflictException('La persona está inactiva');
    }
    return persona;
  }

  private async assertNoOverlap(
    manager: EntityManager,
    personaId: string,
    fecha: string,
    horaInicio: string,
    fechaFin: string,
    horaFin: string,
    excludeId?: string,
  ): Promise<void> {
    const start = toTimestamp(fecha, horaInicio);
    const end = toTimestamp(fechaFin, horaFin);
    if (end <= start) {
      throw new ConflictException(
        'La hora de fin no puede ser igual a la de inicio',
      );
    }

    const candidates = await manager.find(RegistroHora, {
      where: {
        personaId,
        fecha: LessThanOrEqual(fechaFin),
        fechaFin: MoreThanOrEqual(fecha),
      },
    });

    const conflicto = candidates.some(
      (registro) =>
        registro.id !== excludeId &&
        overlaps(
          start,
          end,
          toTimestamp(registro.fecha, registro.horaInicio),
          toTimestamp(registro.fechaFin, registro.horaFin),
        ),
    );

    if (conflicto) {
      throw new ConflictException(
        'El horario se solapa con otro registro del día',
      );
    }
  }

  private async assertNoOverlapInFinalState(
    manager: EntityManager,
    personaId: string,
    planned: PlannedBlock[],
    deletedIds: Set<string>,
  ): Promise<void> {
    if (planned.length === 0) {
      return;
    }

    const minStart = planned
      .map((item) => item.startDate)
      .sort()[0];
    const maxEnd = planned
      .map((item) => item.fechaFin)
      .sort()
      .at(-1)!;

    const candidates = await manager.find(RegistroHora, {
      where: {
        personaId,
        fecha: LessThanOrEqual(maxEnd),
        fechaFin: MoreThanOrEqual(minStart),
      },
    });

    const plannedIds = new Set(
      planned
        .map((item) => item.block.id)
        .filter((id): id is string => Boolean(id)),
    );

    const intervals = [
      ...candidates
        .filter(
          (registro) =>
            !deletedIds.has(registro.id) &&
            !plannedIds.has(registro.id),
        )
        .map((registro) => ({
          start: toTimestamp(registro.fecha, registro.horaInicio),
          end: toTimestamp(registro.fechaFin, registro.horaFin),
        })),
      ...planned.map((item) => ({
        start: toTimestamp(item.startDate, item.block.horaInicio),
        end: toTimestamp(item.fechaFin, item.block.horaFin),
      })),
    ].sort((a, b) => a.start - b.start || a.end - b.end);

    for (let i = 1; i < intervals.length; i += 1) {
      if (
        overlaps(
          intervals[i - 1].start,
          intervals[i - 1].end,
          intervals[i].start,
          intervals[i].end,
        )
      ) {
        throw new ConflictException(
          'El horario se solapa con otro registro del día',
        );
      }
    }
  }

  private async assertMaxForDates(
    manager: EntityManager,
    personaId: string,
    dates: string[],
  ): Promise<void> {
    for (const date of new Set(dates)) {
      await this.assertMaxPersonasPorDia(manager, personaId, date);
    }
  }

  private async assertMaxPersonasPorDia(
    manager: EntityManager,
    personaId: string,
    fecha: string,
  ): Promise<void> {
    const rows: Array<{ count: number | string }> = await manager.query(
      `
      SELECT COUNT(DISTINCT persona_id)::int AS count
      FROM registro_hora
      WHERE persona_id <> $1
        AND fecha <= $2
        AND fecha_fin >= $2
      `,
      [personaId, fecha],
    );
    const count = Number(rows[0]?.count ?? 0);

    if (count >= MAX_PERSONAS_POR_DIA) {
      throw new ConflictException(
        `Máximo ${MAX_PERSONAS_POR_DIA} personas por día`,
      );
    }
  }
}
