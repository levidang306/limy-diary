import { TRASH_RETENTION_DAYS } from '@limy/contracts';
import type { MoodId } from '@limy/design';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';

import { useAuth } from '@/auth/auth-context';
import { Button } from '@/components/button';
import { Card } from '@/components/card';
import { EntrySocial } from '@/components/entry-social';
import { Icon } from '@/components/icon';
import { moodEmoji, moodLabel, MoodPicker } from '@/components/mood-picker';
import { Notice } from '@/components/notice';
import { EncryptedImage } from '@/components/photo-thumb';
import { Screen } from '@/components/screen';
import { Text } from '@/components/text';
import { VoiceNotePlayer } from '@/components/voice-note';
import { useAuthorName, useCouple } from '@/couple/couple-store';
import { useDiary } from '@/diary/diary-store';
import { useI18n } from '@/i18n';
import { ApiError } from '@/lib/api';
import { formatDay } from '@/lib/dates';
import { fonts, moods, radii, spacing, useTheme } from '@/theme';

export default function EntryView() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { user } = useAuth();
  const { c } = useTheme();
  const { t, locale } = useI18n();
  const diary = useDiary();
  const couple = useCouple();
  const authorName = useAuthorName();
  const [entry, setEntry] = useState(() => diary.get(id));
  const [error, setError] = useState<string | null>(null);
  const [confirming, setConfirming] = useState<'delete' | 'share' | 'unshare' | null>(null);
  const [busy, setBusy] = useState(false);

  // Both-sides perspective editor state
  const [editingPerspective, setEditingPerspective] = useState(false);
  const [perspectiveBody, setPerspectiveBody] = useState('');
  const [perspectiveMood, setPerspectiveMood] = useState<MoodId | undefined>();
  const [perspectiveBusy, setPerspectiveBusy] = useState(false);

  // Reactions, notes, and perspectives update the cached copy; pick those up.
  useEffect(() => {
    const cached = diary.get(id);
    if (cached) Promise.resolve().then(() => setEntry(cached));
    // eslint-disable-next-line react-hooks/exhaustive-deps -- follow cache changes
  }, [diary.version, id]);

  useEffect(() => {
    let cancelled = false;
    diary.fetchEntry(id).then(
      (e) => !cancelled && setEntry(e),
      (e) =>
        !cancelled &&
        setError(
          e instanceof ApiError && e.status === 404
            ? t('diary.entry.notFound')
            : t('diary.entry.loadError'),
        ),
    );
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- refresh once per id
  }, [id]);

  async function remove() {
    setBusy(true);
    try {
      await diary.remove(id);
      router.replace(entry?.scope === 'SHARED' ? '/diary/our' : '/diary');
    } catch (e) {
      setError(e instanceof ApiError ? e.message : t('diary.entry.deleteError'));
      setBusy(false);
    }
  }

  async function changeSharing(to: 'share' | 'unshare') {
    setBusy(true);
    setError(null);
    try {
      setEntry(to === 'share' ? await diary.share(id) : await diary.unshare(id));
      setConfirming(null);
    } catch (e) {
      setError(
        e instanceof ApiError || e instanceof Error ? e.message : t('diary.entry.shareError'),
      );
    } finally {
      setBusy(false);
    }
  }

  async function savePerspective() {
    if (!perspectiveBody.trim() || !entry) return;
    setPerspectiveBusy(true);
    setError(null);
    try {
      await diary.savePerspective(entry.id, {
        v: 1,
        text: perspectiveBody.trim(),
        ...(perspectiveMood ? { mood: perspectiveMood } : {}),
      });
      setEditingPerspective(false);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : t('common.genericError'));
    } finally {
      setPerspectiveBusy(false);
    }
  }

  async function removePerspective() {
    if (!entry) return;
    setPerspectiveBusy(true);
    setError(null);
    try {
      await diary.deletePerspective(entry.id);
      setEditingPerspective(false);
      setPerspectiveBody('');
      setPerspectiveMood(undefined);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : t('common.genericError'));
    } finally {
      setPerspectiveBusy(false);
    }
  }

  const back = (
    <Pressable
      onPress={() =>
        router.canGoBack()
          ? router.back()
          : router.replace(entry?.scope === 'SHARED' ? '/diary/our' : '/diary')
      }
      accessibilityRole="button"
      hitSlop={12}
    >
      <Text color="primary" variant="bodyStrong">
        {t('common.actions.back')}
      </Text>
    </Pressable>
  );

  if (!entry) {
    return (
      <Screen title={t('diary.entry.title')} right={back}>
        {error ? (
          <Notice tone="error">{error}</Notice>
        ) : (
          <Text color="textMuted">{t('diary.opening')}</Text>
        )}
      </Screen>
    );
  }

  const mood = moods.find((m) => m.id === entry.payload?.mood);
  const mine = entry.authorId === user?.id;
  const shared = entry.scope === 'SHARED';
  const partnerName = couple.partner?.displayName ?? t('diary.entry.yourPartner');
  const canShare =
    mine && !shared && entry.status === 'PUBLISHED' && couple.status === 'active' && !!couple.csk;

  const photoMedia = entry.media.filter((m) => m.kind !== 'AUDIO');
  const audioMedia = entry.media.filter((m) => m.kind === 'AUDIO');
  const audioMetaMap = new Map((entry.payload?.audio ?? []).map((a) => [a.id, a]));

  const perspectives = entry.perspectives ?? [];
  const myPerspective = perspectives.find((p) => p.authorId === user?.id) ?? null;
  const canAddPerspective =
    shared && entry.status === 'PUBLISHED' && !entry.deletedAt && !mine && !!entry.dek;

  function startEditPerspective() {
    setPerspectiveBody(myPerspective?.payload?.text ?? '');
    setPerspectiveMood(myPerspective?.payload?.mood);
    setEditingPerspective(true);
  }

  return (
    <Screen
      title={
        entry.payload?.title ||
        formatDay(entry.occurredOn, locale, {
          weekday: 'long',
          day: 'numeric',
          month: 'long',
        })
      }
      right={back}
    >
      <View style={styles.meta}>
        <Text variant="label" color="textMuted" upper>
          {formatDay(entry.occurredOn, locale, {
            weekday: 'long',
            day: 'numeric',
            month: 'long',
            year: 'numeric',
          })}
        </Text>
        {mood ? (
          <Text variant="label" color="textMuted" upper>
            {moodEmoji(mood.id)} {moodLabel(t, mood.id)}
          </Text>
        ) : null}
        {entry.status === 'DRAFT' ? (
          <Text variant="label" color="primary">
            {t('diary.entry.draft')}
          </Text>
        ) : null}
        <Text variant="label" color={shared ? 'primary' : 'textMuted'}>
          {shared
            ? t('diary.entry.sharedBy', { name: authorName(entry.authorId) })
            : t('diary.entry.onlyYou')}
        </Text>
      </View>

      {entry.deletedAt ? <Notice>{t('diary.entry.inTrash')}</Notice> : null}
      {error ? <Notice tone="error">{error}</Notice> : null}

      {photoMedia.length ? (
        <View style={styles.photos}>
          {photoMedia.map((m, i) => (
            <Pressable
              key={m.id}
              onPress={() => router.push(`/diary/photos/${entry.id}?i=${i}`)}
              accessibilityRole="button"
              accessibilityLabel={t('diary.entry.openPhoto', {
                n: i + 1,
                total: photoMedia.length,
              })}
              style={photoMedia.length === 1 ? styles.single : styles.tile}
            >
              <EncryptedImage
                dek={entry.dek}
                media={m}
                variant={photoMedia.length === 1 ? 'photo' : 'thumb'}
                style={StyleSheet.absoluteFill}
              />
            </Pressable>
          ))}
        </View>
      ) : null}

      {audioMedia.length ? (
        <View style={{ gap: spacing.sm }}>
          {audioMedia.map((m) => (
            <VoiceNotePlayer
              key={m.id}
              dek={entry.dek}
              media={m}
              meta={audioMetaMap.get(m.id)}
            />
          ))}
        </View>
      ) : null}

      <Card>
        {entry.payload ? (
          <Text selectable style={{ lineHeight: 26 }}>
            {entry.payload.body}
          </Text>
        ) : (
          <Text color="textMuted">
            {shared ? t('diary.entry.sharedLocked') : t('diary.entry.privateLocked')}
          </Text>
        )}
      </Card>

      {/* Both-Sides Memories: Partner's Perspective */}
      {shared && entry.status === 'PUBLISHED' && !entry.deletedAt && entry.payload ? (
        <View style={{ gap: spacing.md }}>
          {perspectives.map((p) => {
            const isMine = p.authorId === user?.id;
            const pMood = p.payload?.mood ? moods.find((m) => m.id === p.payload?.mood) : null;
            return (
              <Card
                key={p.id}
                style={{ backgroundColor: c.primarySoft, borderColor: c.border }}
              >
                <View style={styles.perspectiveHead}>
                  <View style={styles.perspectiveTitleRow}>
                    <Icon name="heart" size={14} color={c.primary} />
                    <Text variant="label" color="primary" upper>
                      {t('rituals.perspective.authorLabel', { name: authorName(p.authorId) })}
                    </Text>
                    {pMood ? (
                      <Text variant="label" color="textMuted">
                        · {moodEmoji(pMood.id)} {moodLabel(t, pMood.id)}
                      </Text>
                    ) : null}
                  </View>
                  {isMine && !editingPerspective ? (
                    <View style={styles.perspectiveActions}>
                      <Pressable onPress={startEditPerspective} hitSlop={8}>
                        <Text variant="caption" color="primary">
                          {t('common.actions.edit')}
                        </Text>
                      </Pressable>
                      <Pressable onPress={removePerspective} hitSlop={8}>
                        <Text variant="caption" color="textMuted">
                          {t('rituals.perspective.delete')}
                        </Text>
                      </Pressable>
                    </View>
                  ) : null}
                </View>
                <Text selectable style={{ lineHeight: 25, fontFamily: fonts.serif, fontSize: 16 }}>
                  {p.payload?.text ?? t('diary.entry.sharedLocked')}
                </Text>
              </Card>
            );
          })}

          {editingPerspective ? (
            <Card>
              <Text variant="label" color="primary" upper>
                {t('rituals.perspective.eyebrow')}
              </Text>
              <MoodPicker value={perspectiveMood} onChange={setPerspectiveMood} />
              <TextInput
                value={perspectiveBody}
                onChangeText={setPerspectiveBody}
                placeholder={t('rituals.perspective.placeholder')}
                placeholderTextColor={c.textMuted}
                multiline
                textAlignVertical="top"
                style={[
                  styles.perspectiveInput,
                  { borderColor: c.border, backgroundColor: c.background, color: c.text },
                ]}
              />
              <View style={styles.perspectiveBtns}>
                <View style={{ flex: 1 }}>
                  <Button
                    label={t('rituals.perspective.save')}
                    loading={perspectiveBusy}
                    disabled={!perspectiveBody.trim()}
                    onPress={savePerspective}
                  />
                </View>
                <Button
                  label={t('common.actions.cancel')}
                  variant="secondary"
                  onPress={() => setEditingPerspective(false)}
                />
              </View>
            </Card>
          ) : canAddPerspective && !myPerspective ? (
            <Card muted>
              <Text variant="label" color="primary" upper>
                {t('rituals.perspective.eyebrow')}
              </Text>
              <Text variant="heading">{t('rituals.perspective.title')}</Text>
              <Text variant="body" color="textMuted">
                {t('rituals.perspective.emptyPartnerHint')}
              </Text>
              <Button
                label={t('rituals.perspective.addCta')}
                variant="secondary"
                onPress={startEditPerspective}
              />
            </Card>
          ) : null}
        </View>
      ) : null}

      {shared && entry.status === 'PUBLISHED' && !entry.deletedAt && entry.payload ? (
        <EntrySocial entry={entry} />
      ) : null}

      {mine && !entry.deletedAt && entry.payload ? (
        <>
          <Button
            label={t('common.actions.edit')}
            variant="secondary"
            onPress={() => router.push(`/diary/write?id=${entry.id}`)}
          />
          {confirming === 'share' ? (
            <Card muted>
              <Text>{t('diary.entry.shareConfirm', { name: partnerName })}</Text>
              <Button
                label={t('diary.entry.shareIt')}
                onPress={() => changeSharing('share')}
                loading={busy}
              />
              <Button
                label={t('diary.entry.notNow')}
                variant="secondary"
                onPress={() => setConfirming(null)}
              />
            </Card>
          ) : canShare ? (
            <Button
              label={t('diary.entry.shareWith', { name: partnerName })}
              variant="secondary"
              onPress={() => setConfirming('share')}
            />
          ) : null}
          {confirming === 'unshare' ? (
            <Card muted>
              <Text>{t('diary.entry.unshareConfirm', { name: partnerName })}</Text>
              <Button
                label={t('diary.entry.makeItPrivate')}
                onPress={() => changeSharing('unshare')}
                loading={busy}
              />
              <Button
                label={t('diary.entry.keepSharing')}
                variant="secondary"
                onPress={() => setConfirming(null)}
              />
            </Card>
          ) : shared ? (
            <Pressable onPress={() => setConfirming('unshare')} accessibilityRole="button">
              <Text color="primary" center>
                {t('diary.entry.makePrivate')}
              </Text>
            </Pressable>
          ) : null}
          {confirming === 'delete' ? (
            <Card muted>
              <Text>
                {shared
                  ? t('diary.entry.deleteConfirmShared', {
                      name: partnerName,
                      count: TRASH_RETENTION_DAYS,
                    })
                  : t('diary.entry.deleteConfirm', { count: TRASH_RETENTION_DAYS })}
              </Text>
              <Button label={t('common.actions.delete')} onPress={remove} loading={busy} />
              <Button
                label={t('diary.entry.keepIt')}
                variant="secondary"
                onPress={() => setConfirming(null)}
              />
            </Card>
          ) : (
            <Pressable onPress={() => setConfirming('delete')} accessibilityRole="button">
              <Text color="danger" center>
                {t('diary.entry.deleteEntry')}
              </Text>
            </Pressable>
          )}
        </>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  photos: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  tile: { width: '31.5%', aspectRatio: 1 },
  single: { width: '100%', aspectRatio: 4 / 3 },
  meta: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md },
  perspectiveHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
    flexWrap: 'wrap',
  },
  perspectiveTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    flexWrap: 'wrap',
  },
  perspectiveActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  perspectiveInput: {
    borderWidth: 1,
    borderRadius: radii.md,
    padding: spacing.md,
    minHeight: 110,
    fontFamily: fonts.sans,
    fontSize: 15,
    lineHeight: 22,
  },
  perspectiveBtns: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
});
