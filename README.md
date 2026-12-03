<p align="center">
<img src="./public/logo_full.svg" alt="Seerr" style="margin: 20px 0;">
</p>
<p align="center">
<img src="https://github.com/seerr-team/seerr/actions/workflows/release.yml/badge.svg" alt="Seerr Release" />
<img src="https://github.com/seerr-team/seerr/actions/workflows/ci.yml/badge.svg" alt="Seerr CI">
<a href="https://scorecard.dev/viewer/?uri=github.com/seerr-team/seerr"><img src="https://img.shields.io/ossf-scorecard/github.com/seerr-team/seerr?label=openssf" alt="OpenSSF Scorecard"></a>
</p>
<p align="center">
<a href="https://discord.gg/seerr"><img src="https://img.shields.io/discord/783137440809746482" alt="Discord"></a>
<a href="https://translate.seerr.dev/engage/seerr/"><img src="https://translate.seerr.dev/widget/seerr/svg-badge.svg" alt="Translation status" /></a>
<a href="https://github.com/seerr-team/seerr/blob/develop/LICENSE"><img src="https://img.shields.io/github/license/seerr-team/seerr" alt="GitHub"></a>

**Seerr Requests** is a media **browsing + request portal** built on top of Seerr. Users browse and search movies and series from TMDB, submit a request, and the admin adds the media to the library **outside of the app**. The system watches the [Jellyfin](https://jellyfin.org) / [Emby](https://emby.media/) library and flips the request to "available" automatically once the item shows up.

This deployment deliberately contains **no downloader or indexer integration**: Radarr, Sonarr, download tracking, Plex, Issues, Blocklist and Override Rules have been removed.

## Current Features

- Full Jellyfin/Emby integration including authentication with user import & management (media server admins become app admins).
- Support for **PostgreSQL** and **SQLite** databases.
- Supports Movies, Shows and Mixed Libraries.
- TMDB-powered discovery, search, and movie/series/season/episode details.
- Customizable request system: users request individual seasons or whole movies/series in a friendly, easy-to-use interface.
- Three-step request lifecycle: **Pending → Approved → Available**.
  - `Pending`: waiting for an admin to accept the request.
  - `Approved`: the admin accepted it and is handling it offline.
  - `Available`: the Emby/Jellyfin library scan found the item by TMDB/IMDb/TVDB id - no admin action required.
- Library watcher: incremental scan every 30 minutes plus a daily full reconciliation; media removed from the library is demoted automatically.
- Admin operation log with per-action filtering (`/settings/audit`).
- Granular permission system.
- Support for various notification agents (email, Discord, Telegram, web push, webhooks, ...).
- Mobile-friendly, responsive design.

## Getting Started

Check out our documentation for instructions on how to install and run Seerr:

https://docs.seerr.dev/getting-started/

## Local Development

```bash
pnpm install
pnpm dev
```

The app listens on `http://localhost:5055`. On first launch the setup wizard asks for:

1. The Emby/Jellyfin server URL and an API key (Dashboard → API Keys). Server admins become app admins.
2. A TMDB API key (Settings → General) for all browsing/search metadata.
3. Optional notification agents (Settings → Notifications).

### Container image

Images are built and published **only** for tagged releases (`v*` tags), never from
branch pushes:

```bash
docker pull ghcr.io/zian-yan/seerr:latest      # latest stable release
docker pull ghcr.io/zian-yan/seerr:v1.0.0      # pinned release
```

Both compose files already reference the published image (no local build):

```bash
docker compose up -d                            # SQLite, state in the seerr-config volume
docker compose -f compose.postgres.yaml up -d   # PostgreSQL
```

The container runs as uid/gid `1000`. If you prefer a bind mount over the named
volume, make the host directory writable by that user first:

```bash
mkdir -p ./config && sudo chown -R 1000:1000 ./config
```

If a volume was created by an image that did not ship `/app/config` (for example
`error: EACCES: permission denied, mkdir '/app/config/logs'`), fix the ownership
once and restart:

```bash
docker compose down
VOL="$(docker volume ls --format '{{.Name}}' | grep seerr-config | head -n1)"
docker run --rm -u 0 -v "$VOL":/app/config alpine:3 \
  sh -c 'mkdir -p /app/config/logs /app/config/db && chown -R 1000:1000 /app/config'
docker compose up -d
```

Nothing is pushed to Docker Hub and pulling needs no registry credentials.

### How "available" is determined

1. A user submits a request → `Pending`.
2. An admin approves it → `Approved` (media is marked as processing).
3. The scheduled job `Library Recently Added Scan` polls Emby/Jellyfin every 30 minutes
   (configurable under Settings → Jobs & Cache). Items are matched by TMDB id, falling
   back to IMDb/TVDB ids, and the matching request becomes `Available` automatically.
4. `Library Full Scan` runs once a day as a safety net, and `Media Availability Sync`
   demotes titles that disappeared from the library.

No manual step is needed to mark something as available - adding the file to the media
server is enough.

## Preview

<img src="./public/preview.jpg" alt="Seerr application preview" />

## Migrating from Overseerr/Jellyseerr to Seerr

Read our [release announcement](https://docs.seerr.dev/blog/seerr-release) to learn what Seerr means for Jellyseerr and Overseerr users.

Please follow our [migration guide](https://docs.seerr.dev/migration-guide) for detailed instructions on migrating from Overseerr or Jellyseerr.

## Support

- Check out the [Seerr Documentation](https://docs.seerr.dev) before asking for help. Your question might already be in the docs!
- You can get support on [Discord](https://discord.gg/seerr).
- You can ask questions in the Help category of our [GitHub Discussions](/../../discussions).
- Bug reports and feature requests can be submitted via [GitHub Issues](/../../issues).

## API Documentation

You can access the API documentation from your local Seerr install at http://localhost:5055/api-docs

## Community

You can ask questions, share ideas, and more in [GitHub Discussions](/../../discussions).

If you would like to chat with other members of our growing community, [join the Seerr Discord server](https://discord.gg/seerr)!

Our [Code of Conduct](./CODE_OF_CONDUCT.md) applies to all Seerr community channels.

## Contributing

You can help improve Seerr too! Check out our [Contribution Guide](./CONTRIBUTING.md) to get started.

## Contributors ✨

[![Contributors](https://opencollective.com/seerr/contributors.svg?width=890)](https://opencollective.com/seerr/#backers)

[![Become a Backer](https://opencollective.com/seerr/backers.svg)](https://opencollective.com/seerr/#backers)
[![Become a Sponsor](https://opencollective.com/seerr/sponsors.svg)](https://opencollective.com/seerr/#sponsors)
