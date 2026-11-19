import { REACTION_EMOJI, reactionKindSchema, type ReactionKind } from '@limy/contracts';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';

import { useAuth } from '@/auth/auth-context';
import { useAuthorName } from '@/couple/couple-store';
import { useDiary, type DiaryComment, type DiaryEntry } from '@/diary/diary-store';
import { useI18n } from '@/i18n';
import { ApiError } from '@/lib/api';
import { fonts, radii, spacing, useTheme } from '@/theme';
import { toggleState } from '@/lib/a11y';

import { Button } from './button';
import { Card } from './card';
import { Notice } from './notice';
import { Text } from './text';

const KINDS = reactionKindSchema.options;
const MAX_NOTE = 2000;

const message = (e: unknown, fallback: string) =>
  e instanceof ApiError ? e.message : e instanceof Error ? e.message : fallback;

/** Reactions and little notes on a shared memory. Notes are sealed with the entry's own key. */
export function EntrySocial({ entry }: { entry: DiaryEntry }) {
  const { c } = useTheme();
  const { user } = useAuth();
  const { t } = useI18n();
  const diary = useDiary();
  const authorName = useAuthorName();
  const [comments, setComments] = useState<DiaryComment[] | null>(null);
  const [draft, setDraft] = useState('');
  const [editing, setEditing] = useState<{ id: string; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const me = user?.id;

  useEffect(() => {
    let cancelled = false;
    diary.listComments(entry.id).then(
      (list) => !cancelled && setComments(list),
      (e) => !cancelled && setError(message(e, t('diary.social.loadError'))),
    );
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- refresh when the diary changes
  }, [entry.id, diary.version]);

  async function run(fn: () => Promise<void>, fallback: string) {
    setBusy(true);
    setError(null);
    try {
      await fn();
    } catch (e) {
      setError(message(e, fallback));
    } finally {
      setBusy(false);
    }
  }

  const mine = (k: ReactionKind) => entry.reactions.some((r) => r.userId === me && r.kind === k);
  const who = (k: ReactionKind) =>
    entry.reactions.filter((r) => r.kind === k).map((r) => authorName(r.userId));

  return (
    <View style={{ gap: spacing.md }}>
      <View
        style={styles.reactions}
        accessibilityRole="toolbar"
        accessibilityLabel={t('diary.social.reactions')}
      >
        {KINDS.map((k) => {
          const on = mine(k);
          const people = who(k);
          return (
            <Pressable
              key={k}
              onPress={() => run(() => diary.react(entry.id, k, !on), t('diary.social.reactError'))}
              disabled={busy}
              accessibilityRole="button"
              {...toggleState(on)}
              accessibilityLabel={
                people.length
                  ? t('diary.social.reactionFrom', {
                      reaction: t(`diary.social.kinds.${k}` as const),
                      people: people.join(` ${t('diary.social.and')} `),
                    })
                  : t(`diary.social.kinds.${k}` as const)
              }
              style={[
                styles.reaction,
                {
                  backgroundColor: on ? c.primarySoft : c.surface,
                  borderColor: on ? c.primary : c.border,
                },
              ]}
            >
              <Text style={{ fontSize: 18, lineHeight: 22 }}>{REACTION_EMOJI[k]}</Text>
              {people.length ? (
                <Text variant="label" color={on ? 'primary' : 'textMuted'}>
                  {people.length}
                </Text>
              ) : null}
            </Pressable>
          );
        })}
      </View>

      <Text variant="heading">{t('diary.social.notes')}</Text>
      {error ? <Notice tone="error">{error}</Notice> : null}
      {comments === null && !error ? (
        <Text color="textMuted">{t('diary.social.opening')}</Text>
      ) : null}
      {comments?.length === 0 ? <Text color="textMuted">{t('diary.social.empty')}</Text> : null}
      {comments?.map((m) => {
        const canEdit = m.authorId === me && m.text !== null;
        const canDelete = m.authorId === me || entry.authorId === me;
        const isEditing = editing?.id === m.id;
        return (
          <Card key={m.id} muted={m.authorId !== me}>
            <Text variant="label" color="textMuted" upper>
              {authorName(m.authorId)}
              {m.editedAt ? ` · ${t('diary.social.edited')}` : ''}
            </Text>
            {isEditing ? (
              <>
                <NoteInput
                  value={editing.text}
                  onChange={(text) => setEditing({ id: m.id, text })}
                  label={t('diary.social.editNote')}
                />
                <View style={styles.row}>
                  <Pressable onPress={() => setEditing(null)} accessibilityRole="button">
                    <Text color="textMuted">{t('common.actions.cancel')}</Text>
                  </Pressable>
                  <Pressable
                    disabled={busy || !editing.text.trim()}
                    accessibilityRole="button"
                    onPress={() =>
                      run(async () => {
                        await diary.editComment(entry.id, m.id, editing.text);
                        setEditing(null);
                      }, t('diary.social.saveError'))
                    }
                  >
                    <Text color="primary" variant="bodyStrong">
                      {t('common.actions.save')}
                    </Text>
                  </Pressable>
                </View>
              </>
            ) : (
              <Text selectable color={m.text === null ? 'textMuted' : 'text'}>
                {m.text ?? t('diary.social.unreadable')}
              </Text>
            )}
            {!isEditing && (canEdit || canDelete) ? (
              <View style={styles.row}>
                {canEdit ? (
                  <Pressable
                    onPress={() => setEditing({ id: m.id, text: m.text ?? '' })}
                    accessibilityRole="button"
                    accessibilityLabel={t('diary.social.editNote')}
                  >
                    <Text variant="caption" color="primary">
                      {t('common.actions.edit')}
                    </Text>
                  </Pressable>
                ) : null}
                {canDelete ? (
                  <Pressable
                    onPress={() =>
                      run(() => diary.deleteComment(entry.id, m.id), t('diary.social.removeError'))
                    }
                    disabled={busy}
                    accessibilityRole="button"
                    accessibilityLabel={t('diary.social.removeNote')}
                  >
                    <Text variant="caption" color="danger">
                      {t('diary.social.remove')}
                    </Text>
                  </Pressable>
                ) : null}
              </View>
            ) : null}
          </Card>
        );
      })}

      <NoteInput
        value={draft}
        onChange={setDraft}
        label={t('diary.social.writeNote')}
        placeholder={t('diary.social.placeholder')}
      />
      <Button
        label={t('diary.social.send')}
        variant="secondary"
        loading={busy && !!draft.trim()}
        disabled={busy || !draft.trim()}
        onPress={() =>
          run(async () => {
            await diary.addComment(entry.id, draft);
            setDraft('');
          }, t('diary.social.sendError'))
        }
      />
      <Text variant="caption" color="textMuted" center>
        {t('diary.social.e2e')}
      </Text>
    </View>
  );
}

function NoteInput({
  value,
  onChange,
  label,
  placeholder,
}: {
  value: string;
  onChange: (v: string) => void;
  label: string;
  placeholder?: string;
}) {
  const { c } = useTheme();
  return (
    <TextInput
      value={value}
      onChangeText={onChange}
      placeholder={placeholder}
      placeholderTextColor={c.textMuted}
      accessibilityLabel={label}
      multiline
      maxLength={MAX_NOTE}
      style={[
        styles.input,
        {
          color: c.text,
          borderColor: c.border,
          backgroundColor: c.surface,
          fontFamily: fonts.sans,
        },
      ]}
    />
  );
}

const styles = StyleSheet.create({
  reactions: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  reaction: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderWidth: 1,
    borderRadius: radii.pill,
    paddingHorizontal: spacing.md,
    minHeight: 40,
  },
  row: { flexDirection: 'row', justifyContent: 'flex-end', gap: spacing.lg },
  input: {
    minHeight: 72,
    borderWidth: 1,
    borderRadius: radii.md,
    padding: spacing.md,
    fontSize: 16,
    textAlignVertical: 'top',
    outlineStyle: 'none',
  } as never,
});
