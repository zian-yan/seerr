import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Postgres counterpart of the SQLite migration that removes the downloader /
 * indexer integrations and adds the request operation log.
 */
export class DropDownloaderTablesAddAuditLog1795100000100 implements MigrationInterface {
  name = 'DropDownloaderTablesAddAuditLog1795100000100';

  public async up(queryRunner: QueryRunner): Promise<void> {
    for (const column of [
      'serviceId',
      'serviceId4k',
      'externalServiceId',
      'externalServiceId4k',
      'externalServiceSlug',
      'externalServiceSlug4k',
      'ratingKey',
      'ratingKey4k',
      'plexRatingKeys',
    ]) {
      await queryRunner.query(
        `ALTER TABLE "media" DROP COLUMN IF EXISTS "${column}"`
      );
    }

    for (const column of [
      'serverId',
      'profileId',
      'rootFolder',
      'languageProfileId',
      'tags',
    ]) {
      await queryRunner.query(
        `ALTER TABLE "media_request" DROP COLUMN IF EXISTS "${column}"`
      );
    }

    await queryRunner.query(`DROP TABLE IF EXISTS "issue_comment"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "issue"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "blocklist"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "override_rule"`);

    await queryRunner.query(
      `CREATE TABLE "audit_log" ("id" SERIAL NOT NULL, "action" character varying NOT NULL, "requestId" integer, "userId" integer, "mediaType" character varying, "tmdbId" integer, "title" character varying, "detail" text, "createdAt" TIMESTAMP NOT NULL DEFAULT now(), CONSTRAINT "PK_audit_log" PRIMARY KEY ("id"))`
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_audit_log_action" ON "audit_log" ("action") `
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_audit_log_requestId" ON "audit_log" ("requestId") `
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_audit_log_userId" ON "audit_log" ("userId") `
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_audit_log_createdAt" ON "audit_log" ("createdAt") `
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX "IDX_audit_log_createdAt"`);
    await queryRunner.query(`DROP INDEX "IDX_audit_log_userId"`);
    await queryRunner.query(`DROP INDEX "IDX_audit_log_requestId"`);
    await queryRunner.query(`DROP INDEX "IDX_audit_log_action"`);
    await queryRunner.query(`DROP TABLE "audit_log"`);

    await queryRunner.query(`ALTER TABLE "media" ADD "serviceId" integer`);
    await queryRunner.query(`ALTER TABLE "media" ADD "serviceId4k" integer`);
    await queryRunner.query(
      `ALTER TABLE "media" ADD "externalServiceId" integer`
    );
    await queryRunner.query(
      `ALTER TABLE "media" ADD "externalServiceId4k" integer`
    );
    await queryRunner.query(
      `ALTER TABLE "media" ADD "externalServiceSlug" character varying`
    );
    await queryRunner.query(
      `ALTER TABLE "media" ADD "externalServiceSlug4k" character varying`
    );
    await queryRunner.query(
      `ALTER TABLE "media" ADD "ratingKey" character varying`
    );
    await queryRunner.query(
      `ALTER TABLE "media" ADD "ratingKey4k" character varying`
    );
    await queryRunner.query(`ALTER TABLE "media" ADD "plexRatingKeys" text`);

    await queryRunner.query(
      `ALTER TABLE "media_request" ADD "serverId" integer`
    );
    await queryRunner.query(
      `ALTER TABLE "media_request" ADD "profileId" integer`
    );
    await queryRunner.query(
      `ALTER TABLE "media_request" ADD "rootFolder" character varying`
    );
    await queryRunner.query(
      `ALTER TABLE "media_request" ADD "languageProfileId" integer`
    );
    await queryRunner.query(`ALTER TABLE "media_request" ADD "tags" text`);
  }
}
