import { useFocusEffect } from 'expo-router';
import { useCallback } from 'react';
import { Platform } from 'react-native';

import { useI18n } from '@/i18n';

/**
 * Web: the browser tab says which page this is ("Memories · Limy"), the first thing a screen reader
 * announces after navigating (WCAG 2.4.2). Set on focus, since stacks keep earlier pages mounted.
 */
export function useDocumentTitle(title?: string) {
  const { t } = useI18n();
  const app = t('common.appName');
  useFocusEffect(
    useCallback(() => {
      if (Platform.OS !== 'web' || typeof document === 'undefined') return;
      document.title = title && title !== app ? `${title} · ${app}` : app;
    }, [title, app]),
  );
}
