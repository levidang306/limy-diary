import { usePublicConfig } from '@/lib/public-config';

import { Notice } from './notice';

/** The team's notice from the admin dashboard (e.g. planned maintenance), if any. */
export function MaintenanceNotice() {
  const { maintenanceMessage } = usePublicConfig();
  return maintenanceMessage ? <Notice>{`📣 ${maintenanceMessage}`}</Notice> : null;
}
