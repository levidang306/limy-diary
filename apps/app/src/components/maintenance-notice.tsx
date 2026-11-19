import { useI18n } from '@/i18n';
import { usePublicConfig } from '@/lib/public-config';

import { Notice } from './notice';

/** The team's notice from the admin dashboard (e.g. planned maintenance), if any. */
export function MaintenanceNotice() {
  const { maintenanceMessage } = usePublicConfig();
  const { t } = useI18n();
  return maintenanceMessage ? (
    <Notice>{t('common.maintenance', { message: maintenanceMessage })}</Notice>
  ) : null;
}
