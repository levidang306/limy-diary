import type { EntryMedia } from '@limy/contracts';
import { Image } from 'expo-image';
import { useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, View, type ViewStyle } from 'react-native';

import { useI18n } from '@/i18n';
import { getCrypto } from '@/lib/crypto';
import { loadPhotoUri } from '@/lib/photos';
import { radii, useTheme } from '@/theme';

import { Text } from './text';

/** Downloads a photo's ciphertext, decrypts it on the device and shows it. */
export function EncryptedImage({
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
        <Image
          source={{ uri }}
          style={StyleSheet.absoluteFill}
          contentFit={contentFit}
          accessibilityLabel={accessibilityLabel ?? t('diary.photos.label')}
          transition={150}
        />
      ) : failed || !dek ? (
        <Text variant="caption" color="textMuted">
          🔒
        </Text>
      ) : (
        <ActivityIndicator color={c.textMuted} />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  box: {
    overflow: 'hidden',
    borderRadius: radii.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
