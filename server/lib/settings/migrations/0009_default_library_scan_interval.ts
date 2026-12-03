import type { AllSettings } from '@server/lib/settings';

const PREVIOUS_DEFAULT_SCHEDULE = '0 */5 * * * *';
const NEW_DEFAULT_SCHEDULE = '0 */30 * * * *';

/**
 * The incremental Emby/Jellyfin library scan now defaults to every 30 minutes
 * instead of every 5 minutes. Only instances that still use the previous
 * default are touched, so custom schedules configured by admins are preserved.
 */
const migrateLibraryScanInterval = (settings: AllSettings): AllSettings => {
  if (
    Array.isArray(settings.migrations) &&
    settings.migrations.includes('0009_default_library_scan_interval')
  ) {
    return settings;
  }

  if (
    settings.jobs?.['jellyfin-recently-added-scan']?.schedule ===
    PREVIOUS_DEFAULT_SCHEDULE
  ) {
    settings.jobs['jellyfin-recently-added-scan'].schedule =
      NEW_DEFAULT_SCHEDULE;
  }

  if (!Array.isArray(settings.migrations)) {
    settings.migrations = [];
  }
  settings.migrations.push('0009_default_library_scan_interval');

  return settings;
};

export default migrateLibraryScanInterval;
