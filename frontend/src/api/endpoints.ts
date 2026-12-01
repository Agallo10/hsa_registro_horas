import { api, tokenStore } from './client';
import type {
  DetalleFila,
  Festivo,
  LoginResponse,
  Persona,
  ReglaClasificacion,
  Registro,
  ResumenFila,
} from '../types';

export interface AuthApi {
  login(correo: string, password: string): Promise<LoginResponse>;
  logout(): Promise<void>;
  changePassword(currentPassword: string, newPassword: string): Promise<void>;
}

export const authApi: AuthApi = {
  async login(correo, password) {
    const { data } = await api.post<LoginResponse>('/auth/login', {
      correo,
      password,
    });
    return data;
  },
  async logout() {
    const token = tokenStore.getAccess();
    await api.post('/auth/logout', undefined, {
      headers: token ? { Authorization: `Bearer ${token}` } : undefined,
    });
  },
  async changePassword(currentPassword, newPassword) {
    await api.post('/auth/change-password', { currentPassword, newPassword });
  },
};

export const personasApi = {
  async list(): Promise<Persona[]> {
    const { data } = await api.get<Persona[]>('/personas');
    return data;
  },
  async findById(id: string): Promise<Persona> {
    const { data } = await api.get<Persona>(`/personas/${id}`);
    return data;
  },
  async create(input: {
    nombre: string;
    documento: string;
    correo?: string;
    area?: string;
  }): Promise<Persona> {
    const { data } = await api.post<Persona>('/personas', input);
    return data;
  },
  async update(id: string, input: Partial<Persona>): Promise<Persona> {
    const { data } = await api.patch<Persona>(`/personas/${id}`, input);
    return data;
  },
};

export interface RegistroInput {
  personaId: string;
  fecha: string;
  horaInicio: string;
  horaFin: string;
  observaciones?: string;
}

export interface DayBlockInput {
  id?: string;
  fecha?: string;
  horaInicio: string;
  horaFin: string;
  observaciones?: string;
}

export const registrosApi = {
  async list(params: {
    personaId?: string;
    fechaDesde?: string;
    fechaHasta?: string;
  }): Promise<Registro[]> {
    const { data } = await api.get<Registro[]>('/registros', { params });
    return data;
  },
  async create(input: RegistroInput): Promise<Registro> {
    const { data } = await api.post<Registro>('/registros', input);
    return data;
  },
  async saveDay(input: {
    personaId: string;
    fecha: string;
    bloques: DayBlockInput[];
  }): Promise<Registro[]> {
    const { data } = await api.put<Registro[]>('/registros/dia', input);
    return data;
  },
  async update(
    id: string,
    input: Partial<Omit<RegistroInput, 'personaId' | 'fecha'>>,
  ): Promise<Registro> {
    const { data } = await api.patch<Registro>(`/registros/${id}`, input);
    return data;
  },
  async remove(id: string): Promise<void> {
    await api.delete(`/registros/${id}`);
  },
};

export const configuracionApi = {
  async reglas(): Promise<{
    actual: ReglaClasificacion;
    versiones: ReglaClasificacion[];
  }> {
    const { data } = await api.get<{
      actual: ReglaClasificacion;
      versiones: ReglaClasificacion[];
    }>('/configuracion/reglas');
    return data;
  },
  async saveReglas(
    input: ReglaClasificacion,
  ): Promise<ReglaClasificacion> {
    const { data } = await api.post<ReglaClasificacion>(
      '/configuracion/reglas',
      input,
    );
    return data;
  },
  async festivos(year: number): Promise<Festivo[]> {
    const { data } = await api.get<Festivo[]>('/configuracion/festivos', {
      params: { year },
    });
    return data;
  },
  async addFestivo(input: {
    fecha: string;
    nombre: string;
  }): Promise<Festivo> {
    const { data } = await api.post<Festivo>(
      '/configuracion/festivos',
      input,
    );
    return data;
  },
  async updateFestivo(
    id: string,
    input: { nombre?: string; activo?: boolean },
  ): Promise<Festivo> {
    const { data } = await api.patch<Festivo>(
      `/configuracion/festivos/${id}`,
      input,
    );
    return data;
  },
  async removeFestivo(id: string): Promise<Festivo> {
    const { data } = await api.delete<Festivo>(
      `/configuracion/festivos/${id}`,
    );
    return data;
  },
};

export const reportesApi = {
  async mensual(year: number, month: number): Promise<ResumenFila[]> {
    const { data } = await api.get<{ filas: ResumenFila[] }>(
      '/reportes/mensual',
      { params: { year, month } },
    );
    return data.filas;
  },
  async detalle(year: number, month: number): Promise<DetalleFila[]> {
    const { data } = await api.get<{ filas: DetalleFila[] }>(
      '/reportes/detalle',
      { params: { year, month } },
    );
    return data.filas;
  },
};
