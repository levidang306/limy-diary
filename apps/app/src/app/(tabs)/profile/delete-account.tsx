import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { useAuth } from '@/auth/auth-context';
import { Button } from '@/components/button';
import { Card } from '@/components/card';
import { Notice } from '@/components/notice';
import { Screen } from '@/components/screen';
import { Text } from '@/components/text';
import { TextField } from '@/components/text-field';
import { useCouple } from '@/couple/couple-store';
import { useI18n } from '@/i18n';
import { api, ApiError } from '@/lib/api';
import { spacing } from '@/theme';

/** Kept in English in every language, like the couple space's LEAVE: easy to type anywhere. */
const CONFIRM_WORD = 'DELETE';

/** Settings → Delete account (GDPR erasure). Immediate and permanent; the password is the re-auth. */
export default function DeleteAccountScreen() {
  const { user, signOut } = useAuth();
  const { t } = useI18n();
  const couple = useCouple();
  const partner = couple.status === 'active' ? couple.partner : null;
  const [password, setPassword] = useState('');
  const [typed, setTyped] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  if (!user) return null;

  const ready =
    typed.trim().toUpperCase() === CONFIRM_WORD && (!user.hasPassword || password.length > 0);

  async function remove() {
    setBusy(true);
    setError(null);
    try {
      await api.request('DELETE', '/v1/me', { body: user!.hasPassword ? { password } : {} });
      await signOut();
      router.replace('/sign-in?deleted=1');
    } catch (e) {
      setBusy(false);
      setError(
        e instanceof ApiError && e.code === 'INVALID_CREDENTIALS'
          ? t('settings.deleteAccount.wrongPassword')
          : e instanceof ApiError && e.code === 'REAUTH_REQUIRED'
            ? t('settings.deleteAccount.reauth')
            : e instanceof ApiError
              ? e.message
              : t('common.genericError'),
      );
    }
  }

  return (
    <Screen
      title={t('settings.deleteAccount.title')}
      subtitle={t('settings.deleteAccount.subtitle')}
    >
      <Card>
        <Text variant="bodyStrong">{t('settings.deleteAccount.removes')}</Text>
        <View style={{ gap: spacing.xs }}>
          <Text>{t('settings.deleteAccount.itemDiary')}</Text>
          <Text>
            {partner
              ? t('settings.deleteAccount.itemSharedWith', { name: partner.displayName })
              : t('settings.deleteAccount.itemShared')}
          </Text>
          <Text>{t('settings.deleteAccount.itemAccount')}</Text>
        </View>
        {partner ? (
          <Text color="textMuted">
            {t('settings.deleteAccount.partnerKeeps', { name: partner.displayName })}
          </Text>
        ) : null}
        <Text color="textMuted">{t('settings.deleteAccount.noWayBack')}</Text>
      </Card>
      <Pressable onPress={() => router.push('/profile/export')} accessibilityRole="link">
        <Text color="primary">{t('settings.deleteAccount.exportFirst')}</Text>
      </Pressable>
      {user.hasPassword ? (
        <TextField
          label={t('settings.deleteAccount.password')}
          value={password}
          onChangeText={setPassword}
          secure
          autoComplete="current-password"
          textContentType="password"
        />
      ) : null}
      <TextField
        label={t('settings.typeToConfirm', { word: CONFIRM_WORD })}
        value={typed}
        onChangeText={setTyped}
        autoCapitalize="characters"
        autoCorrect={false}
      />
      {error ? <Notice tone="error">{error}</Notice> : null}
      <Button
        label={t('settings.deleteAccount.button')}
        variant="danger"
        onPress={remove}
        disabled={!ready}
        loading={busy}
      />
      <Button
        label={t('settings.deleteAccount.keep')}
        variant="secondary"
        onPress={() => router.back()}
      />
    </Screen>
  );
}
