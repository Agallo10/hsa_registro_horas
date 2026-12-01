import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddRegistroFechaIndex1760000001000 implements MigrationInterface {
  name = 'AddRegistroFechaIndex1760000001000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_registro_hora_fecha" ON "registro_hora" ("fecha")`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX IF EXISTS "IDX_registro_hora_fecha"`);
  }
}
