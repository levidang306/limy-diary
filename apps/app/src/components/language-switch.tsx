import { LOCALES, useI18n } from '@/i18n';

import { Segmented } from './segmented';

/** English / Tiếng Việt. Saved to the account when signed in, and on this device. */
export function LanguageSwitch() {
  const { t, locale, setLocale } = useI18n();
  return (
    <Segmented
      options={LOCALES.map((l) => ({ value: l, label: t(`common.language.${l}`) }))}
      value={locale}
      onChange={(l) => void setLocale(l)}
    />
  );
}
