import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddRegistroIntegrityTriggers1760000002000
  implements MigrationInterface
{
  name = 'AddRegistroIntegrityTriggers1760000002000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE OR REPLACE FUNCTION registro_hora_validar()
      RETURNS trigger AS $$
      DECLARE
        personas_distintas integer;
      BEGIN
        IF NEW.hora_fin <= NEW.hora_inicio THEN
          RAISE EXCEPTION 'hora_fin_invalida';
        END IF;

        IF EXISTS (
          SELECT 1
          FROM registro_hora r
          WHERE r.persona_id = NEW.persona_id
            AND r.fecha = NEW.fecha
            AND r.id <> COALESCE(
              NEW.id,
              '00000000-0000-0000-0000-000000000000'::uuid
            )
            AND r.hora_inicio < NEW.hora_fin
            AND NEW.hora_inicio < r.hora_fin
        ) THEN
          RAISE EXCEPTION 'horario_solapado';
        END IF;

        SELECT COUNT(DISTINCT r.persona_id)
        INTO personas_distintas
        FROM registro_hora r
        WHERE r.fecha = NEW.fecha
          AND r.id <> COALESCE(
            NEW.id,
            '00000000-0000-0000-0000-000000000000'::uuid
          );

        IF personas_distintas >= 4 AND NOT EXISTS (
          SELECT 1
          FROM registro_hora r
          WHERE r.fecha = NEW.fecha
            AND r.persona_id = NEW.persona_id
            AND r.id <> COALESCE(
              NEW.id,
              '00000000-0000-0000-0000-000000000000'::uuid
            )
        ) THEN
          RAISE EXCEPTION 'maximo_personas_por_dia';
        END IF;

        RETURN NEW;
      END;
      $$ LANGUAGE plpgsql;
    `);

    await queryRunner.query(
      `DROP TRIGGER IF EXISTS "TRG_registro_hora_validar" ON "registro_hora"`,
    );
    await queryRunner.query(`
      CREATE TRIGGER "TRG_registro_hora_validar"
      BEFORE INSERT OR UPDATE ON "registro_hora"
      FOR EACH ROW EXECUTE FUNCTION registro_hora_validar();
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `DROP TRIGGER IF EXISTS "TRG_registro_hora_validar" ON "registro_hora"`,
    );
    await queryRunner.query(`DROP FUNCTION IF EXISTS registro_hora_validar()`);
  }
}
