import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddRegistroFechaFin1760000003000 implements MigrationInterface {
  name = 'AddRegistroFechaFin1760000003000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "registro_hora"
      ADD COLUMN IF NOT EXISTS "fecha_fin" date
      GENERATED ALWAYS AS (
        "fecha" + CASE WHEN "hora_fin" < "hora_inicio" THEN 1 ELSE 0 END
      ) STORED
    `);

    await queryRunner.query(
      `ALTER TABLE "registro_hora" DROP CONSTRAINT IF EXISTS "CHK_registro_hora_horas"`,
    );
    await queryRunner.query(
      `ALTER TABLE "registro_hora" DROP CONSTRAINT IF EXISTS "CHK_registro_hora_horas_v2"`,
    );
    await queryRunner.query(`
      ALTER TABLE "registro_hora"
      ADD CONSTRAINT "CHK_registro_hora_horas_v2"
      CHECK ("hora_fin" <> "hora_inicio")
    `);

    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_registro_hora_fecha_fin" ON "registro_hora" ("fecha_fin")`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX IF EXISTS "IDX_registro_hora_fecha_fin"`);
    await queryRunner.query(
      `ALTER TABLE "registro_hora" DROP CONSTRAINT IF EXISTS "CHK_registro_hora_horas_v2"`,
    );
    await queryRunner.query(
      `ALTER TABLE "registro_hora" DROP CONSTRAINT IF EXISTS "CHK_registro_hora_horas"`,
    );
    await queryRunner.query(`
      ALTER TABLE "registro_hora"
      ADD CONSTRAINT "CHK_registro_hora_horas"
      CHECK ("hora_fin" > "hora_inicio")
    `);
    await queryRunner.query(
      `ALTER TABLE "registro_hora" DROP COLUMN IF EXISTS "fecha_fin"`,
    );
  }
}
