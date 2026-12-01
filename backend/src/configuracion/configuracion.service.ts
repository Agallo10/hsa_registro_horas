import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Between, LessThanOrEqual, Repository } from 'typeorm';
import { isUniqueViolation } from '../common/db-errors.js';
import { timeToMinutes } from '../common/time.js';
import {
  REGLAS_POR_DEFECTO,
  ReglasClasificacion,
} from '../reportes/clasificacion.js';
import { festivosColombiaConNombre } from '../reportes/festivos.js';
import { ConfiguracionClasificacion } from './configuracion-clasificacion.entity.js';
import {
  Festivo,
  FestivoOrigen,
} from './festivo.entity.js';
import {
  CreateFestivoDto,
  UpdateFestivoDto,
} from './dto/festivo.dto.js';
import { ReglasDto } from './dto/reglas.dto.js';

export interface ReglaDto {
  vigenteDesde: string;
  horaInicioDiurno: string;
  horaFinDiurno: string;
  horaInicioExtraLaboral: string;
}

export interface FestivoDto {
  id: string;
  fecha: string;
  nombre: string;
  origen: FestivoOrigen;
  activo: boolean;
}

export interface ReglasVersion {
  vigenteDesde: string;
  reglas: ReglasClasificacion;
}

const FECHA_BASE = '2000-01-01';

function toReglaDto(row: ConfiguracionClasificacion): ReglaDto {
  return {
    vigenteDesde: row.vigenteDesde,
    horaInicioDiurno: row.horaInicioDiurno.slice(0, 5),
    horaFinDiurno: row.horaFinDiurno.slice(0, 5),
    horaInicioExtraLaboral: row.horaInicioExtraLaboral.slice(0, 5),
  };
}

function toFestivoDto(row: Festivo): FestivoDto {
  return {
    id: row.id,
    fecha: row.fecha,
    nombre: row.nombre,
    origen: row.origen,
    activo: row.activo,
  };
}

function toReglas(row: ReglaDto): ReglasClasificacion {
  return {
    ...REGLAS_POR_DEFECTO,
    diurnoInicio: timeToMinutes(row.horaInicioDiurno),
    diurnoFin: timeToMinutes(row.horaFinDiurno),
  };
}

function defaultRegla(): ReglaDto {
  return {
    vigenteDesde: FECHA_BASE,
    horaInicioDiurno: '07:00',
    horaFinDiurno: '21:00',
    horaInicioExtraLaboral: '21:00',
  };
}

@Injectable()
export class ConfiguracionService {
  constructor(
    @InjectRepository(ConfiguracionClasificacion)
    private readonly reglasRepository: Repository<ConfiguracionClasificacion>,
    @InjectRepository(Festivo)
    private readonly festivosRepository: Repository<Festivo>,
  ) {}

  async getReglasActuales(): Promise<ReglaDto> {
    const row = await this.reglasRepository.findOne({
      where: {},
      order: { vigenteDesde: 'DESC' },
    });
    return row ? toReglaDto(row) : defaultRegla();
  }

  async listReglas(): Promise<ReglaDto[]> {
    const rows = await this.reglasRepository.find({
      order: { vigenteDesde: 'DESC' },
    });
    return rows.map(toReglaDto);
  }

  async saveReglas(dto: ReglasDto): Promise<ReglaDto> {
    const inicio = timeToMinutes(dto.horaInicioDiurno);
    const fin = timeToMinutes(dto.horaFinDiurno);
    const extra = dto.horaInicioExtraLaboral
      ? timeToMinutes(dto.horaInicioExtraLaboral)
      : fin;

    if (inicio >= fin) {
      throw new BadRequestException(
        'La hora de inicio diurno debe ser menor a la hora de fin diurno',
      );
    }
    if (extra >= 24 * 60) {
      throw new BadRequestException('Hora de inicio de extras inválida');
    }

    const existing = await this.reglasRepository.findOne({
      where: { vigenteDesde: dto.vigenteDesde },
    });

    if (existing) {
      existing.horaInicioDiurno = dto.horaInicioDiurno;
      existing.horaFinDiurno = dto.horaFinDiurno;
      existing.horaInicioExtraLaboral =
        dto.horaInicioExtraLaboral ?? dto.horaFinDiurno;
      return toReglaDto(await this.reglasRepository.save(existing));
    }

    const created = this.reglasRepository.create({
      vigenteDesde: dto.vigenteDesde,
      horaInicioDiurno: dto.horaInicioDiurno,
      horaFinDiurno: dto.horaFinDiurno,
      horaInicioExtraLaboral:
        dto.horaInicioExtraLaboral ?? dto.horaFinDiurno,
    });

    try {
      return toReglaDto(await this.reglasRepository.save(created));
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw new BadRequestException(
          'Ya existe una configuración para esa fecha',
        );
      }
      throw error;
    }
  }

  async getReglasVersiones(hasta: string): Promise<ReglasVersion[]> {
    const rows = await this.reglasRepository.find({
      where: { vigenteDesde: LessThanOrEqual(hasta) },
      order: { vigenteDesde: 'ASC' },
    });
    return rows.map((row) => ({
      vigenteDesde: row.vigenteDesde,
      reglas: toReglas(toReglaDto(row)),
    }));
  }

  buildReglasResolver(
    versiones: ReglasVersion[],
  ): (fecha: string) => ReglasClasificacion {
    return (fecha: string) => {
      let reglas = REGLAS_POR_DEFECTO;
      for (const version of versiones) {
        if (version.vigenteDesde <= fecha) {
          reglas = version.reglas;
        } else {
          break;
        }
      }
      return reglas;
    };
  }

  async getFestivos(year: number): Promise<FestivoDto[]> {
    await this.ensureYear(year);
    const rows = await this.festivosRepository.find({
      where: {
        fecha: Between(`${year}-01-01`, `${year}-12-31`),
      },
      order: { fecha: 'ASC' },
    });
    return rows.map(toFestivoDto);
  }

  async getFestivosSet(year: number): Promise<Set<string>> {
    const festivos = await this.getFestivos(year);
    return new Set(
      festivos
        .filter((festivo) => festivo.activo)
        .map((festivo) => festivo.fecha),
    );
  }

  async addFestivo(dto: CreateFestivoDto): Promise<FestivoDto> {
    const year = Number(dto.fecha.slice(0, 4));
    await this.ensureYear(year);

    const existing = await this.festivosRepository.findOne({
      where: { fecha: dto.fecha },
    });

    if (existing) {
      existing.nombre = dto.nombre.trim();
      existing.origen = 'manual';
      existing.activo = true;
      return toFestivoDto(await this.festivosRepository.save(existing));
    }

    const created = this.festivosRepository.create({
      fecha: dto.fecha,
      nombre: dto.nombre.trim(),
      origen: 'manual',
      activo: true,
    });
    return toFestivoDto(await this.festivosRepository.save(created));
  }

  async updateFestivo(
    id: string,
    dto: UpdateFestivoDto,
  ): Promise<FestivoDto> {
    const festivo = await this.festivosRepository.findOne({ where: { id } });
    if (!festivo) {
      throw new NotFoundException('Festivo no encontrado');
    }
    if (dto.nombre !== undefined) {
      festivo.nombre = dto.nombre.trim();
    }
    if (dto.activo !== undefined) {
      festivo.activo = dto.activo;
    }
    return toFestivoDto(await this.festivosRepository.save(festivo));
  }

  async deactivateFestivo(id: string): Promise<FestivoDto> {
    return this.updateFestivo(id, { activo: false });
  }

  private async ensureYear(year: number): Promise<void> {
    const existing = await this.festivosRepository.count({
      where: {
        fecha: Between(`${year}-01-01`, `${year}-12-31`),
      },
    });
    if (existing > 0) {
      return;
    }

    const defaults = festivosColombiaConNombre(year).map((festivo) => ({
      fecha: festivo.fecha,
      nombre: festivo.nombre,
      origen: 'calculado' as const,
      activo: true,
    }));

    await this.festivosRepository
      .createQueryBuilder()
      .insert()
      .into(Festivo)
      .values(defaults)
      .orIgnore()
      .execute();
  }
}
