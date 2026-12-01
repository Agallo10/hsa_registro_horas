import {
  Column,
  CreateDateColumn,
  Entity,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

@Entity('configuracion_clasificacion')
export class ConfiguracionClasificacion {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'vigente_desde', type: 'date', unique: true })
  vigenteDesde: string;

  @Column({ name: 'hora_inicio_diurno', type: 'time' })
  horaInicioDiurno: string;

  @Column({ name: 'hora_fin_diurno', type: 'time' })
  horaFinDiurno: string;

  @Column({ name: 'hora_inicio_extra', type: 'time' })
  horaInicioExtraLaboral: string;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt: Date;
}
