import type { CloudPlace } from '@/backup/cloud';
import { t } from '@/i18n';

import type { CloudState } from './cloudState';

const WARNINGS = {
  google: {
    accessLost: ['backup.banner.googleDisconnected', 'backup.value.googleReconnect'],
    full: ['backup.banner.googleFull', 'backup.value.googleFull'],
  },
  icloud: {
    accessLost: ['backup.banner.icloudOff', 'backup.value.icloudOff'],
    full: ['backup.banner.icloudFull', 'backup.value.icloudFull'],
  },
} as const;

export const placeName = (place: CloudPlace): string => t(`backup.place.${place}`);

/** For the banner on Settings → Backup. */
export function warningMessage(cloud: CloudState): string | null {
  const { place, warning } = cloud;
  if (warning === null) return null;
  if (warning === 'behind') return t('backup.banner.behind', { place: placeName(place) });
  return t(WARNINGS[place][warning][0]);
}

/** In place of the mode in Settings; null if there is nothing the owner has to do. */
export function warningValue({ place, warning }: CloudState): string | null {
  return warning === null || warning === 'behind' ? null : t(WARNINGS[place][warning][1]);
}

/** Who could read Not encrypted backups there. */
export const plainCloudBody = (place: CloudPlace): string =>
  t(place === 'google' ? 'backup.plainConfirm.bodyGoogle' : 'backup.plainConfirm.bodyIcloud');
