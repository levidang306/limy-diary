import {
  computeCountdownDays,
  type BucketItemPayload,
  type EntryScope,
  type MilestoneKind,
  type MilestoneRecurrence,
} from '@limy/contracts';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';

import { useAuth } from '@/auth/auth-context';
import { Button } from '@/components/button';
import { Card } from '@/components/card';
import { EmptyState } from '@/components/empty-state';
import { Icon } from '@/components/icon';
import { Notice } from '@/components/notice';
import { Screen } from '@/components/screen';
import { Segmented } from '@/components/segmented';
import { Text } from '@/components/text';
import { TextField } from '@/components/text-field';
import { useBilling } from '@/billing/billing-store';
import { DatingHub } from '@/components/dating-hub';
import { HandbookHub } from '@/components/handbook-hub';
import { useCouple } from '@/couple/couple-store';
import { useI18n } from '@/i18n';
import { formatDay, today } from '@/lib/dates';
import { useRituals } from '@/rituals/rituals-store';
import { fonts, radii, spacing, useTheme } from '@/theme';

type SpaceMode = 'daily' | 'dating' | 'handbook';
type SpaceTab = 'countdowns' | 'bucket' | 'capsules';
type BucketCategory = NonNullable<BucketItemPayload['category']>;

const MILESTONE_KINDS: MilestoneKind[] = ['REUNION', 'ANNIVERSARY', 'BIRTHDAY', 'CUSTOM'];
const BUCKET_CATEGORIES: BucketCategory[] = ['reunion', 'date', 'travel', 'home', 'dream'];
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function addDaysIso(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export default function OurSpaceScreen() {
  const params = useLocalSearchParams<{ tab?: string; mode?: string }>();
  const { c } = useTheme();
  const { t } = useI18n();
  const { user } = useAuth();
  const couple = useCouple();
  const billing = useBilling();

  const initialMode: SpaceMode =
    params.mode === 'dating' || params.mode === 'handbook' ? params.mode : 'dating';
  const [mode, setMode] = useState<SpaceMode>(initialMode);

  const initialTab: SpaceTab =
    params.tab === 'bucket' || params.tab === 'capsules' ? params.tab : 'countdowns';
  const [tab, setTab] = useState<SpaceTab>(initialTab);

  useEffect(() => {
    if (params.mode === 'daily' || params.mode === 'dating' || params.mode === 'handbook') {
      setMode(params.mode);
    }
    if (params.tab === 'bucket' || params.tab === 'capsules' || params.tab === 'countdowns') {
      setTab(params.tab);
      setMode('daily');
    }
  }, [params.mode, params.tab]);

  const paired = couple.status === 'active' && !!couple.partner;

  return (
    <Screen title={t('rituals.space.title')} subtitle={t('rituals.space.subtitle')} wide>
      <Segmented
        options={[
          { value: 'dating' as SpaceMode, label: t('dating.spaceModes.dating') },
          { value: 'handbook' as SpaceMode, label: t('dating.spaceModes.handbook') },
          { value: 'daily' as SpaceMode, label: t('dating.spaceModes.daily') },
        ]}
        value={mode}
        onChange={setMode}
      />

      {mode === 'dating' ? <DatingHub /> : null}

      {mode === 'handbook' ? (
        <HandbookHub onSwitchToDating={() => setMode('dating')} />
      ) : null}

      {mode === 'daily' ? (
        <>
          <Segmented
            options={[
              { value: 'countdowns' as SpaceTab, label: t('rituals.space.tabs.countdowns') },
              { value: 'bucket' as SpaceTab, label: t('rituals.space.tabs.bucket') },
              { value: 'capsules' as SpaceTab, label: t('rituals.space.tabs.capsules') },
            ]}
            value={tab}
            onChange={setTab}
          />

          {tab === 'countdowns' ? (
            paired ? (
              <CountdownsSection />
            ) : (
              <NeedsCoupleCard />
            )
          ) : null}

          {tab === 'bucket' ? (paired ? <BucketSection /> : <NeedsCoupleCard />) : null}

          {tab === 'capsules' ? <CapsulesSection paired={paired} userId={user?.id ?? ''} /> : null}
        </>
      ) : null}

      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md }}>
        <Pressable
          onPress={() => router.push('/profile/billing' as never)}
          accessibilityRole="button"
          style={{ flex: 1, minWidth: 260 }}
        >
          <Card muted>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
              <Icon name="crown" size={20} color={c.primary} />
              <View style={{ flex: 1, gap: 2 }}>
                <Text variant="bodyStrong">
                  {t(`dating.billing.tiers.${billing.tier}.name` as const)}
                </Text>
                <Text variant="caption" color="textMuted">
                  {t('dating.billing.couplePassNote')}
                </Text>
              </View>
              <Icon name="chevronRight" size={16} color={c.textMuted} />
            </View>
          </Card>
        </Pressable>

        <Pressable
          onPress={() => router.push('/profile/widgets' as never)}
          accessibilityRole="button"
          style={{ flex: 1, minWidth: 260 }}
        >
          <Card muted>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
              <Icon name="sparkles" size={20} color={c.primary} />
              <View style={{ flex: 1, gap: 2 }}>
                <Text variant="bodyStrong">{t('settings.profile.widgetsTitle')}</Text>
                <Text variant="caption" color="textMuted">
                  {t('settings.profile.widgetsDetail')}
                </Text>
              </View>
              <Icon name="chevronRight" size={16} color={c.textMuted} />
            </View>
          </Card>
        </Pressable>
      </View>
    </Screen>
  );
}

function NeedsCoupleCard() {
  const { t } = useI18n();
  return (
    <EmptyState
      title={t('rituals.space.needsCoupleTitle')}
      body={t('rituals.space.needsCoupleBody')}
    >
      <Button
        label={t('rituals.space.pairCta')}
        onPress={() => router.push('/profile/couple')}
      />
    </EmptyState>
  );
}

function CountdownsSection() {
  const { c } = useTheme();
  const { t, locale } = useI18n();
  const rituals = useRituals();

  const [adding, setAdding] = useState(false);
  const [kind, setKind] = useState<MilestoneKind>('REUNION');
  const [recurrence, setRecurrence] = useState<MilestoneRecurrence>('ONCE');
  const [title, setTitle] = useState('');
  const [targetDate, setTargetDate] = useState(() => addDaysIso(14));
  const [note, setNote] = useState('');
  const [pinned, setPinned] = useState(true);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const todayStr = today();

  const sorted = useMemo(() => {
    return [...rituals.milestones].sort((a, b) => {
      if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
      const ca = computeCountdownDays(a.targetDate, a.recurrence, todayStr);
      const cb = computeCountdownDays(b.targetDate, b.recurrence, todayStr);
      if (ca.isPast !== cb.isPast) return ca.isPast ? 1 : -1;
      return ca.daysDelta - cb.daysDelta;
    });
  }, [rituals.milestones, todayStr]);

  async function save() {
    if (!title.trim()) return;
    if (!DATE_RE.test(targetDate.trim())) {
      setErr(t('rituals.capsules.futureDateRequired'));
      return;
    }
    setBusy(true);
    setErr(null);
    try {
      await rituals.addMilestone({
        kind,
        targetDate: targetDate.trim(),
        recurrence,
        pinned,
        payload: {
          v: 1,
          title: title.trim(),
          ...(note.trim() ? { note: note.trim() } : {}),
        },
      });
      setTitle('');
      setNote('');
      setAdding(false);
    } catch (e) {
      setErr(e instanceof Error ? e.message : t('common.genericError'));
    } finally {
      setBusy(false);
    }
  }

  return (
    <View style={styles.section}>
      <View style={styles.sectionHead}>
        <Text variant="heading">{t('rituals.milestones.title')}</Text>
        <Button
          label={adding ? t('common.actions.cancel') : t('rituals.milestones.addCta')}
          variant={adding ? 'secondary' : 'primary'}
          onPress={() => {
            setErr(null);
            setAdding((v) => !v);
          }}
        />
      </View>

      {adding ? (
        <Card>
          <View style={styles.chipRow}>
            {MILESTONE_KINDS.map((k) => {
              const active = kind === k;
              return (
                <Pressable
                  key={k}
                  onPress={() => {
                    setKind(k);
                    if (k === 'ANNIVERSARY' || k === 'BIRTHDAY') setRecurrence('YEARLY');
                    else setRecurrence('ONCE');
                  }}
                  accessibilityRole="button"
                  style={[
                    styles.choiceBtn,
                    {
                      borderColor: active ? c.primary : c.border,
                      backgroundColor: active ? c.primarySoft : c.background,
                    },
                  ]}
                >
                  <Text variant="caption" color={active ? 'primary' : 'textMuted'}>
                    {t(`rituals.milestones.kinds.${k}` as never)}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          <TextField
            label={t('rituals.milestones.titleLabel')}
            value={title}
            onChangeText={setTitle}
            placeholder={t('rituals.milestones.titlePlaceholder')}
            maxLength={120}
          />
          <TextField
            label={t('rituals.milestones.dateLabel')}
            value={targetDate}
            onChangeText={setTargetDate}
            placeholder="YYYY-MM-DD"
            maxLength={10}
          />

          <Segmented
            options={[
              { value: 'ONCE' as MilestoneRecurrence, label: t('rituals.milestones.recurrence.ONCE') },
              {
                value: 'YEARLY' as MilestoneRecurrence,
                label: t('rituals.milestones.recurrence.YEARLY'),
              },
            ]}
            value={recurrence}
            onChange={setRecurrence}
          />

          <TextField
            label={t('rituals.milestones.noteLabel')}
            value={note}
            onChangeText={setNote}
            placeholder={t('rituals.milestones.notePlaceholder')}
            maxLength={300}
          />

          <Pressable
            onPress={() => setPinned((p) => !p)}
            accessibilityRole="checkbox"
            accessibilityState={{ checked: pinned }}
            style={styles.checkRow}
          >
            <Icon
              name={pinned ? 'checkCircle' : 'circle'}
              size={20}
              color={pinned ? c.primary : c.textMuted}
            />
            <Text variant="body">{t('rituals.milestones.pinToHome')}</Text>
          </Pressable>

          {err ? <Notice tone="error">{err}</Notice> : null}
          <Button
            label={t('rituals.milestones.save')}
            loading={busy}
            disabled={!title.trim() || !DATE_RE.test(targetDate.trim())}
            onPress={save}
          />
        </Card>
      ) : null}

      {sorted.length === 0 && !adding ? (
        <EmptyState
          title={t('rituals.milestones.emptyTitle')}
          body={t('rituals.milestones.emptyBody')}
        />
      ) : null}

      {sorted.map((m) => {
        const cd = computeCountdownDays(m.targetDate, m.recurrence, todayStr);
        const daysLabel = cd.isToday
          ? t('rituals.milestones.today')
          : cd.isPast
            ? t('rituals.milestones.daysAgo', { count: Math.abs(cd.daysDelta) })
            : t('rituals.milestones.daysLeft', { count: cd.daysDelta });
        return (
          <Card key={m.id}>
            <View style={styles.milestoneRow}>
              <View
                style={[
                  styles.countdownBox,
                  {
                    backgroundColor: m.pinned || cd.isToday ? c.primarySoft : c.surfaceMuted,
                    borderColor: m.pinned ? c.primary : c.border,
                  },
                ]}
              >
                <Text
                  variant="heading"
                  color={m.pinned || cd.isToday ? 'primary' : 'text'}
                  style={styles.tabular}
                >
                  {cd.isToday ? '0' : Math.abs(cd.daysDelta)}
                </Text>
                <Text
                  variant="label"
                  color={m.pinned || cd.isToday ? 'primary' : 'textMuted'}
                  numberOfLines={1}
                >
                  {daysLabel}
                </Text>
              </View>

              <View style={{ flex: 1, gap: 4 }}>
                <View style={styles.metaInline}>
                  <Text variant="label" color="primary" upper>
                    {t(`rituals.milestones.kinds.${m.kind}` as never)}
                  </Text>
                  {m.pinned ? (
                    <Text variant="label" color="textMuted">
                      · {t('rituals.milestones.pinned')}
                    </Text>
                  ) : null}
                </View>
                <Text variant="heading">{m.payload?.title ?? '—'}</Text>
                <Text variant="caption" color="textMuted">
                  {formatDay(cd.nextDate, locale, {
                    weekday: 'short',
                    day: 'numeric',
                    month: 'long',
                    year: 'numeric',
                  })}
                  {m.recurrence === 'YEARLY'
                    ? ` · ${t('rituals.milestones.recurrence.YEARLY')}`
                    : ''}
                </Text>
                {m.payload?.note ? (
                  <Text variant="body" color="textMuted" style={{ marginTop: 2 }}>
                    {m.payload.note}
                  </Text>
                ) : null}
              </View>

              <View style={styles.iconActions}>
                <Pressable
                  onPress={() => rituals.togglePinMilestone(m.id, !m.pinned)}
                  accessibilityRole="button"
                  accessibilityLabel={
                    m.pinned ? t('rituals.milestones.unpin') : t('rituals.milestones.pin')
                  }
                  hitSlop={8}
                  style={styles.iconBtn}
                >
                  <Icon name="pin" size={18} color={m.pinned ? c.primary : c.textMuted} />
                </Pressable>
                <Pressable
                  onPress={() => rituals.deleteMilestone(m.id)}
                  accessibilityRole="button"
                  accessibilityLabel={t('common.actions.delete')}
                  hitSlop={8}
                  style={styles.iconBtn}
                >
                  <Icon name="trash" size={18} color={c.textMuted} />
                </Pressable>
              </View>
            </View>
          </Card>
        );
      })}
    </View>
  );
}

function BucketSection() {
  const { c } = useTheme();
  const { t } = useI18n();
  const rituals = useRituals();

  const [filter, setFilter] = useState<'OPEN' | 'DONE'>('OPEN');
  const [adding, setAdding] = useState(false);
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<BucketCategory>('reunion');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const items = useMemo(
    () => rituals.bucketItems.filter((b) => b.status === filter),
    [rituals.bucketItems, filter],
  );

  async function save() {
    if (!title.trim()) return;
    setBusy(true);
    setErr(null);
    try {
      await rituals.addBucketItem({
        v: 1,
        title: title.trim(),
        category,
      });
      setTitle('');
      setAdding(false);
      setFilter('OPEN');
    } catch (e) {
      setErr(e instanceof Error ? e.message : t('common.genericError'));
    } finally {
      setBusy(false);
    }
  }

  return (
    <View style={styles.section}>
      <View style={styles.sectionHead}>
        <Text variant="heading">{t('rituals.bucket.title')}</Text>
        <Button
          label={adding ? t('common.actions.cancel') : t('rituals.bucket.addCta')}
          variant={adding ? 'secondary' : 'primary'}
          onPress={() => {
            setErr(null);
            setAdding((v) => !v);
          }}
        />
      </View>

      <Segmented
        options={[
          {
            value: 'OPEN' as const,
            label: `${t('rituals.bucket.openTab')} (${rituals.bucketItems.filter((b) => b.status === 'OPEN').length})`,
          },
          {
            value: 'DONE' as const,
            label: `${t('rituals.bucket.doneTab')} (${rituals.bucketItems.filter((b) => b.status === 'DONE').length})`,
          },
        ]}
        value={filter}
        onChange={setFilter}
      />

      {adding ? (
        <Card>
          <TextField
            label={t('rituals.bucket.titleLabel')}
            value={title}
            onChangeText={setTitle}
            placeholder={t('rituals.bucket.titlePlaceholder')}
            maxLength={140}
          />
          <Text variant="label" color="textMuted">
            {t('rituals.bucket.categoryLabel')}
          </Text>
          <View style={styles.chipRow}>
            {BUCKET_CATEGORIES.map((cat) => {
              const active = category === cat;
              return (
                <Pressable
                  key={cat}
                  onPress={() => setCategory(cat)}
                  accessibilityRole="button"
                  style={[
                    styles.choiceBtn,
                    {
                      borderColor: active ? c.primary : c.border,
                      backgroundColor: active ? c.primarySoft : c.background,
                    },
                  ]}
                >
                  <Text variant="caption" color={active ? 'primary' : 'textMuted'}>
                    {t(`rituals.bucket.categories.${cat}` as never)}
                  </Text>
                </Pressable>
              );
            })}
          </View>
          {err ? <Notice tone="error">{err}</Notice> : null}
          <Button
            label={t('rituals.bucket.save')}
            loading={busy}
            disabled={!title.trim()}
            onPress={save}
          />
        </Card>
      ) : null}

      {items.length === 0 && !adding ? (
        <EmptyState
          title={
            filter === 'OPEN'
              ? t('rituals.bucket.emptyOpenTitle')
              : t('rituals.bucket.emptyDoneTitle')
          }
          body={
            filter === 'OPEN'
              ? t('rituals.bucket.emptyOpenBody')
              : t('rituals.bucket.emptyDoneBody')
          }
        />
      ) : null}

      {items.map((item) => {
        const done = item.status === 'DONE';
        const label = item.payload?.title ?? '—';
        const cat = item.payload?.category ?? 'dream';
        return (
          <Card key={item.id}>
            <View style={styles.bucketRow}>
              <Pressable
                onPress={() => rituals.toggleBucketItem(item.id, !done)}
                accessibilityRole="checkbox"
                accessibilityState={{ checked: done }}
                accessibilityLabel={done ? t('rituals.bucket.markOpen') : t('rituals.bucket.markDone')}
                hitSlop={8}
                style={styles.iconBtn}
              >
                <Icon
                  name={done ? 'checkCircle' : 'circle'}
                  size={22}
                  color={done ? c.primary : c.textMuted}
                />
              </Pressable>

              <View style={{ flex: 1, gap: 2 }}>
                <Text
                  variant="bodyStrong"
                  color={done ? 'textMuted' : 'text'}
                  style={done ? { textDecorationLine: 'line-through' } : undefined}
                >
                  {label}
                </Text>
                <Text variant="caption" color="textMuted">
                  {t(`rituals.bucket.categories.${cat}` as never)}
                </Text>
              </View>

              <Pressable
                onPress={() =>
                  router.push(
                    `/diary/write?scope=shared&title=${encodeURIComponent(label)}` as never,
                  )
                }
                accessibilityRole="button"
                accessibilityLabel={`${t('rituals.bucket.writeMemory')}: ${label}`}
                style={({ pressed }) => [
                  styles.inlineAction,
                  { borderColor: c.border, backgroundColor: c.surfaceMuted },
                  pressed && { opacity: 0.75 },
                ]}
              >
                <Icon name="edit" size={14} color={c.primary} />
                <Text variant="caption" color="primary">
                  {t('rituals.bucket.writeMemory')}
                </Text>
              </Pressable>

              <Pressable
                onPress={() => rituals.deleteBucketItem(item.id)}
                accessibilityRole="button"
                accessibilityLabel={t('common.actions.delete')}
                hitSlop={8}
                style={styles.iconBtn}
              >
                <Icon name="trash" size={18} color={c.textMuted} />
              </Pressable>
            </View>
          </Card>
        );
      })}
    </View>
  );
}

function CapsulesSection({ paired, userId }: { paired: boolean; userId: string }) {
  const { c } = useTheme();
  const { t, locale } = useI18n();
  const rituals = useRituals();

  const [adding, setAdding] = useState(false);
  const [scope, setScope] = useState<EntryScope>(paired ? 'SHARED' : 'PERSONAL');
  const [unlockOn, setUnlockOn] = useState(() => addDaysIso(30));
  const [hint, setHint] = useState('');
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [busy, setBusy] = useState(false);
  const [openingId, setOpeningId] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const todayStr = today();

  async function save() {
    if (!body.trim()) return;
    if (!DATE_RE.test(unlockOn.trim()) || unlockOn.trim() < todayStr) {
      setErr(t('rituals.capsules.futureDateRequired'));
      return;
    }
    setBusy(true);
    setErr(null);
    try {
      await rituals.createCapsule({
        scope: paired ? scope : 'PERSONAL',
        unlockOn: unlockOn.trim(),
        ...(hint.trim() ? { hint: hint.trim() } : {}),
        payload: {
          v: 1,
          title: title.trim() || hint.trim() || t('rituals.capsules.titlePlaceholder'),
          body: body.trim(),
        },
      });
      setTitle('');
      setBody('');
      setHint('');
      setAdding(false);
    } catch (e) {
      setErr(e instanceof Error ? e.message : t('common.genericError'));
    } finally {
      setBusy(false);
    }
  }

  async function unseal(id: string) {
    setOpeningId(id);
    setErr(null);
    try {
      await rituals.openCapsule(id);
    } catch (e) {
      setErr(e instanceof Error ? e.message : t('common.genericError'));
    } finally {
      setOpeningId(null);
    }
  }

  return (
    <View style={styles.section}>
      <View style={styles.sectionHead}>
        <Text variant="heading">{t('rituals.capsules.title')}</Text>
        <Button
          label={adding ? t('common.actions.cancel') : t('rituals.capsules.addCta')}
          variant={adding ? 'secondary' : 'primary'}
          onPress={() => {
            setErr(null);
            setAdding((v) => !v);
          }}
        />
      </View>

      {adding ? (
        <Card>
          {paired ? (
            <Segmented
              options={[
                { value: 'SHARED' as EntryScope, label: t('rituals.capsules.scopeShared') },
                { value: 'PERSONAL' as EntryScope, label: t('rituals.capsules.scopePersonal') },
              ]}
              value={scope}
              onChange={setScope}
            />
          ) : null}

          <TextField
            label={t('rituals.capsules.unlockOnLabel')}
            value={unlockOn}
            onChangeText={setUnlockOn}
            placeholder="YYYY-MM-DD"
            maxLength={10}
          />
          <TextField
            label={t('rituals.capsules.hintLabel')}
            value={hint}
            onChangeText={setHint}
            placeholder={t('rituals.capsules.hintPlaceholder')}
            maxLength={160}
          />
          <TextField
            label={t('rituals.capsules.titleLabel')}
            value={title}
            onChangeText={setTitle}
            placeholder={t('rituals.capsules.titlePlaceholder')}
            maxLength={200}
          />
          <View style={{ gap: spacing.xs }}>
            <Text variant="label" color="textMuted">
              {t('rituals.capsules.bodyLabel')}
            </Text>
            <TextInput
              value={body}
              onChangeText={setBody}
              placeholder={t('rituals.capsules.bodyPlaceholder')}
              placeholderTextColor={c.textMuted}
              multiline
              textAlignVertical="top"
              style={[
                styles.letterInput,
                { borderColor: c.border, backgroundColor: c.background, color: c.text },
              ]}
            />
          </View>
          {err ? <Notice tone="error">{err}</Notice> : null}
          <Button
            label={t('rituals.capsules.sealCta')}
            loading={busy}
            disabled={!body.trim() || !DATE_RE.test(unlockOn.trim())}
            onPress={save}
          />
        </Card>
      ) : null}

      {err && !adding ? <Notice tone="error">{err}</Notice> : null}

      {rituals.capsules.length === 0 && !adding ? (
        <EmptyState
          title={t('rituals.capsules.emptyTitle')}
          body={t('rituals.capsules.emptyBody')}
        />
      ) : null}

      {rituals.capsules.map((cap) => {
        const isAuthor = cap.authorId === userId;
        const formattedUnlock = formatDay(cap.unlockOn, locale, {
          day: 'numeric',
          month: 'long',
          year: 'numeric',
        });
        const cd = computeCountdownDays(cap.unlockOn, 'ONCE', todayStr);

        // 1. Sealed & locked on the server until unlockOn
        if (!cap.isUnlocked) {
          return (
            <Card key={cap.id} muted>
              <View style={styles.capsuleHead}>
                <View style={styles.metaInline}>
                  <Icon name="lock" size={16} color={c.textMuted} />
                  <Text variant="label" color="textMuted" upper>
                    {cap.scope === 'SHARED'
                      ? t('rituals.capsules.scopeShared')
                      : t('rituals.capsules.scopePersonal')}
                  </Text>
                </View>
                {isAuthor ? (
                  <Pressable
                    onPress={() => rituals.deleteCapsule(cap.id)}
                    accessibilityRole="button"
                    accessibilityLabel={t('common.actions.delete')}
                    hitSlop={8}
                    style={styles.iconBtn}
                  >
                    <Icon name="trash" size={16} color={c.textMuted} />
                  </Pressable>
                ) : null}
              </View>
              <Text variant="heading">
                {cap.hint || t('rituals.capsules.sealedUntil', { date: formattedUnlock })}
              </Text>
              <Text variant="caption" color="textMuted" style={styles.tabular}>
                {t('rituals.capsules.sealedUntil', { date: formattedUnlock })} ·{' '}
                {t('rituals.milestones.daysLeft', { count: Math.max(1, cd.daysDelta) })}
              </Text>
            </Card>
          );
        }

        // 2. Unlocked by date, waiting to be ceremonially unsealed
        if (!cap.openedAt) {
          return (
            <Card key={cap.id} style={{ backgroundColor: c.primarySoft, borderColor: c.primary }}>
              <View style={styles.capsuleHead}>
                <View style={styles.metaInline}>
                  <Icon name="mailOpen" size={18} color={c.primary} />
                  <Text variant="label" color="primary" upper>
                    {t('rituals.capsules.readyToOpen')}
                  </Text>
                </View>
                {isAuthor ? (
                  <Pressable
                    onPress={() => rituals.deleteCapsule(cap.id)}
                    accessibilityRole="button"
                    accessibilityLabel={t('common.actions.delete')}
                    hitSlop={8}
                    style={styles.iconBtn}
                  >
                    <Icon name="trash" size={16} color={c.textMuted} />
                  </Pressable>
                ) : null}
              </View>
              <Text variant="heading">{cap.hint || formattedUnlock}</Text>
              <Button
                label={t('rituals.capsules.unsealCta')}
                loading={openingId === cap.id}
                onPress={() => unseal(cap.id)}
              />
            </Card>
          );
        }

        // 3. Unsealed keepsake letter
        return (
          <Card key={cap.id}>
            <View style={styles.capsuleHead}>
              <View style={styles.metaInline}>
                <Icon name="mailOpen" size={16} color={c.primary} />
                <Text variant="label" color="primary" upper>
                  {t('rituals.capsules.openedOn')} · {formattedUnlock}
                </Text>
              </View>
              {isAuthor ? (
                <Pressable
                  onPress={() => rituals.deleteCapsule(cap.id)}
                  accessibilityRole="button"
                  accessibilityLabel={t('common.actions.delete')}
                  hitSlop={8}
                  style={styles.iconBtn}
                >
                  <Icon name="trash" size={16} color={c.textMuted} />
                </Pressable>
              ) : null}
            </View>
            {cap.payload?.title ? (
              <Text variant="title" style={{ fontFamily: fonts.serif }}>
                {cap.payload.title}
              </Text>
            ) : cap.hint ? (
              <Text variant="heading">{cap.hint}</Text>
            ) : null}
            <Text selectable style={{ lineHeight: 26 }}>
              {cap.payload?.body ?? ''}
            </Text>
          </Card>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  section: { gap: spacing.md },
  sectionHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
    flexWrap: 'wrap',
  },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs + 2 },
  choiceBtn: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs + 2,
    borderRadius: radii.pill,
    borderWidth: 1,
    minHeight: 36,
    justifyContent: 'center',
  },
  checkRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    minHeight: 40,
  },
  milestoneRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.md,
  },
  countdownBox: {
    width: 78,
    minHeight: 74,
    borderRadius: radii.md,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.xs,
    gap: 2,
  },
  tabular: { fontVariant: ['tabular-nums'] },
  metaInline: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  iconActions: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  iconBtn: {
    minWidth: 38,
    minHeight: 38,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bucketRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  inlineAction: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    paddingHorizontal: spacing.sm + 2,
    paddingVertical: spacing.xs + 2,
    borderRadius: radii.pill,
    borderWidth: StyleSheet.hairlineWidth,
    minHeight: 36,
  },
  letterInput: {
    borderWidth: 1,
    borderRadius: radii.md,
    padding: spacing.md,
    minHeight: 140,
    fontFamily: fonts.sans,
    fontSize: 15,
    lineHeight: 22,
  },
  capsuleHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
});
