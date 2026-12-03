import { MediaStatus } from '@server/constants/media';
import type Media from '@server/entity/Media';

/**
 * Download tracking no longer exists, so the only thing worth polling is a
 * media row (or season) that is still PROCESSING - a background library scan
 * may flip it to available at any moment.
 */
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
