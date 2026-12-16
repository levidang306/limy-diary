import type { EntryMedia } from '@limy/contracts';
import { Image } from 'expo-image';
import { memo, useEffect, useState } from 'react';
import { StyleSheet, View, type ViewStyle } from 'react-native';

import { useI18n } from '@/i18n';
import { getCrypto } from '@/lib/crypto';
import { loadPhotoUri } from '@/lib/photos';
import { radii, useTheme } from '@/theme';

import { Icon } from './icon';

const ExpoImage = Image as unknown as React.ComponentType<{
  source: { uri: string };
  style?: unknown;
  contentFit?: 'cover' | 'contain';
  accessibilityLabel?: string;
  transition?: number;
}>;

/** Downloads a photo's ciphertext, decrypts it on the device and shows it. Memoized for smooth lists. */
export const EncryptedImage = memo(function EncryptedImage({
  dek,
  media,
  variant = 'thumb',
  style,
  contentFit = 'cover',
  accessibilityLabel,
}: {
  dek: Uint8Array | null;
  media: Pick<EntryMedia, 'id' | 'url' | 'thumbUrl'>;
  variant?: 'thumb' | 'photo';
  style?: ViewStyle;
  contentFit?: 'cover' | 'contain';
  accessibilityLabel?: string;
}) {
  const { c } = useTheme();
  const { t } = useI18n();
  const [uri, setUri] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!dek) return;
    let cancelled = false;
    getCrypto()
      .then((crypto) =>
        loadPhotoUri(
          crypto,
          dek,
          media.id,
          variant === 'thumb' ? media.thumbUrl : media.url,
          variant,
        ),
      )
      .then(
        (u) => !cancelled && setUri(u),
        () => !cancelled && setFailed(true),
      );
    return () => {
      cancelled = true;
    };
  }, [dek, media.id, media.url, media.thumbUrl, variant]);

  return (
    <View style={[styles.box, { backgroundColor: c.surfaceMuted }, style]}>
      {uri ? (
        <ExpoImage
          source={{ uri }}
          style={StyleSheet.absoluteFill}
          contentFit={contentFit}
          accessibilityLabel={accessibilityLabel ?? t('diary.photos.label')}
          transition={160}
        />
      ) : failed || !dek ? (
        <Icon name="lock" size={16} color={c.textMuted} />
      ) : null}
    </View>
  );
});

const styles = StyleSheet.create({
  box: {
    overflow: 'hidden',
    borderRadius: radii.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
