import type { MoodId } from '@limy/design';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { View } from 'react-native';

import { Button } from '@/components/button';
import { Card } from '@/components/card';
import { Notice } from '@/components/notice';
import { Screen } from '@/components/screen';
import { Text } from '@/components/text';
import { useCouple } from '@/couple/couple-store';
import { useI18n } from '@/i18n';
import { spacing } from '@/theme';
import { useWidgets } from '@/widgets/widget-store';

const VALID_MOODS: readonly MoodId[] = ['great', 'good', 'okay', 'low', 'bad'];

/** Deep-link target for native iOS/Android Quick-Tap widget buttons (`limy://widget-action?mood=...&note=...`). */
export default function WidgetActionScreen() {
  const params = useLocalSearchParams<{ mood?: string; note?: string }>();
  const { t } = useI18n();
  const couple = useCouple();
  const { sendQuickAction } = useWidgets();

  const mood: MoodId = VALID_MOODS.includes(params.mood as MoodId)
    ? (params.mood as MoodId)
    : 'great';
  const note = (params.note ?? '').trim() || t('widgets.sample.quickNoteFallback');

  const [state, setState] = useState<'sending' | 'sent' | 'needsCouple' | 'error'>('sending');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const ranRef = useRef(false);

  useEffect(() => {
    if (couple.status === 'loading' || ranRef.current) return;
    ranRef.current = true;

    if (couple.status !== 'active' || !couple.partner) {
      setState('needsCouple');
      return;
    }

    sendQuickAction({ mood, note }).then(
      () => setState('sent'),
      (e) => {
        setErrorMsg(e instanceof Error ? e.message : t('common.genericError'));
        setState('error');
      },
    );
  }, [couple.status, couple.partner, mood, note, sendQuickAction, t]);

  return (
    <Screen title={t('widgets.action.title')}>
      <Card>
        {state === 'sending' ? (
          <Text color="textMuted" center>
            {t('widgets.action.sending')}
          </Text>
        ) : state === 'sent' ? (
          <View style={{ gap: spacing.md }}>
            <Notice tone="success">{t('widgets.action.sent', { note })}</Notice>
            <Button label={t('common.nav.home')} onPress={() => router.replace('/')} />
          </View>
        ) : state === 'needsCouple' ? (
          <View style={{ gap: spacing.md }}>
            <Notice>{t('widgets.studio.pairRequiredForQuickTap')}</Notice>
            <Button
              label={t('settings.profile.coupleTitle')}
              onPress={() => router.replace('/profile/couple')}
            />
          </View>
        ) : (
          <View style={{ gap: spacing.md }}>
            <Notice tone="error">{errorMsg ?? t('common.genericError')}</Notice>
            <Button label={t('common.nav.home')} variant="secondary" onPress={() => router.replace('/')} />
          </View>
        )}
      </Card>
    </Screen>
  );
}
