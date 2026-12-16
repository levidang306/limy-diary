import type { MoodId } from '@limy/design';
import { router } from 'expo-router';
import { useState } from 'react';
import { Modal, Pressable, StyleSheet, TextInput, View } from 'react-native';

import { useAuth } from '@/auth/auth-context';
import { useCouple } from '@/couple/couple-store';
import { useI18n } from '@/i18n';
import { useRituals } from '@/rituals/rituals-store';
import { fonts, radii, spacing, useTheme } from '@/theme';

import { Button } from './button';
import { Card } from './card';
import { Icon } from './icon';
import { moodEmoji, MoodPicker } from './mood-picker';
import { Notice } from './notice';
import { Text } from './text';

/**
 * Home Quick-Touch Bar (Check in mood + local clock, Send Love Note, Write Memory)
 * plus the latest Love Note keepsake card when paired.
 */
export function QuickTouchBar() {
  const { c } = useTheme();
  const { t } = useI18n();
  const { user } = useAuth();
  const couple = useCouple();
  const rituals = useRituals();

  const [moodOpen, setMoodOpen] = useState(false);
  const [noteOpen, setNoteOpen] = useState(false);
  const [selectedMood, setSelectedMood] = useState<MoodId | undefined>(
    rituals.myPulse?.payload?.mood,
  );
  const [pulseNote, setPulseNote] = useState(rituals.myPulse?.payload?.note ?? '');
  const [noteText, setNoteText] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const paired = couple.status === 'active' && !!couple.partner;
  const latestNote = rituals.loveNotes[0] ?? null;

  function openMoodSheet() {
    setSelectedMood(rituals.myPulse?.payload?.mood ?? 'good');
    setPulseNote(rituals.myPulse?.payload?.note ?? '');
    setErr(null);
    setMoodOpen(true);
  }

  function openNoteSheet() {
    setNoteText('');
    setErr(null);
    setNoteOpen(true);
  }

  async function savePulse() {
    if (!selectedMood) return;
    setBusy(true);
    setErr(null);
    try {
      await rituals.updateMyPulse({
        v: 1,
        mood: selectedMood,
        ...(pulseNote.trim() ? { note: pulseNote.trim() } : {}),
      });
      setMoodOpen(false);
    } catch (e) {
      setErr(e instanceof Error ? e.message : t('common.genericError'));
    } finally {
      setBusy(false);
    }
  }

  async function submitLoveNote() {
    const trimmed = noteText.trim();
    if (!trimmed) return;
    setBusy(true);
    setErr(null);
    try {
      await rituals.sendLoveNote({
        v: 1,
        text: trimmed,
        ...(rituals.myPulse?.payload?.mood ? { mood: rituals.myPulse.payload.mood } : {}),
      });
      setNoteText('');
      setNoteOpen(false);
    } catch (e) {
      setErr(e instanceof Error ? e.message : t('common.genericError'));
    } finally {
      setBusy(false);
    }
  }

  return (
    <View style={styles.wrap}>
      <View style={styles.actionRow}>
        {paired ? (
          <>
            <Pressable
              onPress={openMoodSheet}
              accessibilityRole="button"
              style={({ pressed }) => [
                styles.actionTile,
                { backgroundColor: c.surface, borderColor: c.border },
                pressed && { opacity: 0.8 },
              ]}
            >
              {rituals.myPulse?.payload?.mood ? (
                <Text style={{ fontSize: 18, lineHeight: 22 }}>
                  {moodEmoji(rituals.myPulse.payload.mood)}
                </Text>
              ) : (
                <Icon name="clock" size={18} color={c.primary} />
              )}
              <Text variant="bodyStrong" numberOfLines={1}>
                {t('rituals.pulse.updateCta')}
              </Text>
            </Pressable>

            <Pressable
              onPress={openNoteSheet}
              accessibilityRole="button"
              style={({ pressed }) => [
                styles.actionTile,
                { backgroundColor: c.surface, borderColor: c.border },
                pressed && { opacity: 0.8 },
              ]}
            >
              <Icon name="mail" size={18} color={c.primary} />
              <Text variant="bodyStrong" numberOfLines={1}>
                {t('rituals.loveNotes.sendCta')}
              </Text>
            </Pressable>
          </>
        ) : null}

        <Pressable
          onPress={() => router.push('/diary/write')}
          accessibilityRole="button"
          style={({ pressed }) => [
            styles.actionTile,
            { backgroundColor: c.primary, borderColor: c.primary },
            pressed && { opacity: 0.85 },
          ]}
        >
          <Icon name="edit" size={18} color={c.textInverse} />
          <Text variant="bodyStrong" style={{ color: c.textInverse }} numberOfLines={1}>
            {t('common.nav.write')}
          </Text>
        </Pressable>
      </View>

      {paired && latestNote?.payload ? (
        <Card>
          <View style={styles.noteHeader}>
            <View style={styles.noteTitleRow}>
              <Icon name="heartFilled" size={15} color={c.primary} />
              <Text variant="label" color="primary" upper>
                {latestNote.authorId === user?.id
                  ? t('rituals.loveNotes.sentByYou')
                  : t('rituals.loveNotes.from', {
                      name: couple.partner?.displayName ?? t('common.people.yourPartner'),
                    })}
              </Text>
              {latestNote.authorId !== user?.id && !latestNote.seenAt ? (
                <Text variant="label" color="primary">
                  · {t('rituals.loveNotes.unreadBadge')}
                </Text>
              ) : latestNote.seenAt ? (
                <Text variant="label" color="textMuted">
                  · {t('rituals.loveNotes.seen')}
                </Text>
              ) : null}
            </View>
            <Pressable
              onPress={openNoteSheet}
              accessibilityRole="button"
              hitSlop={8}
              style={({ pressed }) => [pressed && { opacity: 0.65 }]}
            >
              <Text variant="caption" color="primary">
                {t('rituals.loveNotes.sendCta')}
              </Text>
            </Pressable>
          </View>
          <Text style={[styles.noteBody, { fontFamily: fonts.serif, color: c.text }]}>
            “{latestNote.payload.text}”
          </Text>
          {latestNote.authorId !== user?.id && !latestNote.seenAt ? (
            <View style={{ alignItems: 'flex-start', marginTop: spacing.xs }}>
              <Pressable
                onPress={() => rituals.markLoveNoteSeen(latestNote.id)}
                accessibilityRole="button"
                style={({ pressed }) => [
                  styles.seenBtn,
                  { borderColor: c.border, backgroundColor: c.surfaceMuted },
                  pressed && { opacity: 0.7 },
                ]}
              >
                <Icon name="check" size={14} color={c.primary} />
                <Text variant="caption" color="primary">
                  {t('rituals.loveNotes.markSeen')}
                </Text>
              </Pressable>
            </View>
          ) : null}
        </Card>
      ) : null}

      {/* Mood & Timezone Pulse Modal */}
      <Modal visible={moodOpen} transparent animationType="fade" onRequestClose={() => setMoodOpen(false)}>
        <Pressable style={styles.backdrop} onPress={() => setMoodOpen(false)}>
          <Pressable
            style={[styles.sheet, { backgroundColor: c.surface, borderColor: c.border }]}
            onPress={(e) => e.stopPropagation()}
          >
            <View style={styles.sheetHead}>
              <Text variant="heading">{t('rituals.pulse.title')}</Text>
              <Pressable onPress={() => setMoodOpen(false)} hitSlop={10}>
                <Icon name="close" size={20} color={c.textMuted} />
              </Pressable>
            </View>
            <MoodPicker value={selectedMood} onChange={setSelectedMood} />
            <TextInput
              value={pulseNote}
              onChangeText={setPulseNote}
              placeholder={t('rituals.pulse.notePlaceholder')}
              placeholderTextColor={c.textMuted}
              maxLength={140}
              style={[
                styles.input,
                { borderColor: c.border, backgroundColor: c.background, color: c.text },
              ]}
            />
            {err ? <Notice tone="error">{err}</Notice> : null}
            <Button
              label={t('rituals.pulse.save')}
              loading={busy}
              disabled={!selectedMood}
              onPress={savePulse}
            />
          </Pressable>
        </Pressable>
      </Modal>

      {/* Quick Love Note Modal */}
      <Modal visible={noteOpen} transparent animationType="fade" onRequestClose={() => setNoteOpen(false)}>
        <Pressable style={styles.backdrop} onPress={() => setNoteOpen(false)}>
          <Pressable
            style={[styles.sheet, { backgroundColor: c.surface, borderColor: c.border }]}
            onPress={(e) => e.stopPropagation()}
          >
            <View style={styles.sheetHead}>
              <Text variant="heading">{t('rituals.loveNotes.composeTitle')}</Text>
              <Pressable onPress={() => setNoteOpen(false)} hitSlop={10}>
                <Icon name="close" size={20} color={c.textMuted} />
              </Pressable>
            </View>
            <TextInput
              value={noteText}
              onChangeText={setNoteText}
              placeholder={t('rituals.loveNotes.placeholder')}
              placeholderTextColor={c.textMuted}
              multiline
              maxLength={600}
              style={[
                styles.input,
                styles.multiline,
                { borderColor: c.border, backgroundColor: c.background, color: c.text },
              ]}
            />
            {err ? <Notice tone="error">{err}</Notice> : null}
            <Button
              label={t('rituals.loveNotes.send')}
              loading={busy}
              disabled={!noteText.trim()}
              onPress={submitLoveNote}
            />
          </Pressable>
        </Pressable>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: spacing.md },
  actionRow: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  actionTile: {
    flex: 1,
    minHeight: 46,
    borderRadius: radii.md,
    borderWidth: StyleSheet.hairlineWidth,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs + 2,
    paddingHorizontal: spacing.md,
  },
  noteHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  noteTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  noteBody: {
    fontSize: 17,
    lineHeight: 25,
    fontStyle: 'italic',
  },
  seenBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs + 2,
    borderRadius: radii.pill,
    borderWidth: StyleSheet.hairlineWidth,
  },
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(20,16,15,0.45)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.lg,
  },
  sheet: {
    width: '100%',
    maxWidth: 460,
    borderRadius: radii.lg,
    borderWidth: StyleSheet.hairlineWidth,
    padding: spacing.xl,
    gap: spacing.md,
  },
  sheetHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  input: {
    borderWidth: 1,
    borderRadius: radii.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm + 2,
    fontFamily: fonts.sans,
    fontSize: 15,
  },
  multiline: {
    minHeight: 100,
    textAlignVertical: 'top',
  },
});
