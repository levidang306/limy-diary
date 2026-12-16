import { router, type Href } from 'expo-router';
import { storageUsageSchema, type StorageUsage } from '@limy/contracts';
import { useEffect, useState } from 'react';
import { Platform, Pressable, StyleSheet, View } from 'react-native';

import { useAuth } from '@/auth/auth-context';
import { useBilling } from '@/billing/billing-store';
import { Button } from '@/components/button';
import { Card } from '@/components/card';
import { CoupleAvatar } from '@/components/couple-avatar';
import { Icon } from '@/components/icon';
import { LanguageSwitch } from '@/components/language-switch';
import { Notice } from '@/components/notice';
import { Screen } from '@/components/screen';
import { Text } from '@/components/text';
import { VerifyEmailBanner } from '@/components/verify-email-banner';
import { useI18n } from '@/i18n';
import { api } from '@/lib/api';
import { pickAvatarPhoto } from '@/lib/photos';
import { useRituals } from '@/rituals/rituals-store';
import { spacing, useTheme } from '@/theme';

const LABS_ENABLED = __DEV__ || process.env.EXPO_PUBLIC_ENABLE_LABS === '1';

function Row({ title, detail, href }: { title: string; detail: string; href?: Href }) {
  const { c } = useTheme();
  return (
    <Pressable
      disabled={!href}
      onPress={() => href && router.push(href)}
      accessibilityRole="button"
      style={({ pressed }) => [
        styles.row,
        { borderBottomColor: c.border },
        pressed && { opacity: 0.7 },
      ]}
    >
      <View style={{ flex: 1 }}>
        <Text variant="bodyStrong">{title}</Text>
        <Text variant="caption" color="textMuted">
          {detail}
        </Text>
      </View>
      {href ? <Icon name="chevronRight" size={16} color={c.textMuted} /> : null}
    </Pressable>
  );
}

export default function ProfileScreen() {
  const { user, signOut } = useAuth();
  const { t, locale } = useI18n();
  const rituals = useRituals();
  const billing = useBilling();
  const [signingOut, setSigningOut] = useState(false);
  const [avatarBusy, setAvatarBusy] = useState(false);
  const [avatarError, setAvatarError] = useState<string | null>(null);
  const [storage, setStorage] = useState<StorageUsage | null>(null);

  useEffect(() => {
    let cancelled = false;
    api.request('GET', '/v1/me/storage', { schema: storageUsageSchema }).then(
      (s) => !cancelled && setStorage(s),
      () => undefined,
    );
    return () => {
      cancelled = true;
    };
  }, []);

  if (!user) return null;

  const num = new Intl.NumberFormat(locale, { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  const mb = (b: number) =>
    b >= 1024 ** 3
      ? `${num.format(b / 1024 ** 3)} GB`
      : `${num.format(Math.max(0.1, b / 1024 ** 2))} MB`;

  async function changeAvatar() {
    setAvatarError(null);
    try {
      const picked = await pickAvatarPhoto();
      if (!picked) return;
      setAvatarBusy(true);
      await rituals.uploadMyAvatar(picked);
    } catch (e) {
      setAvatarError(e instanceof Error ? e.message : t('common.genericError'));
    } finally {
      setAvatarBusy(false);
    }
  }

  async function removeAvatar() {
    setAvatarError(null);
    setAvatarBusy(true);
    try {
      await rituals.removeMyAvatar();
    } catch (e) {
      setAvatarError(e instanceof Error ? e.message : t('common.genericError'));
    } finally {
      setAvatarBusy(false);
    }
  }

  return (
    <Screen title={t(Platform.OS === 'web' ? 'common.nav.settings' : 'common.nav.profile')}>
      <Card>
        <View style={styles.identityRow}>
          <CoupleAvatar name={user.displayName} avatar={rituals.myAvatar} size={64} />
          <View style={{ flex: 1, gap: 2 }}>
            <Text variant="heading">{user.displayName}</Text>
            <Text color="textMuted">{user.email}</Text>
            <Text variant="caption" color="textMuted">
              {t('rituals.avatar.hint')}
            </Text>
          </View>
        </View>
        {avatarError ? <Notice tone="error">{avatarError}</Notice> : null}
        <View style={styles.avatarActions}>
          <View style={{ flex: 1 }}>
            <Button
              label={
                avatarBusy
                  ? t('rituals.avatar.uploading')
                  : rituals.myAvatar
                    ? t('rituals.avatar.change')
                    : t('rituals.avatar.upload')
              }
              variant="secondary"
              loading={avatarBusy}
              onPress={changeAvatar}
            />
          </View>
          {rituals.myAvatar ? (
            <Button
              label={t('rituals.avatar.remove')}
              variant="secondary"
              disabled={avatarBusy}
              onPress={removeAvatar}
            />
          ) : null}
        </View>
      </Card>

      <VerifyEmailBanner />

      <Card style={{ paddingVertical: spacing.xs }}>
        <Row
          title={`${t('dating.billing.navTitle')} · ${t(`dating.billing.tiers.${billing.tier}.name` as const)}`}
          detail={t('dating.billing.navDetail')}
          href={'/profile/billing' as Href}
        />
        <Row
          title={t('rituals.space.title')}
          detail={t('rituals.space.subtitle')}
          href={'/space' as Href}
        />
        <Row
          title={t('settings.profile.exportTitle')}
          detail={t('settings.profile.exportDetail')}
          href="/profile/export"
        />
        <Row
          title={t('settings.profile.diaryLockTitle')}
          detail={t('settings.profile.diaryLockDetail')}
          href="/profile/diary-lock"
        />
        <Row
          title={t('settings.profile.coupleTitle')}
          detail={t('settings.profile.coupleDetail')}
          href="/profile/couple"
        />
        <Row
          title={t('settings.profile.widgetsTitle')}
          detail={t('settings.profile.widgetsDetail')}
          href={'/profile/widgets' as Href}
        />
        <Row
          title={t('settings.profile.storageTitle')}
          detail={
            storage
              ? t('settings.profile.storageDetail', {
                  used: mb(storage.usedBytes),
                  quota: mb(storage.quotaBytes),
                })
              : t('settings.profile.storageChecking')
          }
        />
      </Card>

      <Card>
        <Text variant="bodyStrong">{t('common.language.label')}</Text>
        <Text variant="caption" color="textMuted">
          {t('settings.profile.languageDetail')}
        </Text>
        <LanguageSwitch />
      </Card>

      <Card style={{ paddingVertical: spacing.xs }}>
        <Row
          title={t('settings.profile.signInMethodsTitle')}
          detail={user.authProviders
            .map((p) => t(`settings.profile.providers.${p}` as const))
            .join(' · ')}
        />
        <Row
          title={t('settings.profile.devicesTitle')}
          detail={t('settings.profile.devicesDetail')}
          href="/profile/devices"
        />
        {user.hasPassword ? (
          <Row
            title={t('settings.profile.passwordTitle')}
            detail={t('settings.profile.passwordDetail')}
            href="/profile/password"
          />
        ) : null}
        <Row
          title={t('settings.profile.deleteTitle')}
          detail={t('settings.profile.deleteDetail')}
          href="/profile/delete-account"
        />
        <Row
          title={t('settings.profile.reportTitle')}
          detail={t('settings.profile.reportDetail')}
          href="/profile/report"
        />
      </Card>

      <Card style={{ paddingVertical: spacing.xs }}>
        <Row
          title={t('settings.profile.privacyTitle')}
          detail={t('settings.profile.privacyDetail')}
          href="/privacy"
        />
        <Row
          title={t('settings.profile.termsTitle')}
          detail={t('settings.profile.termsDetail')}
          href="/terms"
        />
      </Card>

      {LABS_ENABLED ? (
        <Card muted style={{ paddingVertical: spacing.xs }}>
          <Row
            title={t('settings.profile.labTitle')}
            detail={t('settings.profile.labDetail')}
            href="/lab/crypto"
          />
        </Card>
      ) : null}

      <Button
        label={t('settings.profile.signOut')}
        variant="secondary"
        loading={signingOut}
        onPress={async () => {
          setSigningOut(true);
          await signOut();
        }}
      />
      <Text variant="caption" color="textMuted" center>
        {t('settings.profile.footer', { version: '0.1.0' })}
      </Text>
    </Screen>
  );
}

const styles = StyleSheet.create({
  identityRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  avatarActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: spacing.md,
    borderBottomWidth: StyleSheet.hairlineWidth,
    gap: spacing.md,
  },
});
