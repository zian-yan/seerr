import JellyfinAPI from '@server/api/jellyfin';
import { MediaStatus } from '@server/constants/media';
import { MediaServerType } from '@server/constants/server';
import { getRepository } from '@server/datasource';
import Media from '@server/entity/Media';
import { User } from '@server/entity/User';
import { getSettings } from '@server/lib/settings';
import logger from '@server/logger';
import { getHostname } from '@server/utils/getHostname';

/**
 * Reconciles local availability with the Emby/Jellyfin library.
 *
 * The library scanner promotes media to AVAILABLE when items appear; this job
 * is the opposite direction - it demotes media that has been removed from the
 * library server-side. Both directions are needed so "available" always means
 * "currently in the library".
 */
class AvailabilitySync {
  public running = false;

  private jellyfinClient: JellyfinAPI;
  private episodesCache: Record<string, number> = {};

  async run() {
    const settings = getSettings();
    const mediaServerType = settings.main.mediaServerType;
    this.running = true;
    this.episodesCache = {};

    try {
      if (
        mediaServerType !== MediaServerType.JELLYFIN &&
        mediaServerType !== MediaServerType.EMBY
      ) {
        logger.debug('No Emby/Jellyfin server configured. Sync skipped.', {
          label: 'AvailabilitySync',
        });
        return;
      }

      const userRepository = getRepository(User);
      const admin = await userRepository.findOne({
        where: { id: 1 },
        select: ['id', 'jellyfinUserId', 'jellyfinDeviceId'],
        order: { id: 'ASC' },
      });

      if (!admin) {
        logger.warn('No admin configured. Availability sync skipped.', {
          label: 'AvailabilitySync',
        });
        return;
      }

      const hostname = getHostname();
      this.jellyfinClient = new JellyfinAPI(
        hostname,
        settings.jellyfin.apiKey,
        admin.jellyfinDeviceId ?? ''
      );
      this.jellyfinClient.setUserId(admin.jellyfinUserId ?? '');

      try {
        await this.jellyfinClient.getSystemInfo();
      } catch (e) {
        logger.error('Availability sync interrupted: server unreachable.', {
          label: 'AvailabilitySync',
          errorMessage: e.message,
        });
        return;
      }

      logger.info('Starting availability sync...', {
        label: 'AvailabilitySync',
      });

      for await (const media of this.loadAvailableMediaPaginated(50)) {
        if (!this.running) {
          throw new Error('Job aborted');
        }

        await this.syncMedia(media, false);
        await this.syncMedia(media, true);
      }
    } catch (e) {
      logger.error('Failed to complete availability sync.', {
        errorMessage: e.message,
        label: 'AvailabilitySync',
      });
    } finally {
      logger.info('Availability sync complete.', {
        label: 'AvailabilitySync',
      });
      this.running = false;
    }
  }

  public cancel() {
    this.running = false;
  }

  private async *loadAvailableMediaPaginated(pageSize: number) {
    let offset = 0;
    const mediaRepository = getRepository(Media);
    const whereOptions = [
      { status: MediaStatus.AVAILABLE },
      { status: MediaStatus.PARTIALLY_AVAILABLE },
      { status4k: MediaStatus.AVAILABLE },
      { status4k: MediaStatus.PARTIALLY_AVAILABLE },
      { seasons: { status: MediaStatus.AVAILABLE } },
      { seasons: { status: MediaStatus.PARTIALLY_AVAILABLE } },
      { seasons: { status4k: MediaStatus.AVAILABLE } },
      { seasons: { status4k: MediaStatus.PARTIALLY_AVAILABLE } },
    ];

    let mediaPage: Media[];

    do {
      yield* (mediaPage = await mediaRepository.find({
        where: whereOptions,
        skip: offset,
        take: pageSize,
      }));
      offset += pageSize;
    } while (mediaPage.length > 0);
  }

  private async itemExists(id?: string | null): Promise<boolean> {
    if (!id) {
      return false;
    }

    try {
      const item = await this.jellyfinClient.getItemData(id);
      return !!item?.Id;
    } catch (e) {
      // Do not demote media just because the server hiccuped.
      logger.debug('Unable to verify library item, keeping status.', {
        label: 'AvailabilitySync',
        itemId: id,
        errorMessage: e.message,
      });
      return true;
    }
  }

  private async seasonEpisodeCount(
    seriesId: string,
    seasonId: string
  ): Promise<number> {
    const cacheKey = `${seriesId}-${seasonId}`;
    if (cacheKey in this.episodesCache) {
      return this.episodesCache[cacheKey];
    }

    try {
      const episodes = await this.jellyfinClient.getEpisodes(
        seriesId,
        seasonId
      );
      this.episodesCache[cacheKey] = episodes.length;
      return episodes.length;
    } catch {
      // Assume it still exists when the API errors out.
      this.episodesCache[cacheKey] = 1;
      return 1;
    }
  }

  private async syncMedia(media: Media, is4k: boolean): Promise<void> {
    const mediaRepository = getRepository(Media);
    const statusKey = is4k ? 'status4k' : 'status';
    const idKey = is4k ? 'jellyfinMediaId4k' : 'jellyfinMediaId';

    if (
      media[statusKey] !== MediaStatus.AVAILABLE &&
      media[statusKey] !== MediaStatus.PARTIALLY_AVAILABLE
    ) {
      return;
    }

    const libraryId = media[idKey];
    if (!libraryId) {
      return;
    }

    const exists = await this.itemExists(libraryId);

    if (!exists) {
      media[statusKey] = MediaStatus.DELETED;
      media[idKey] = null;
      await mediaRepository.save(media);
      logger.info(
        `The ${is4k ? '4K ' : ''}${
          media.mediaType === 'movie' ? 'movie' : 'show'
        } [TMDB ID ${media.tmdbId}] is no longer in the library. Marked as deleted.`,
        { label: 'AvailabilitySync' }
      );
      return;
    }

    if (media.mediaType !== 'tv') {
      return;
    }

    try {
      const seasons = await this.jellyfinClient.getSeasons(libraryId);
      let availableSeasons = 0;

      for (const season of media.seasons) {
        if (season[statusKey] !== MediaStatus.AVAILABLE) {
          continue;
        }

        const librarySeason = seasons.find(
          (s) => Number(s.IndexNumber) === season.seasonNumber
        );

        if (!librarySeason) {
          season[statusKey] = MediaStatus.DELETED;
          continue;
        }

        const episodeCount = await this.seasonEpisodeCount(
          libraryId,
          librarySeason.Id
        );

        if (episodeCount === 0) {
          season[statusKey] = MediaStatus.DELETED;
        } else {
          availableSeasons += 1;
        }
      }

      if (availableSeasons === 0) {
        media[statusKey] = MediaStatus.DELETED;
      } else if (
        media.seasons.some(
          (season) =>
            season.seasonNumber !== 0 &&
            season[statusKey] !== MediaStatus.AVAILABLE
        )
      ) {
        media[statusKey] = MediaStatus.PARTIALLY_AVAILABLE;
      }

      await mediaRepository.save(media);
    } catch (e) {
      logger.debug(
        `Failure verifying seasons for [TMDB ID ${media.tmdbId}].`,
        {
          errorMessage: e.message,
          label: 'AvailabilitySync',
        }
      );
    }
  }
}

const availabilitySync = new AvailabilitySync();

export default availabilitySync;
