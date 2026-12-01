import { MigrationInterface, QueryRunner } from 'typeorm';

export class UpdateRegistroIntegrityTriggers1760000004000
  implements MigrationInterface
{
  name = 'UpdateRegistroIntegrityTriggers1760000004000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE OR REPLACE FUNCTION registro_hora_validar()
      RETURNS trigger AS $$
      DECLARE
        dia date;
        fecha_fin_calc date;
      BEGIN
        IF NEW.hora_fin = NEW.hora_inicio THEN
          RAISE EXCEPTION 'hora_fin_invalida';
        END IF;

        -- La columna generada aún no está disponible en un trigger BEFORE.
        fecha_fin_calc := NEW.fecha +
          CASE WHEN NEW.hora_fin < NEW.hora_inicio THEN 1 ELSE 0 END;

        IF EXISTS (
          SELECT 1
          FROM registro_hora r
          WHERE r.persona_id = NEW.persona_id
            AND r.id <> NEW.id
            AND tsrange(
              r.fecha + r.hora_inicio,
              r.fecha_fin + r.hora_fin,
              '[)'
            ) && tsrange(
              NEW.fecha + NEW.hora_inicio,
              fecha_fin_calc + NEW.hora_fin,
              '[)'
            )
        ) THEN
          RAISE EXCEPTION 'horario_solapado';
        END IF;

        FOR dia IN
          SELECT DISTINCT day
          FROM unnest(ARRAY[NEW.fecha, fecha_fin_calc]) AS day
        LOOP
          IF (
            SELECT COUNT(DISTINCT r.persona_id)
            FROM registro_hora r
            WHERE r.id <> NEW.id
              AND r.persona_id <> NEW.persona_id
              AND r.fecha <= dia
              AND r.fecha_fin >= dia
          ) >= 4 AND NOT EXISTS (
            SELECT 1
            FROM registro_hora r
            WHERE r.id <> NEW.id
              AND r.persona_id = NEW.persona_id
              AND r.fecha <= dia
              AND r.fecha_fin >= dia
          ) THEN
            RAISE EXCEPTION 'maximo_personas_por_dia';
          END IF;
        END LOOP;

        RETURN NEW;
      END;
      $$ LANGUAGE plpgsql;
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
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
  }
}
