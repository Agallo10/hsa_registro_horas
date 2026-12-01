import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsDateString,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  MaxLength,
  ValidateNested,
} from 'class-validator';
import { MAX_BLOQUES_POR_DIA } from '../day-blocks.js';

const TIME_REGEX = /^([01]\d|2[0-3]):([0-5]\d)$/;

export class DayBlockDto {
  @IsOptional()
  @IsUUID()
  id?: string;

  @IsOptional()
  @IsDateString()
  fecha?: string;

  @Matches(TIME_REGEX, { message: 'horaInicio debe tener formato HH:mm' })
  horaInicio: string;

  @Matches(TIME_REGEX, { message: 'horaFin debe tener formato HH:mm' })
  horaFin: string;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  observaciones?: string;
}

export class SaveDayDto {
  @IsUUID()
  personaId: string;

  @IsDateString()
  fecha: string;

  @IsArray()
  @ArrayMaxSize(MAX_BLOQUES_POR_DIA)
  @ValidateNested({ each: true })
  @Type(() => DayBlockDto)
  bloques: DayBlockDto[];
}

export class CreateRegistroDto {
  @IsUUID()
  personaId: string;

  @IsDateString()
  fecha: string;

  @Matches(TIME_REGEX, { message: 'horaInicio debe tener formato HH:mm' })
  horaInicio: string;

  @Matches(TIME_REGEX, { message: 'horaFin debe tener formato HH:mm' })
  horaFin: string;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  observaciones?: string;
}

export class UpdateRegistroDto {
  @IsOptional()
  @Matches(TIME_REGEX, { message: 'horaInicio debe tener formato HH:mm' })
  horaInicio?: string;

  @IsOptional()
  @Matches(TIME_REGEX, { message: 'horaFin debe tener formato HH:mm' })
  horaFin?: string;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  observaciones?: string;
}

export class QueryRegistroDto {
  @IsOptional()
  @IsUUID()
  personaId?: string;

  @IsOptional()
  @IsDateString()
  fechaDesde?: string;

  @IsOptional()
  @IsDateString()
  fechaHasta?: string;
}
