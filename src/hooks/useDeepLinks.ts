interface useDeepLinksProps {
  mediaUrl?: string;
  mediaUrl4k?: string;
}

/**
 * Plex had iOS-specific deep links. With Plex removed there is a single web
 * link per media server item, so this hook is now a thin passthrough.
 */
const useDeepLinks = ({ mediaUrl, mediaUrl4k }: useDeepLinksProps) => {
  return { mediaUrl, mediaUrl4k };
};

export default useDeepLinks;
