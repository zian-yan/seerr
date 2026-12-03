import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Drops everything that belonged to the downloader/indexer integrations
 * (Radarr/Sonarr service links, Plex rating keys, blocklist, issues and
 * override rules) and adds the request operation log.
 */
export class DropDownloaderTablesAddAuditLog1795100000000 implements MigrationInterface {
  name = 'DropDownloaderTablesAddAuditLog1795100000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // Media columns that pointed at Radarr/Sonarr/Plex entries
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
      await queryRunner.query(`ALTER TABLE "media" DROP COLUMN "${column}"`);
    }

    // Per-request downloader options
    for (const column of [
      'serverId',
      'profileId',
      'rootFolder',
      'languageProfileId',
      'tags',
    ]) {
      await queryRunner.query(
        `ALTER TABLE "media_request" DROP COLUMN "${column}"`
      );
    }

    // Modules removed from the product
    await queryRunner.query(`DROP TABLE IF EXISTS "issue_comment"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "issue"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "blocklist"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "override_rule"`);

    await queryRunner.query(
      `CREATE TABLE "audit_log" ("id" integer PRIMARY KEY AUTOINCREMENT NOT NULL, "action" varchar NOT NULL, "requestId" integer, "userId" integer, "mediaType" varchar, "tmdbId" integer, "title" varchar, "detail" text, "createdAt" datetime NOT NULL DEFAULT (CURRENT_TIMESTAMP))`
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

    // Columns are restored as nullable so existing rows stay valid.
    await queryRunner.query(
      `ALTER TABLE "media" ADD COLUMN "serviceId" integer`
    );
    await queryRunner.query(
      `ALTER TABLE "media" ADD COLUMN "serviceId4k" integer`
    );
    await queryRunner.query(
      `ALTER TABLE "media" ADD COLUMN "externalServiceId" integer`
    );
    await queryRunner.query(
      `ALTER TABLE "media" ADD COLUMN "externalServiceId4k" integer`
    );
    await queryRunner.query(
      `ALTER TABLE "media" ADD COLUMN "externalServiceSlug" varchar`
    );
    await queryRunner.query(
      `ALTER TABLE "media" ADD COLUMN "externalServiceSlug4k" varchar`
    );
    await queryRunner.query(
      `ALTER TABLE "media" ADD COLUMN "ratingKey" varchar`
    );
    await queryRunner.query(
      `ALTER TABLE "media" ADD COLUMN "ratingKey4k" varchar`
    );
    await queryRunner.query(
      `ALTER TABLE "media" ADD COLUMN "plexRatingKeys" text`
    );

    await queryRunner.query(
      `ALTER TABLE "media_request" ADD COLUMN "serverId" integer`
    );
    await queryRunner.query(
      `ALTER TABLE "media_request" ADD COLUMN "profileId" integer`
    );
    await queryRunner.query(
      `ALTER TABLE "media_request" ADD COLUMN "rootFolder" varchar`
    );
    await queryRunner.query(
      `ALTER TABLE "media_request" ADD COLUMN "languageProfileId" integer`
    );
    await queryRunner.query(
      `ALTER TABLE "media_request" ADD COLUMN "tags" text`
    );

    // The removed feature tables (issue, blocklist, override_rule) are not
    // recreated: those modules no longer exist in the application.
  }
}
