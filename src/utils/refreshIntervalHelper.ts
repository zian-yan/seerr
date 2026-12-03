import { MediaStatus } from '@server/constants/media';
import type Media from '@server/entity/Media';

/**
 * Download tracking no longer exists, so callers that still ask for a
 * download status always get an empty list. Kept as an exported helper to
 * avoid touching every caller signature at once.
 */
export const getRequestDownloadStatus = (
  _downloadStatus: unknown[] | undefined,
  _seasonNumbers: number[]
): unknown[] => [];

/**
 * Requests used to poll aggressively while a download was in flight. Now the
 * only thing worth polling is a media row that is still PROCESSING, because a
 * background library scan may flip it to available at any moment.
 */
export const refreshIntervalHelper = (
  _item: {
    downloadStatus?: unknown[] | undefined;
    downloadStatus4k?: unknown[] | undefined;
  },
  _timer: number
) => 0;

export const mediaRefreshInterval = (
  media: Media | undefined,
  _sawDownload: { current: boolean },
  timer: number
) => {
  const processing = [media, ...(media?.seasons ?? [])].some(
    (item) =>
      item?.status === MediaStatus.PROCESSING ||
      item?.status4k === MediaStatus.PROCESSING
  );

  return processing ? timer : 0;
};
