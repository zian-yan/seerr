import type { MediaType } from '@server/constants/media';
import { getRepository } from '@server/datasource';
import type { AuditAction } from '@server/entity/AuditLog';
import AuditLog from '@server/entity/AuditLog';
import logger from '@server/logger';

export interface AuditLogEntry {
  action: AuditAction;
  requestId?: number | null;
  userId?: number | null;
  mediaType?: MediaType | null;
  tmdbId?: number | null;
  title?: string | null;
  detail?: string | null;
}

const titleCache = new Map<string, string>();

const cacheKey = (
  mediaType?: MediaType | null,
  tmdbId?: number | null
): string | null => (mediaType && tmdbId ? `${mediaType}-${tmdbId}` : null);

/**
 * Remembers a media title so audit entries can be displayed with a human
 * readable name. Titles are captured on the request path, which means writing a
 * log entry never triggers an extra metadata lookup.
 */
export const rememberMediaTitle = (
  mediaType: MediaType,
  tmdbId: number,
  title?: string | null
): void => {
  const key = cacheKey(mediaType, tmdbId);
  if (key && title) {
    titleCache.set(key, title);
  }
};

/**
 * Writes an operation log entry on the side. Failures are swallowed on purpose:
 * auditing must never block or roll back a request transaction.
 */
export const writeAuditLog = (entry: AuditLogEntry): void => {
  void (async () => {
    try {
      const key = cacheKey(entry.mediaType, entry.tmdbId);
      const title =
        entry.title ?? (key ? titleCache.get(key) : undefined) ?? null;

      await getRepository(AuditLog).insert({
        ...entry,
        title: title ?? (entry.tmdbId ? `#${entry.tmdbId}` : null),
      });
    } catch (e) {
      logger.debug('Failed to write audit log entry', {
        label: 'Audit Log',
        action: entry.action,
        requestId: entry.requestId,
        errorMessage: e.message,
      });
    }
  })();
};

export default writeAuditLog;
