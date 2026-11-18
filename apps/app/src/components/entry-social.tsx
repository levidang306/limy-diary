import { REACTION_EMOJI, reactionKindSchema, type ReactionKind } from '@limy/contracts';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';

import { useAuth } from '@/auth/auth-context';
import { useAuthorName } from '@/couple/couple-store';
import { useDiary, type DiaryComment, type DiaryEntry } from '@/diary/diary-store';
import { ApiError } from '@/lib/api';
import { fonts, radii, spacing, useTheme } from '@/theme';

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
      (e) => !cancelled && setError(message(e, 'Could not load notes.')),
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
      <View style={styles.reactions} accessibilityRole="toolbar" accessibilityLabel="Reactions">
        {KINDS.map((k) => {
          const on = mine(k);
          const people = who(k);
          return (
            <Pressable
              key={k}
              onPress={() => run(() => diary.react(entry.id, k, !on), 'Could not react.')}
              disabled={busy}
              accessibilityRole="button"
              accessibilityState={{ selected: on }}
              accessibilityLabel={`${k}${people.length ? `, from ${people.join(' and ')}` : ''}`}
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

      <Text variant="heading">Notes</Text>
      {error ? <Notice tone="error">{error}</Notice> : null}
      {comments === null && !error ? <Text color="textMuted">Opening notes…</Text> : null}
      {comments?.length === 0 ? (
        <Text color="textMuted">No notes yet. Leave a little one?</Text>
      ) : null}
      {comments?.map((m) => {
        const canEdit = m.authorId === me && m.text !== null;
        const canDelete = m.authorId === me || entry.authorId === me;
        const isEditing = editing?.id === m.id;
        return (
          <Card key={m.id} muted={m.authorId !== me}>
            <Text variant="label" color="textMuted">
              {authorName(m.authorId).toUpperCase()}
              {m.editedAt ? ' · EDITED' : ''}
            </Text>
            {isEditing ? (
              <>
                <NoteInput
                  value={editing.text}
                  onChange={(text) => setEditing({ id: m.id, text })}
                  label="Edit note"
                />
                <View style={styles.row}>
                  <Pressable onPress={() => setEditing(null)} accessibilityRole="button">
                    <Text color="textMuted">Cancel</Text>
                  </Pressable>
                  <Pressable
                    disabled={busy || !editing.text.trim()}
                    accessibilityRole="button"
                    onPress={() =>
                      run(async () => {
                        await diary.editComment(entry.id, m.id, editing.text);
                        setEditing(null);
                      }, 'Could not save the note.')
                    }
                  >
                    <Text color="primary" variant="bodyStrong">
                      Save
                    </Text>
                  </Pressable>
                </View>
              </>
            ) : (
              <Text selectable color={m.text === null ? 'textMuted' : 'text'}>
                {m.text ?? 'This note can’t be opened on this device.'}
              </Text>
            )}
            {!isEditing && (canEdit || canDelete) ? (
              <View style={styles.row}>
                {canEdit ? (
                  <Pressable
                    onPress={() => setEditing({ id: m.id, text: m.text ?? '' })}
                    accessibilityRole="button"
                    accessibilityLabel="Edit note"
                  >
                    <Text variant="caption" color="primary">
                      Edit
                    </Text>
                  </Pressable>
                ) : null}
                {canDelete ? (
                  <Pressable
                    onPress={() =>
                      run(() => diary.deleteComment(entry.id, m.id), 'Could not remove the note.')
                    }
                    disabled={busy}
                    accessibilityRole="button"
                    accessibilityLabel="Remove note"
                  >
                    <Text variant="caption" color="danger">
                      Remove
                    </Text>
                  </Pressable>
                ) : null}
              </View>
            ) : null}
          </Card>
        );
      })}

      <NoteInput value={draft} onChange={setDraft} label="Write a note" />
      <Button
        label="Send note"
        variant="secondary"
        loading={busy && !!draft.trim()}
        disabled={busy || !draft.trim()}
        onPress={() =>
          run(async () => {
            await diary.addComment(entry.id, draft);
            setDraft('');
          }, 'Could not send the note.')
        }
      />
      <Text variant="caption" color="textMuted" center>
        Notes are end-to-end encrypted — only the two of you can read them.
      </Text>
    </View>
  );
}

function NoteInput({
  value,
  onChange,
  label,
}: {
  value: string;
  onChange: (v: string) => void;
  label: string;
}) {
  const { c } = useTheme();
  return (
    <TextInput
      value={value}
      onChangeText={onChange}
      placeholder={label === 'Write a note' ? 'Write a little note…' : undefined}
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
