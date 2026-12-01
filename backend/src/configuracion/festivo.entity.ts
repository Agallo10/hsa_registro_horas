import {
  Column,
  CreateDateColumn,
  Entity,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export type FestivoOrigen = 'calculado' | 'manual';

@Entity('festivo')
export class Festivo {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'fecha', type: 'date', unique: true })
  fecha: string;

  @Column({ name: 'nombre', type: 'varchar', length: 160 })
  nombre: string;

  @Column({ name: 'origen', type: 'varchar', length: 20 })
  origen: FestivoOrigen;

  @Column({ name: 'activo', type: 'boolean', default: true })
  activo: boolean;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt: Date;
}
