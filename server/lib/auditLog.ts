import TheMovieDb from '@server/api/themoviedb';
import { MediaType } from '@server/constants/media';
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

/**
 * Resolves a human readable title for the log entry. TMDB responses go through
 * the shared cache tier, so this is cheap and the fallback keeps logging usable
 * when TMDB is unreachable.
 */
async function resolveTitle(
  mediaType?: MediaType | null,
  tmdbId?: number | null
): Promise<string | null> {
  if (!mediaType || !tmdbId) {
    return null;
  }

  const cacheKey = `${mediaType}-${tmdbId}`;
  const cached = titleCache.get(cacheKey);
  if (cached) {
    return cached;
  }

  try {
    const tmdb = new TheMovieDb();
    const result =
      mediaType === MediaType.MOVIE
        ? await tmdb.getMovie({ movieId: tmdbId })
        : await tmdb.getTvShow({ tvId: tmdbId });

    const title = 'title' in result ? result.title : result.name;
    if (title) {
      titleCache.set(cacheKey, title);
      return title;
    }
  } catch (e) {
    logger.debug('Unable to resolve media title for audit log', {
      label: 'Audit Log',
      mediaType,
      tmdbId,
      errorMessage: e.message,
    });
  }

  return null;
}

/**
 * Writes an operation log entry on the side. Failures are swallowed on purpose:
 * auditing must never block or roll back a request transaction.
 */
export const writeAuditLog = (entry: AuditLogEntry): void => {
  void (async () => {
    try {
      const title =
        entry.title ?? (await resolveTitle(entry.mediaType, entry.tmdbId));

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
