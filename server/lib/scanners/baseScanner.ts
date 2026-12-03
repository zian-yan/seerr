import TheMovieDb from '@server/api/themoviedb';
import { MediaStatus, MediaType } from '@server/constants/media';
import { getRepository } from '@server/datasource';
import Media from '@server/entity/Media';
import Season from '@server/entity/Season';
import logger from '@server/logger';
import AsyncLock from '@server/utils/asyncLock';
import { randomUUID } from 'crypto';

// Default scan rates (can be overridden)
const BUNDLE_SIZE = 20;
const UPDATE_RATE = 4 * 1000;

export type StatusBase = {
  running: boolean;
  progress: number;
  total: number;
};

export interface RunnableScanner<T> {
  run: () => Promise<void>;
  status: () => T & StatusBase;
}

export interface MediaIds {
  tmdbId: number;
  imdbId?: string;
  tvdbId?: number;
  isHama?: boolean;
}

interface ProcessOptions {
  is4k?: boolean;
  mediaAddedAt?: Date;
  jellyfinMediaId?: string;
  imdbId?: string;
  title?: string;
}

export interface ProcessableSeason {
  seasonNumber: number;
  totalEpisodes: number;
  episodes: number;
  episodes4k: number;
  is4kOverride?: boolean;
  processing?: boolean;
}

/**
 * Shared persistence layer for media library scanners.
 *
 * The only remaining scanner is the Emby/Jellyfin one, so this class is now
 * deliberately small: it maps library items onto Media/Season rows and derives
 * availability from episode counts.
 */
class BaseScanner<T> {
  private bundleSize;
  private updateRate;
  protected progress = 0;
  protected items: T[] = [];
  protected totalSize?: number = 0;
  protected scannerName: string;
  protected enable4kMovie = false;
  protected enable4kShow = false;
  protected sessionId: string;
  protected running = false;
  readonly asyncLock = new AsyncLock();
  readonly tmdb = new TheMovieDb();

  protected constructor(
    scannerName: string,
    {
      updateRate,
      bundleSize,
    }: {
      updateRate?: number;
      bundleSize?: number;
    } = {}
  ) {
    this.scannerName = scannerName;
    this.bundleSize = bundleSize ?? BUNDLE_SIZE;
    this.updateRate = updateRate ?? UPDATE_RATE;
  }

  private async getExisting(tmdbId: number, mediaType: MediaType) {
    const mediaRepository = getRepository(Media);

    const existing = await mediaRepository.findOne({
      where: { tmdbId: tmdbId, mediaType },
    });

    return existing;
  }

  protected async processMovie(
    tmdbId: number,
    {
      is4k = false,
      mediaAddedAt,
      jellyfinMediaId,
      imdbId,
      title = 'Unknown Title',
    }: ProcessOptions = {}
  ): Promise<void> {
    const mediaRepository = getRepository(Media);

    await this.asyncLock.dispatch(tmdbId, async () => {
      const existing = await this.getExisting(tmdbId, MediaType.MOVIE);
      const statusField = is4k ? 'status4k' : 'status';

      if (existing) {
        let changedExisting = false;

        if (existing[statusField] !== MediaStatus.AVAILABLE) {
          existing[statusField] = MediaStatus.AVAILABLE;
          if (mediaAddedAt) {
            existing.mediaAddedAt = mediaAddedAt;
          }
          changedExisting = true;
        }

        if (!existing.mediaAddedAt && mediaAddedAt) {
          existing.mediaAddedAt = mediaAddedAt;
          changedExisting = true;
        }

        if (
          jellyfinMediaId &&
          existing[is4k ? 'jellyfinMediaId4k' : 'jellyfinMediaId'] !==
            jellyfinMediaId
        ) {
          existing[is4k ? 'jellyfinMediaId4k' : 'jellyfinMediaId'] =
            jellyfinMediaId;
          changedExisting = true;
        }

        if (imdbId && !existing.imdbId) {
          existing.imdbId = imdbId;
          changedExisting = true;
        }

        if (changedExisting) {
          await mediaRepository.save(existing);
          this.log(
            `Media for ${title} exists. Changes were detected and the title will be updated.`,
            'info'
          );
        } else {
          this.log(`Title already exists and no changes detected for ${title}`);
        }
        return;
      }

      const newMedia = new Media();
      newMedia.tmdbId = tmdbId;
      newMedia.imdbId = imdbId;
      newMedia.status = !is4k ? MediaStatus.AVAILABLE : MediaStatus.UNKNOWN;
      newMedia.status4k =
        is4k && this.enable4kMovie ? MediaStatus.AVAILABLE : MediaStatus.UNKNOWN;
      newMedia.mediaType = MediaType.MOVIE;
      newMedia.mediaAddedAt = mediaAddedAt ?? new Date();

      if (jellyfinMediaId) {
        newMedia.jellyfinMediaId = !is4k ? jellyfinMediaId : undefined;
        newMedia.jellyfinMediaId4k =
          is4k && this.enable4kMovie ? jellyfinMediaId : undefined;
      }

      await mediaRepository.save(newMedia);
      this.log(`Saved new media: ${title}`);
    });
  }

  /**
   * processShow takes a TMDB ID and an array of ProcessableSeasons, which
   * should include the total episodes a season has + the total available
   * episodes that each season currently has.
   */
  protected async processShow(
    tmdbId: number,
    tvdbId: number | undefined,
    seasons: ProcessableSeason[],
    {
      mediaAddedAt,
      jellyfinMediaId,
      is4k = false,
      title = 'Unknown Title',
    }: ProcessOptions = {}
  ): Promise<void> {
    const mediaRepository = getRepository(Media);

    await this.asyncLock.dispatch(tmdbId, async () => {
      const media = await this.getExisting(tmdbId, MediaType.TV);

      const newSeasons: Season[] = [];

      const currentStandardSeasonsAvailable = (
        media?.seasons.filter(
          (season) => season.status === MediaStatus.AVAILABLE
        ) ?? []
      ).length;

      const current4kSeasonsAvailable = (
        media?.seasons.filter(
          (season) => season.status4k === MediaStatus.AVAILABLE
        ) ?? []
      ).length;

      for (const rawSeason of seasons) {
        // Files can't promote a season the provider reports as empty.
        const season =
          rawSeason.totalEpisodes > 0
            ? rawSeason
            : { ...rawSeason, episodes: 0, episodes4k: 0 };

        const existingSeason = media?.seasons.find(
          (es) => es.seasonNumber === season.seasonNumber
        );

        if (
          media &&
          season.episodes > 0 &&
          media.jellyfinMediaId !== jellyfinMediaId
        ) {
          media.jellyfinMediaId = jellyfinMediaId;
        }

        if (existingSeason) {
          existingSeason.status =
            (season.totalEpisodes === season.episodes && season.episodes > 0) ||
            existingSeason.status === MediaStatus.AVAILABLE
              ? MediaStatus.AVAILABLE
              : season.episodes > 0
                ? MediaStatus.PARTIALLY_AVAILABLE
                : existingSeason.status;

          existingSeason.status4k =
            (this.enable4kShow &&
              season.episodes4k === season.totalEpisodes &&
              season.episodes4k > 0) ||
            existingSeason.status4k === MediaStatus.AVAILABLE
              ? MediaStatus.AVAILABLE
              : this.enable4kShow && season.episodes4k > 0
                ? MediaStatus.PARTIALLY_AVAILABLE
                : existingSeason.status4k;
        } else {
          newSeasons.push(
            new Season({
              seasonNumber: season.seasonNumber,
              status:
                season.totalEpisodes === season.episodes && season.episodes > 0
                  ? MediaStatus.AVAILABLE
                  : season.episodes > 0
                    ? MediaStatus.PARTIALLY_AVAILABLE
                    : MediaStatus.UNKNOWN,
              status4k:
                this.enable4kShow &&
                season.totalEpisodes === season.episodes4k &&
                season.episodes4k > 0
                  ? MediaStatus.AVAILABLE
                  : this.enable4kShow && season.episodes4k > 0
                    ? MediaStatus.PARTIALLY_AVAILABLE
                    : MediaStatus.UNKNOWN,
            })
          );
        }
      }

      if (media) {
        media.seasons = [...media.seasons, ...newSeasons];

        const newStandardSeasonsAvailable = (
          media.seasons.filter(
            (season) => season.status === MediaStatus.AVAILABLE
          ) ?? []
        ).length;

        const new4kSeasonsAvailable = (
          media.seasons.filter(
            (season) => season.status4k === MediaStatus.AVAILABLE
          ) ?? []
        ).length;

        if (newStandardSeasonsAvailable > currentStandardSeasonsAvailable) {
          this.log(
            `Detected ${
              newStandardSeasonsAvailable - currentStandardSeasonsAvailable
            } new standard season(s) for ${title}`,
            'debug'
          );
          media.lastSeasonChange = new Date();

          if (mediaAddedAt) {
            media.mediaAddedAt = mediaAddedAt;
          }
        }

        if (new4kSeasonsAvailable > current4kSeasonsAvailable) {
          this.log(
            `Detected ${
              new4kSeasonsAvailable - current4kSeasonsAvailable
            } new 4K season(s) for ${title}`,
            'debug'
          );
          media.lastSeasonChange = new Date();
        }

        if (!media.mediaAddedAt && mediaAddedAt) {
          media.mediaAddedAt = mediaAddedAt;
        }

        if (jellyfinMediaId && seasons.some((s) => s.episodes > 0)) {
          media.jellyfinMediaId = jellyfinMediaId;
        }

        media.status = this.rollUpShowStatus(media, seasons, false);
        media.status4k = this.rollUpShowStatus(media, seasons, true);
        await mediaRepository.save(media);
        this.log(`Updating existing title: ${title}`);
      } else {
        const nonSpecialNewSeasons = newSeasons.filter(
          (s) => s.seasonNumber !== 0
        );

        const newSeasonsForRollup = nonSpecialNewSeasons.filter(
          (s) =>
            (seasons.find((season) => season.seasonNumber === s.seasonNumber)
              ?.totalEpisodes ?? 0) > 0
        );
        const isAllStandardSeasonsAvailable =
          newSeasonsForRollup.length > 0 &&
          newSeasonsForRollup.every((s) => s.status === MediaStatus.AVAILABLE);

        const isAll4kSeasonsAvailable =
          newSeasonsForRollup.length > 0 &&
          newSeasonsForRollup.every(
            (s) => s.status4k === MediaStatus.AVAILABLE
          );

        const newMedia = new Media({
          mediaType: MediaType.TV,
          seasons: newSeasons,
          tmdbId,
          tvdbId,
          mediaAddedAt,
          jellyfinMediaId: newSeasons.some(
            (sn) =>
              sn.status === MediaStatus.PARTIALLY_AVAILABLE ||
              sn.status === MediaStatus.AVAILABLE
          )
            ? jellyfinMediaId
            : undefined,
          jellyfinMediaId4k:
            this.enable4kShow &&
            newSeasons.some(
              (sn) =>
                sn.status4k === MediaStatus.PARTIALLY_AVAILABLE ||
                sn.status4k === MediaStatus.AVAILABLE
            )
              ? jellyfinMediaId
              : undefined,
          status: isAllStandardSeasonsAvailable
            ? MediaStatus.AVAILABLE
            : newSeasons.some(
                  (season) =>
                    season.status === MediaStatus.PARTIALLY_AVAILABLE ||
                    season.status === MediaStatus.AVAILABLE
                )
              ? MediaStatus.PARTIALLY_AVAILABLE
              : MediaStatus.UNKNOWN,
          status4k:
            isAll4kSeasonsAvailable && this.enable4kShow
              ? MediaStatus.AVAILABLE
              : this.enable4kShow &&
                  newSeasons.some(
                    (season) =>
                      season.status4k === MediaStatus.PARTIALLY_AVAILABLE ||
                      season.status4k === MediaStatus.AVAILABLE
                  )
                ? MediaStatus.PARTIALLY_AVAILABLE
                : MediaStatus.UNKNOWN,
        });
        await mediaRepository.save(newMedia);
        this.log(`Saved ${title}`);
      }
    });
  }

  private rollUpShowStatus(
    media: Media,
    scannedSeasons: ProcessableSeason[],
    is4k: boolean
  ): MediaStatus {
    const statusKey = is4k ? 'status4k' : 'status';
    const qualityEnabled = !is4k || this.enable4kShow;

    const nonSpecialSeasons = media.seasons.filter((s) => s.seasonNumber !== 0);

    // DB-only seasons block the rollup unless UNKNOWN (orphan placeholders
    // can never be revisited by a scan and would pin the show forever).
    const countsTowardsRollup = (s: Season): boolean => {
      const scannedSeason = scannedSeasons.find(
        (season) => season.seasonNumber === s.seasonNumber
      );

      if (scannedSeason) {
        return scannedSeason.totalEpisodes > 0;
      }

      return s[statusKey] !== MediaStatus.UNKNOWN;
    };

    const seasonsForRollup = nonSpecialSeasons.filter(countsTowardsRollup);
    const isAllSeasonsAvailable =
      seasonsForRollup.length > 0 &&
      seasonsForRollup.every((s) => s[statusKey] === MediaStatus.AVAILABLE);

    return isAllSeasonsAvailable && qualityEnabled
      ? MediaStatus.AVAILABLE
      : qualityEnabled &&
          media.seasons.some(
            (season) =>
              season[statusKey] === MediaStatus.PARTIALLY_AVAILABLE ||
              season[statusKey] === MediaStatus.AVAILABLE
          )
        ? MediaStatus.PARTIALLY_AVAILABLE
        : (!scannedSeasons.length &&
              media[statusKey] !== MediaStatus.DELETED) ||
            media.seasons.some(
              (season) => season[statusKey] === MediaStatus.PROCESSING
            )
          ? MediaStatus.PROCESSING
          : media[statusKey] === MediaStatus.DELETED
            ? MediaStatus.DELETED
            : MediaStatus.UNKNOWN;
  }

  /**
   * Call startRun from child class whenever a run is starting to
   * ensure required values are set
   *
   * Returns the session ID which is required for the cleanup method
   */
  protected startRun(): string {
    const sessionId = randomUUID();
    this.sessionId = sessionId;

    this.log('Scan starting', 'info', { sessionId });

    // 4K is not a separate tier in this deployment: there is no download
    // client feeding 4K libraries, so the scanner never promotes 4K status.
    this.enable4kMovie = false;
    this.enable4kShow = false;

    this.running = true;

    return sessionId;
  }

  /**
   * Call at end of run loop to perform cleanup
   */
  protected endRun(sessionId: string): void {
    if (this.sessionId === sessionId) {
      this.running = false;
    }
  }

  public cancel(): void {
    this.running = false;
  }

  protected async loop(
    processFn: (item: T) => Promise<void>,
    {
      start = 0,
      end = this.bundleSize,
      sessionId,
    }: {
      start?: number;
      end?: number;
      sessionId?: string;
    } = {}
  ): Promise<void> {
    const slicedItems = this.items.slice(start, end);

    if (!this.running) {
      throw new Error('Sync was aborted.');
    }

    if (this.sessionId !== sessionId) {
      throw new Error('New session was started. Old session aborted.');
    }

    if (start < this.items.length) {
      this.progress = start;
      await this.processItems(processFn, slicedItems);

      await new Promise<void>((resolve, reject) =>
        setTimeout(() => {
          this.loop(processFn, {
            start: start + this.bundleSize,
            end: end + this.bundleSize,
            sessionId,
          })
            .then(() => resolve())
            .catch((e) => reject(new Error(e.message)));
        }, this.updateRate)
      );
    }
  }

  private async processItems(
    processFn: (items: T) => Promise<void>,
    items: T[]
  ) {
    await Promise.all(
      items.map(async (item) => {
        await processFn(item);
      })
    );
  }

  protected log(
    message: string,
    level: 'info' | 'error' | 'debug' | 'warn' = 'debug',
    optional?: Record<string, unknown>
  ): void {
    logger[level](message, { label: this.scannerName, ...optional });
  }

  get protectedUpdateRate(): number {
    return this.updateRate;
  }

  get protectedBundleSize(): number {
    return this.bundleSize;
  }
}

export default BaseScanner;
