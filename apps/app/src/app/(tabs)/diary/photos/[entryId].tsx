import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { EncryptedImage } from '@/components/photo-thumb';
import { Text } from '@/components/text';
import { useDiary } from '@/diary/diary-store';
import { useI18n } from '@/i18n';
import { spacing } from '@/theme';

/** Full-screen photo viewer: decrypts the full-size image on the device. */
export default function PhotoViewer() {
  const { entryId, i } = useLocalSearchParams<{ entryId: string; i?: string }>();
  const { t } = useI18n();
  const diary = useDiary();
  const entry = diary.get(entryId);
  const [index, setIndex] = useState(Math.max(0, Number(i ?? 0) || 0));
  const close = () =>
    router.canGoBack() ? router.back() : router.replace(`/diary/entry/${entryId}`);

  const photos = (entry?.media ?? []).filter((m) => m.kind !== 'AUDIO');
  if (!entry || photos.length === 0) {
    return (
      <SafeAreaView style={styles.root}>
        <Pressable onPress={close} accessibilityRole="button" style={styles.close}>
          <Text style={styles.light}>{t('common.actions.close')}</Text>
        </Pressable>
      </SafeAreaView>
    );
  }
  const media = photos[Math.min(index, photos.length - 1)]!;
  const caption = entry.payload?.media?.find((m) => m.id === media.id)?.caption;

  return (
    <SafeAreaView style={styles.root}>
      <View style={styles.bar}>
        <Text style={styles.light}>
          {index + 1} / {photos.length}
        </Text>
        <Pressable onPress={close} accessibilityRole="button" hitSlop={12}>
          <Text variant="bodyStrong" style={styles.light}>
            {t('common.actions.close')}
          </Text>
        </Pressable>
      </View>
      <View style={{ flex: 1 }}>
        <EncryptedImage
          key={media.id}
          dek={entry.dek}
          media={media}
          variant="photo"
          contentFit="contain"
          style={{ ...FILL, backgroundColor: 'transparent', borderRadius: 0 }}
        />
      </View>
      {caption ? (
        <Text style={[styles.light, { textAlign: 'center', padding: spacing.md }]}>{caption}</Text>
      ) : null}
      <View style={styles.bar}>
        <Pressable
          disabled={index === 0}
          onPress={() => setIndex(index - 1)}
          accessibilityRole="button"
          accessibilityLabel={t('diary.photos.previous')}
          hitSlop={12}
        >
          <Text variant="title" style={[styles.light, index === 0 && { opacity: 0.3 }]}>
            ‹
          </Text>
        </Pressable>
        <Pressable
          disabled={index >= photos.length - 1}
          onPress={() => setIndex(index + 1)}
          accessibilityRole="button"
          accessibilityLabel={t('diary.photos.next')}
          hitSlop={12}
        >
          <Text
            variant="title"
            style={[styles.light, index >= photos.length - 1 && { opacity: 0.3 }]}
          >
            ›
          </Text>
        </Pressable>
      </View>
    </SafeAreaView>
  );
}

/** Absolute fill (StyleSheet.absoluteFillObject was removed in RN 0.88). */
const FILL = { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 } as const;

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#14100F' },
  bar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: spacing.lg,
  },
  close: { padding: spacing.lg },
  light: { color: '#F5ECE6' },
});
