import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddRefreshTokenHash1760000000000 implements MigrationInterface {
  name = 'AddRefreshTokenHash1760000000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "usuario" ADD COLUMN IF NOT EXISTS "refresh_token_hash" character varying(64)`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "usuario" DROP COLUMN IF EXISTS "refresh_token_hash"`,
    );
  }
}
