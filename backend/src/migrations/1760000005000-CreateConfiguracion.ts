import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateConfiguracion1760000005000
  implements MigrationInterface
{
  name = 'CreateConfiguracion1760000005000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "configuracion_clasificacion" (
        "id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "vigente_desde" date NOT NULL,
        "hora_inicio_diurno" time NOT NULL,
        "hora_fin_diurno" time NOT NULL,
        "hora_inicio_extra" time NOT NULL,
        "created_at" timestamptz NOT NULL DEFAULT now(),
        "updated_at" timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT "PK_configuracion_clasificacion" PRIMARY KEY ("id"),
        CONSTRAINT "UQ_configuracion_clasificacion_vigente_desde"
          UNIQUE ("vigente_desde"),
        CONSTRAINT "CHK_configuracion_clasificacion_horas"
          CHECK ("hora_inicio_diurno" < "hora_fin_diurno")
      )
    `);

    await queryRunner.query(`
      INSERT INTO "configuracion_clasificacion"
        ("vigente_desde", "hora_inicio_diurno", "hora_fin_diurno", "hora_inicio_extra")
      VALUES ('2000-01-01', '07:00', '21:00', '21:00')
      ON CONFLICT ("vigente_desde") DO NOTHING
    `);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "festivo" (
        "id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "fecha" date NOT NULL,
        "nombre" character varying(160) NOT NULL,
        "origen" character varying(20) NOT NULL DEFAULT 'calculado',
        "activo" boolean NOT NULL DEFAULT true,
        "created_at" timestamptz NOT NULL DEFAULT now(),
        "updated_at" timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT "PK_festivo" PRIMARY KEY ("id"),
        CONSTRAINT "UQ_festivo_fecha" UNIQUE ("fecha"),
        CONSTRAINT "CHK_festivo_origen"
          CHECK ("origen" IN ('calculado', 'manual'))
      )
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS "festivo"`);
    await queryRunner.query(
      `DROP TABLE IF EXISTS "configuracion_clasificacion"`,
    );
  }
}
