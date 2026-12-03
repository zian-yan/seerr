import Badge from '@app/components/Common/Badge';
import Tooltip from '@app/components/Common/Tooltip';
import useSettings from '@app/hooks/useSettings';
import { Permission, useUser } from '@app/hooks/useUser';
import globalMessages from '@app/i18n/globalMessages';
import defineMessages from '@app/utils/defineMessages';
import { MediaStatus } from '@server/constants/media';
import { MediaServerType, ServerType } from '@server/constants/server';
import { useIntl } from 'react-intl';

const messages = defineMessages('components.StatusBadge', {
  status: '{status}',
  status4k: '4K {status}',
  playonplex: 'Play on {mediaServerName}',
  managemedia: 'Manage {mediaType}',
});

interface StatusBadgeProps {
  status?: MediaStatus;
  /** @deprecated download tracking was removed; kept for call-site compatibility */
  downloadItem?: unknown[];
  is4k?: boolean;
  /** @deprecated download tracking was removed */
  inProgress?: boolean;
  mediaUrl?: string;
  /** @deprecated download clients were removed */
  plexUrl?: string;
  /** @deprecated download clients were removed */
  serviceUrl?: string;
  tmdbId?: number;
  mediaType?: 'movie' | 'tv';
  title?: string | string[];
  statusLabelOverride?: string;
}

/**
 * Status pill for a media item. Availability now comes exclusively from the
 * Emby/Jellyfin library scan, so the badge only renders library states plus a
 * deep link into the media server.
 */
const StatusBadge = ({
  status,
  is4k = false,
  mediaUrl,
  plexUrl,
  tmdbId,
  mediaType,
  statusLabelOverride,
}: StatusBadgeProps) => {
  const intl = useIntl();
  const { hasPermission } = useUser();
  const settings = useSettings();

  let mediaLink: string | undefined;
  let mediaLinkDescription: string | undefined;

  if (
    mediaType &&
    (mediaUrl || plexUrl) &&
    hasPermission(
      is4k
        ? [
            Permission.REQUEST_4K,
            mediaType === 'movie'
              ? Permission.REQUEST_4K_MOVIE
              : Permission.REQUEST_4K_TV,
          ]
        : [
            Permission.REQUEST,
            mediaType === 'movie'
              ? Permission.REQUEST_MOVIE
              : Permission.REQUEST_TV,
          ],
      { type: 'or' }
    )
  ) {
    mediaLink = mediaUrl ?? plexUrl;
    mediaLinkDescription = intl.formatMessage(messages.playonplex, {
      mediaServerName:
        settings.currentSettings.mediaServerType === MediaServerType.EMBY
          ? ServerType.EMBY
          : ServerType.JELLYFIN,
    });
  } else if (hasPermission(Permission.MANAGE_REQUESTS) && mediaType && tmdbId) {
    mediaLink = `/${mediaType}/${tmdbId}?manage=1`;
    mediaLinkDescription = intl.formatMessage(messages.managemedia, {
      mediaType: intl.formatMessage(
        mediaType === 'movie' ? globalMessages.movie : globalMessages.tvshow
      ),
    });
  }

  const formatStatus = (message: typeof globalMessages.available) =>
    intl.formatMessage(is4k ? messages.status4k : messages.status, {
      status: intl.formatMessage(message),
    });

  switch (status) {
    case MediaStatus.AVAILABLE:
      return (
        <Tooltip content={mediaLinkDescription}>
          <Badge badgeType="success" href={mediaLink}>
            {formatStatus(globalMessages.available)}
          </Badge>
        </Tooltip>
      );

    case MediaStatus.PARTIALLY_AVAILABLE:
      return (
        <Tooltip content={mediaLinkDescription}>
          <Badge badgeType="success" href={mediaLink}>
            {formatStatus(globalMessages.partiallyavailable)}
          </Badge>
        </Tooltip>
      );

    case MediaStatus.PROCESSING:
      return (
        <Tooltip content={mediaLinkDescription}>
          <Badge badgeType="primary" href={mediaLink}>
            {formatStatus(globalMessages.processing)}
          </Badge>
        </Tooltip>
      );

    case MediaStatus.PENDING:
      return (
        <Tooltip content={mediaLinkDescription}>
          <Badge badgeType="warning" href={mediaLink}>
            {formatStatus(globalMessages.pending)}
          </Badge>
        </Tooltip>
      );

    case MediaStatus.DELETED:
      return (
        <Tooltip content={mediaLinkDescription}>
          <Badge badgeType="danger" href={mediaLink}>
            {formatStatus(globalMessages.deleted)}
          </Badge>
        </Tooltip>
      );

    default:
      return statusLabelOverride ? (
        <Badge badgeType="default">{statusLabelOverride}</Badge>
      ) : null;
  }
};

export default StatusBadge;
