import type { EntryPayload } from '@limy/contracts';
import type { MoodId } from '@limy/design';
import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Platform, Pressable, StyleSheet, TextInput, View } from 'react-native';

import { useAuth } from '@/auth/auth-context';
import { Button } from '@/components/button';
import { Calendar } from '@/components/calendar';
import { Card } from '@/components/card';
import { MoodPicker } from '@/components/mood-picker';
import { Notice } from '@/components/notice';
import { Screen } from '@/components/screen';
import { Text } from '@/components/text';
import { useDiary } from '@/diary/diary-store';
import { ApiError } from '@/lib/api';
import { formatDay, fromDay, today } from '@/lib/dates';
import { fonts, radii, spacing, typeScale, useTheme } from '@/theme';

const AUTOSAVE_MS = 700;

type Notice_ = {
  tone: 'info' | 'error' | 'success';
  text: string;
  action?: { label: string; run: () => void };
};

/**
 * Write or edit a personal entry. Every change is autosaved to this device (sealed with the diary key)
 * so nothing is lost offline or on a crash; "Save" uploads it encrypted.
 */
export default function WriteEntry() {
  const params = useLocalSearchParams<{ id?: string; date?: string }>();
  const { c } = useTheme();
  const { user } = useAuth();
  const diary = useDiary();

  const [id, setId] = useState<string | null>(params.id ?? null);
  const [loaded, setLoaded] = useState(false);
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [mood, setMood] = useState<MoodId | undefined>();
  const [occurredOn, setOccurredOn] = useState(params.date ?? today());
  const [pickingDate, setPickingDate] = useState(false);
  const [calMonth, setCalMonth] = useState(() => {
    const d = fromDay(params.date ?? today());
    return { y: d.getFullYear(), m: d.getMonth() };
  });
  const [busy, setBusy] = useState<'publish' | 'draft' | null>(null);
  const [notice, setNotice] = useState<Notice_ | null>(null);
  const [savedLocallyAt, setSavedLocallyAt] = useState<Date | null>(null);
  const dirty = useRef(false);
  const isExisting = useRef(false);

  // Load: unsent local edits win over the server copy (they're newer by definition).
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const entryId = params.id ?? (await diary.newEntryId());
      const local = params.id ? await diary.loadLocalDraft(entryId) : null;
      let server = params.id ? diary.get(entryId) : undefined;
      if (params.id && !server) {
        try {
          server = await diary.fetchEntry(entryId);
        } catch {
          // Not on the server yet (offline-only draft) — fine.
        }
      }
      if (cancelled) return;
      isExisting.current = !!server;
      const source = local?.payload ?? server?.payload;
      if (source) {
        setTitle(source.title ?? '');
        setBody(source.body);
        setMood(source.mood);
      }
      const day = local?.occurredOn ?? server?.occurredOn;
      if (day) {
        setOccurredOn(day);
        setCalMonth({ y: fromDay(day).getFullYear(), m: fromDay(day).getMonth() });
      }
      if (local && server && local.baseRevision !== null && local.baseRevision < server.revision) {
        setNotice({
          tone: 'info',
          text: 'You have unsent changes on this device. Saving will replace the newer server copy.',
        });
      } else if (local) {
        setNotice({ tone: 'info', text: 'Restored your unsent changes from this device.' });
      }
      setId(entryId);
      setLoaded(true);
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- load once per route id
  }, [params.id]);

  const payload = useCallback(
    (): EntryPayload => ({
      v: 1,
      ...(title.trim() ? { title: title.trim() } : {}),
      body,
      ...(mood ? { mood } : {}),
    }),
    [title, body, mood],
  );

  // Debounced local autosave.
  useEffect(() => {
    if (!loaded || !id || !dirty.current) return;
    const t = setTimeout(() => {
      diary
        .saveLocalDraft({
          id,
          baseRevision: diary.get(id)?.revision ?? null,
          occurredOn,
          payload: payload(),
        })
        .then(() => setSavedLocallyAt(new Date()))
        .catch(() => undefined);
    }, AUTOSAVE_MS);
    return () => clearTimeout(t);
  }, [title, body, mood, occurredOn, loaded, id, payload, diary]);

  const edit =
    <T,>(setter: (v: T) => void) =>
    (v: T) => {
      dirty.current = true;
      setter(v);
    };

  async function submit(status: 'PUBLISHED' | 'DRAFT', overwrite = false) {
    if (!id) return;
    if (!body.trim() && !title.trim())
      return setNotice({ tone: 'error', text: 'Write a few words first.' });
    setBusy(status === 'PUBLISHED' ? 'publish' : 'draft');
    setNotice(null);
    try {
      if (overwrite) await diary.fetchEntry(id); // pick up the latest revision, then write over it
      await diary.save({ id, payload: payload(), occurredOn, status });
      await diary.discardLocalDraft(id);
      dirty.current = false;
      if (status === 'PUBLISHED') router.replace(`/diary/entry/${id}`);
      else router.replace('/diary/drafts');
    } catch (e) {
      // Make sure the latest text is on the device before reporting anything.
      await diary
        .saveLocalDraft({
          id,
          baseRevision: diary.get(id)?.revision ?? null,
          occurredOn,
          payload: payload(),
        })
        .catch(() => undefined);
      if (e instanceof ApiError && e.code === 'REVISION_CONFLICT') {
        setNotice({
          tone: 'error',
          text: 'This entry was changed on another device since you opened it.',
          action: { label: 'Save mine anyway', run: () => submit(status, true) },
        });
      } else if (e instanceof ApiError && e.status === 0) {
        setNotice({
          tone: 'info',
          text: 'You’re offline. Your writing is saved on this device — find it under Drafts and send it when you’re back online.',
        });
      } else {
        setNotice({
          tone: 'error',
          text:
            e instanceof ApiError
              ? e.message
              : 'Could not save. Your writing is kept on this device.',
        });
      }
    } finally {
      setBusy(null);
    }
  }

  if (!loaded) {
    return (
      <Screen title="New entry">
        <Text color="textMuted">Opening…</Text>
      </Screen>
    );
  }

  return (
    <Screen
      title={isExisting.current ? 'Edit entry' : 'New entry'}
      subtitle="Only you can read this 🔒"
      right={
        <Pressable onPress={() => router.back()} accessibilityRole="button" hitSlop={12}>
          <Text color="primary" variant="bodyStrong">
            Close
          </Text>
        </Pressable>
      }
    >
      {notice ? (
        <Notice tone={notice.tone}>
          <View style={{ gap: spacing.sm }}>
            <Text>{notice.text}</Text>
            {notice.action ? (
              <Button label={notice.action.label} variant="secondary" onPress={notice.action.run} />
            ) : null}
          </View>
        </Notice>
      ) : null}

      <Card>
        <Pressable
          onPress={() => setPickingDate((p) => !p)}
          accessibilityRole="button"
          style={styles.dateRow}
        >
          <Text variant="label" color="textMuted">
            DATE
          </Text>
          <Text variant="bodyStrong" color="primary">
            {formatDay(occurredOn, user?.locale, {
              weekday: 'long',
              day: 'numeric',
              month: 'long',
              year: 'numeric',
            })}{' '}
            ▾
          </Text>
        </Pressable>
        {pickingDate ? (
          <Calendar
            year={calMonth.y}
            month={calMonth.m}
            selected={occurredOn}
            locale={user?.locale}
            onChangeMonth={(y, m) => setCalMonth({ y, m })}
            onSelect={(d) => {
              edit(setOccurredOn)(d);
              setPickingDate(false);
            }}
          />
        ) : null}
      </Card>

      <View style={{ gap: spacing.sm }}>
        <Text variant="label" color="textMuted">
          HOW ARE YOU FEELING?
        </Text>
        <MoodPicker value={mood} onChange={edit(setMood)} />
      </View>

      <Card>
        <TextInput
          value={title}
          onChangeText={edit(setTitle)}
          placeholder="Title (optional)"
          placeholderTextColor={c.textMuted}
          accessibilityLabel="Title"
          maxLength={200}
          style={[styles.title, { color: c.text, fontFamily: fonts.serif }]}
        />
        <TextInput
          value={body}
          onChangeText={edit(setBody)}
          placeholder="What happened today?"
          placeholderTextColor={c.textMuted}
          accessibilityLabel="Entry"
          multiline
          textAlignVertical="top"
          autoFocus={Platform.OS === 'web' && !isExisting.current}
          style={[styles.body, { color: c.text, fontFamily: fonts.sans, borderTopColor: c.border }]}
        />
        <Text variant="caption" color="textMuted">
          {savedLocallyAt
            ? `Saved on this device · ${savedLocallyAt.toLocaleTimeString(user?.locale, { hour: '2-digit', minute: '2-digit' })}`
            : ' '}
        </Text>
      </Card>

      <Button
        label="Save"
        onPress={() => submit('PUBLISHED')}
        loading={busy === 'publish'}
        disabled={busy !== null}
      />
      <Button
        label="Save as draft"
        variant="secondary"
        onPress={() => submit('DRAFT')}
        loading={busy === 'draft'}
        disabled={busy !== null}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  dateRow: { gap: spacing.xs },
  title: {
    fontSize: typeScale.title.fontSize,
    lineHeight: typeScale.title.lineHeight,
    paddingVertical: spacing.xs,
    outlineStyle: 'none',
  } as never,
  body: {
    minHeight: 220,
    fontSize: typeScale.body.fontSize + 1,
    lineHeight: typeScale.body.lineHeight + 4,
    paddingTop: spacing.md,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderRadius: radii.sm,
    outlineStyle: 'none',
  } as never,
});
