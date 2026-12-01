import { MigrationInterface, QueryRunner } from 'typeorm';

export class UpdateDefaultClasificacion1760000006000
  implements MigrationInterface
{
  name = 'UpdateDefaultClasificacion1760000006000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      UPDATE "configuracion_clasificacion"
      SET
        "hora_inicio_diurno" = '07:00',
        "hora_fin_diurno" = '21:00',
        "hora_inicio_extra" = '21:00'
      WHERE "vigente_desde" = '2000-01-01'
        AND "hora_inicio_diurno" = '06:00'
        AND "hora_fin_diurno" = '21:00'
        AND "hora_inicio_extra" = '16:00'
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      UPDATE "configuracion_clasificacion"
      SET
        "hora_inicio_diurno" = '06:00',
        "hora_fin_diurno" = '21:00',
        "hora_inicio_extra" = '16:00'
      WHERE "vigente_desde" = '2000-01-01'
        AND "hora_inicio_diurno" = '07:00'
        AND "hora_fin_diurno" = '21:00'
        AND "hora_inicio_extra" = '21:00'
    `);
  }
}
