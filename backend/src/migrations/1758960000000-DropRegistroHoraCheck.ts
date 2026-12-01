import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Permite turnos que cruzan medianoche (hora_fin < hora_inicio), por lo que se
 * elimina la restricción que exigía hora_fin > hora_inicio.
 */
export class DropRegistroHoraCheck1758960000000 implements MigrationInterface {
  name = 'DropRegistroHoraCheck1758960000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "registro_hora" DROP CONSTRAINT IF EXISTS "CHK_registro_hora_horas"`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "registro_hora" ADD CONSTRAINT "CHK_registro_hora_horas" CHECK ("hora_fin" > "hora_inicio")`,
    );
  }
}
