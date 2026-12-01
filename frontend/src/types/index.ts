export type Rol = 'facturador' | 'administrador';

export interface Usuario {
  id: string;
  nombre: string;
  correo: string;
  rol: Rol;
  activo: boolean;
}

export interface Persona {
  id: string;
  nombre: string;
  documento: string;
  correo: string | null;
  area: string | null;
  activo: boolean;
}

export interface Registro {
  id: string;
  personaId: string;
  fecha: string;
  fechaFin: string;
  horaInicio: string;
  horaFin: string;
  horasTotales: number;
  observaciones: string | null;
}

export interface LoginResponse {
  accessToken: string;
  refreshToken: string;
  user: Usuario;
}

export interface ReglaClasificacion {
  vigenteDesde: string;
  horaInicioDiurno: string;
  horaFinDiurno: string;
  horaInicioExtraLaboral: string;
}

export interface Festivo {
  id: string;
  fecha: string;
  nombre: string;
  origen: 'calculado' | 'manual';
  activo: boolean;
}

export interface ResumenFila {
  personaId: string;
  nombre: string;
  documento: string;
  correo: string | null;
  area: string | null;
  activo: boolean;
  diasRegistrados: number;
  dias: number[];
  recargoOrdinarioDiurno: number;
  recargoOrdinarioNocturno: number;
  recargoFestivoDiurno: number;
  recargoFestivoNocturno: number;
  horasExtraordinarias: number;
  totalHoras: number;
}

export interface DetalleFila {
  personaId: string;
  nombre: string;
  documento: string;
  fecha: string;
  horaInicio: string;
  horaFin: string;
  observaciones: string | null;
  recargoOrdinarioDiurno: number;
  recargoOrdinarioNocturno: number;
  recargoFestivoDiurno: number;
  recargoFestivoNocturno: number;
  horasExtraordinarias: number;
}
