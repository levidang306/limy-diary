import { Pressable, StyleSheet, View } from 'react-native';

import type { DiaryEntry } from '@/diary/diary-store';
import { radii, shadows, spacing, useTheme } from '@/theme';

import { Icon } from './icon';
import { moodEmoji } from './mood-picker';
import { EncryptedImage } from './photo-thumb';
import { Text } from './text';

/** Up to four photos from the period's cover entries (first photo of each, then the rest). */
function pickPhotos(covers: DiaryEntry[]) {
  const out: { entry: DiaryEntry; media: DiaryEntry['media'][number] }[] = [];
  for (let round = 0; out.length < 4 && round < 10; round++) {
    let added = false;
    for (const e of covers) {
      const photosOnly = e.media.filter((m) => m.kind !== 'AUDIO');
      const m = photosOnly[round];
      if (m && out.length < 4) {
        out.push({ entry: e, media: m });
        added = true;
      }
    }
    if (!added) break;
  }
  return out;
}

/** A polaroid-style tile for a month or year: photo collage, label, counts. */
export function CollageTile({
  label,
  detail,
  covers,
  onPress,
  accessibilityLabel,
}: {
  label: string;
  detail: string;
  covers: DiaryEntry[];
  onPress: () => void;
  accessibilityLabel: string;
}) {
  const { c } = useTheme();
  const photos = pickPhotos(covers);
  const moods = [...new Set(covers.map((e) => moodEmoji(e.payload?.mood)).filter(Boolean))];
  const n = photos.length;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      style={({ pressed }) => [
        styles.card,
        shadows.card,
        { backgroundColor: c.surface, borderColor: c.border, opacity: pressed ? 0.85 : 1 },
      ]}
    >
      <View style={[styles.frame, { backgroundColor: c.surfaceMuted }]}>
        {n === 0 ? (
          <View style={styles.placeholder}>
            {moods.length ? (
              <Text style={{ fontSize: 28, lineHeight: 34 }}>{moods.slice(0, 3).join(' ')}</Text>
            ) : (
              <Icon name="book" size={28} color={c.textMuted} />
            )}
          </View>
        ) : (
          <View style={styles.grid}>
            {photos.map((p, i) => (
              <View
                key={p.media.id}
                style={[
                  styles.cell,
                  n === 1 && styles.full,
                  n === 2 && styles.half,
                  n === 3 && (i === 0 ? styles.half : styles.quarter),
                  n === 4 && styles.quarter,
                ]}
              >
                <EncryptedImage dek={p.entry.dek} media={p.media} style={StyleSheet.absoluteFill} />
              </View>
            ))}
          </View>
        )}
      </View>
      <View style={styles.caption}>
        <Text variant="bodyStrong" numberOfLines={1}>
          {label}
        </Text>
        <Text variant="caption" color="textMuted" numberOfLines={1}>
          {detail}
        </Text>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: { flex: 1, borderWidth: 1, borderRadius: radii.lg, padding: spacing.sm, gap: spacing.sm },
  frame: { aspectRatio: 1, borderRadius: radii.md, overflow: 'hidden' },
  placeholder: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  grid: { flex: 1, flexDirection: 'column', flexWrap: 'wrap', gap: 2 },
  cell: { overflow: 'hidden' },
  full: { width: '100%', height: '100%' },
  half: { width: '49.2%', height: '100%' },
  quarter: { width: '49.2%', height: '49.2%' },
  caption: { paddingHorizontal: spacing.xs, paddingBottom: spacing.xs, gap: 2 },
});
