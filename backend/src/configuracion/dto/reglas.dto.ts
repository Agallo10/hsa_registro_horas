import { IsDateString, IsOptional, Matches } from 'class-validator';

const TIME_REGEX = /^([01]\d|2[0-3]):([0-5]\d)$/;
const DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;

export class ReglasDto {
  @Matches(DATE_REGEX, { message: 'vigenteDesde debe ser YYYY-MM-DD' })
  @IsDateString()
  vigenteDesde: string;

  @Matches(TIME_REGEX, {
    message: 'horaInicioDiurno debe tener formato HH:mm',
  })
  horaInicioDiurno: string;

  @Matches(TIME_REGEX, {
    message: 'horaFinDiurno debe tener formato HH:mm',
  })
  horaFinDiurno: string;

  @IsOptional()
  @Matches(TIME_REGEX, {
    message: 'horaInicioExtraLaboral debe tener formato HH:mm',
  })
  horaInicioExtraLaboral?: string;
}
