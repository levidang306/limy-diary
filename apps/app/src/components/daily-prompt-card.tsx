import {
  getDailyPrompt,
  getPromptById,
  getPromptText,
  getRandomPrompt,
  type CouplePrompt,
  type PromptCategory,
} from '@limy/contracts';
import { router } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';

import { useCouple } from '@/couple/couple-store';
import { useDiary } from '@/diary/diary-store';
import { useI18n } from '@/i18n';
import { today } from '@/lib/dates';
import { useRituals } from '@/rituals/rituals-store';
import { fonts, radii, spacing, useTheme } from '@/theme';

import { Button } from './button';
import { Card } from './card';
import { Icon } from './icon';
import { Notice } from './notice';
import { Text } from './text';

const CATEGORIES: readonly ('all' | PromptCategory)[] = [
  'all',
  'ldr',
  'daily',
  'memory',
  'gratitude',
  'deep',
  'fun',
];

export interface DailyPromptCardProps {
  initialPrompt?: CouplePrompt;
  variant?: 'home' | 'writer';
  onUsePrompt?: (prompt: CouplePrompt) => void;
  onSelectPrompt?: (prompt: CouplePrompt) => void;
  onDismiss?: () => void;
  style?: StyleProp<ViewStyle>;
}

export function DailyPromptCard({
  initialPrompt,
  variant = 'home',
  onUsePrompt,
  onSelectPrompt,
  onDismiss,
  style,
}: DailyPromptCardProps) {
  const { c, scheme } = useTheme();
  const { t, locale } = useI18n();
  const couple = useCouple();
  const diary = useDiary();
  const rituals = useRituals();

  const todayStr = today();
  const paired = couple.status === 'active' && !!couple.partner;
  const partnerName = couple.partner?.displayName ?? t('common.people.yourPartner');
  const qStatus = rituals.dailyQuestion;

  const [category, setCategory] = useState<'all' | PromptCategory>('all');
  const [prompt, setPrompt] = useState<CouplePrompt>(() => initialPrompt ?? getDailyPrompt(todayStr));
  const [composing, setComposing] = useState(false);
  const [answerText, setAnswerText] = useState('');
  const [saving, setSaving] = useState(false);
  const [savedEntry, setSavedEntry] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  // Sync displayed prompt with today's server promptId once partner or caller answered.
  useEffect(() => {
    if (variant !== 'home' || !qStatus?.promptId) return;
    const matched = getPromptById(qStatus.promptId);
    if (matched) setPrompt(matched);
  }, [variant, qStatus?.promptId]);

  const handleShuffle = useCallback(() => {
    const next = getRandomPrompt({
      excludeId: prompt.id,
      ...(category !== 'all' ? { category } : {}),
    });
    setPrompt(next);
    onSelectPrompt?.(next);
  }, [prompt.id, category, onSelectPrompt]);

  const selectCategory = useCallback(
    (cat: 'all' | PromptCategory) => {
      setCategory(cat);
      const next = getRandomPrompt({
        excludeId: prompt.id,
        ...(cat !== 'all' ? { category: cat } : {}),
      });
      setPrompt(next);
      onSelectPrompt?.(next);
    },
    [prompt.id, onSelectPrompt],
  );

  const categoryLabel = (cat: 'all' | PromptCategory) =>
    t(`rituals.dailyQuestion.categories.${cat}` as const);

  const promptText = getPromptText(prompt, locale);

  async function handleSubmitAnswer() {
    const trimmed = answerText.trim();
    if (!trimmed) return;
    setSaving(true);
    setErr(null);
    try {
      await rituals.submitDailyAnswer(todayStr, prompt.id, { v: 1, text: trimmed });
      setComposing(false);
    } catch (e) {
      setErr(e instanceof Error ? e.message : t('common.genericError'));
    } finally {
      setSaving(false);
    }
  }

  async function handleSaveToDiary() {
    if (!qStatus?.bothAnswered || !qStatus.myAnswer?.payload || !qStatus.partnerAnswer?.payload) {
      return;
    }
    setSaving(true);
    setErr(null);
    try {
      const id = await diary.newEntryId();
      const body = [
        `${t('rituals.dailyQuestion.yourAnswer')}:`,
        qStatus.myAnswer.payload.text,
        '',
        `${partnerName}:`,
        qStatus.partnerAnswer.payload.text,
      ].join('\n');
      await diary.save({
        id,
        scope: 'SHARED',
        status: 'PUBLISHED',
        occurredOn: todayStr,
        payload: { v: 1, title: promptText, body },
      });
      setSavedEntry(true);
    } catch (e) {
      setErr(e instanceof Error ? e.message : t('common.genericError'));
    } finally {
      setSaving(false);
    }
  }

  // ---- Writer variant (compact editorial prompt card above editor) ----
  if (variant === 'writer') {
    return (
      <View
        style={[
          styles.writerContainer,
          {
            backgroundColor: scheme === 'light' ? c.primarySoft : c.surfaceMuted,
            borderColor: c.border,
          },
          style,
        ]}
      >
        <View style={styles.headerRow}>
          <View style={styles.eyebrowRow}>
            <Icon name="sparkles" size={14} color={c.primary} />
            <Text variant="label" color="primary" upper>
              {t('rituals.dailyQuestion.eyebrow')} · {categoryLabel(prompt.category)}
            </Text>
          </View>
          <View style={styles.headerActions}>
            <Pressable
              onPress={handleShuffle}
              accessibilityRole="button"
              accessibilityLabel={t('rituals.dailyQuestion.shuffle')}
              hitSlop={8}
              style={({ pressed }) => [styles.textAction, pressed && { opacity: 0.65 }]}
            >
              <Icon name="refresh" size={14} color={c.primary} />
              <Text variant="caption" color="primary">
                {t('rituals.dailyQuestion.shuffle')}
              </Text>
            </Pressable>
            {onDismiss ? (
              <Pressable
                onPress={onDismiss}
                accessibilityRole="button"
                accessibilityLabel={t('diary.write.prompts.hide')}
                hitSlop={8}
                style={({ pressed }) => [pressed && { opacity: 0.6 }]}
              >
                <Icon name="close" size={16} color={c.textMuted} />
              </Pressable>
            ) : null}
          </View>
        </View>

        <Text style={[styles.promptQuote, { fontFamily: fonts.serif, color: c.text }]}>
          “{promptText}”
        </Text>

        {onUsePrompt ? (
          <View style={{ alignItems: 'flex-start' }}>
            <Button
              label={t('diary.write.prompts.useIdea')}
              variant="secondary"
              onPress={() => onUsePrompt(prompt)}
            />
          </View>
        ) : null}
      </View>
    );
  }

  // ---- Home Screen Mutual Daily Question Ritual ----
  const canShuffle = !qStatus?.myAnswer && !qStatus?.partnerAnswered;

  return (
    <Card style={style as ViewStyle | undefined}>
      <View style={styles.headerRow}>
        <View style={styles.eyebrowRow}>
          <Icon name="sparkles" size={15} color={c.primary} />
          <Text variant="label" color="primary" upper>
            {t('rituals.dailyQuestion.eyebrow')} · {categoryLabel(prompt.category)}
          </Text>
        </View>
        {canShuffle ? (
          <Pressable
            onPress={handleShuffle}
            accessibilityRole="button"
            accessibilityLabel={t('rituals.dailyQuestion.shuffle')}
            hitSlop={8}
            style={({ pressed }) => [styles.textAction, pressed && { opacity: 0.65 }]}
          >
            <Icon name="refresh" size={14} color={c.primary} />
            <Text variant="caption" color="primary">
              {t('rituals.dailyQuestion.shuffle')}
            </Text>
          </Pressable>
        ) : null}
      </View>

      {canShuffle ? (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.categoryRow}
        >
          {CATEGORIES.map((cat) => {
            const active = category === cat;
            return (
              <Pressable
                key={cat}
                onPress={() => selectCategory(cat)}
                accessibilityRole="tab"
                accessibilityState={{ selected: active }}
                style={({ pressed }) => [
                  styles.catLink,
                  active && { borderBottomColor: c.primary, borderBottomWidth: 2 },
                  pressed && { opacity: 0.7 },
                ]}
              >
                <Text
                  variant="caption"
                  color={active ? 'primary' : 'textMuted'}
                  style={active ? { fontWeight: '600' } : undefined}
                >
                  {categoryLabel(cat)}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>
      ) : null}

      <Text style={[styles.homePromptText, { fontFamily: fonts.serif, color: c.text }]}>
        “{promptText}”
      </Text>

      {err ? <Notice tone="error">{err}</Notice> : null}

      {!paired ? (
        <View style={styles.footerRow}>
          <Button
            label={t('rituals.dailyQuestion.writePromptInstead')}
            variant="secondary"
            onPress={() =>
              onUsePrompt ? onUsePrompt(prompt) : router.push(`/diary/write?promptId=${prompt.id}`)
            }
          />
        </View>
      ) : qStatus?.bothAnswered ? (
        <View style={styles.revealWrap}>
          <View style={styles.eyebrowRow}>
            <Icon name="unlock" size={14} color={c.primary} />
            <Text variant="label" color="primary" upper>
              {t('rituals.dailyQuestion.bothUnlocked')}
            </Text>
          </View>

          <View style={[styles.answerBox, { backgroundColor: c.surfaceMuted, borderColor: c.border }]}>
            <Text variant="label" color="textMuted" upper>
              {t('rituals.dailyQuestion.yourAnswer')}
            </Text>
            <Text>{qStatus.myAnswer?.payload?.text ?? ''}</Text>
          </View>

          <View
            style={[
              styles.answerBox,
              {
                backgroundColor: scheme === 'light' ? c.primarySoft : c.surfaceMuted,
                borderColor: c.border,
              },
            ]}
          >
            <Text variant="label" color="primary" upper>
              {t('rituals.dailyQuestion.partnerAnswer', { name: partnerName })}
            </Text>
            <Text>{qStatus.partnerAnswer?.payload?.text ?? ''}</Text>
          </View>

          <View style={styles.revealActions}>
            <Button
              label={
                savedEntry
                  ? t('rituals.dailyQuestion.savedToDiary')
                  : t('rituals.dailyQuestion.saveToDiary')
              }
              variant={savedEntry ? 'secondary' : 'primary'}
              disabled={savedEntry}
              loading={saving}
              onPress={handleSaveToDiary}
            />
          </View>
        </View>
      ) : composing ? (
        <View style={styles.composeWrap}>
          <TextInput
            value={answerText}
            onChangeText={setAnswerText}
            placeholder={t('rituals.dailyQuestion.placeholder')}
            placeholderTextColor={c.textMuted}
            multiline
            maxLength={4000}
            style={[
              styles.answerInput,
              { borderColor: c.border, backgroundColor: c.background, color: c.text },
            ]}
          />
          <View style={styles.composeActions}>
            <Button
              label={t('common.actions.cancel')}
              variant="secondary"
              onPress={() => setComposing(false)}
            />
            <View style={{ flex: 1 }}>
              <Button
                label={t('rituals.dailyQuestion.submit')}
                loading={saving}
                disabled={!answerText.trim()}
                onPress={handleSubmitAnswer}
              />
            </View>
          </View>
        </View>
      ) : qStatus?.myAnswer ? (
        <View style={styles.waitingWrap}>
          <View style={[styles.answerBox, { backgroundColor: c.surfaceMuted, borderColor: c.border }]}>
            <Text variant="label" color="textMuted" upper>
              {t('rituals.dailyQuestion.yourAnswer')}
            </Text>
            <Text>{qStatus.myAnswer.payload?.text ?? ''}</Text>
          </View>
          <View style={styles.statusLine}>
            <Icon name="lock" size={14} color={c.textMuted} />
            <Text variant="caption" color="textMuted" style={{ flex: 1 }}>
              {t('rituals.dailyQuestion.waitingForPartner', { name: partnerName })}
            </Text>
          </View>
          <View style={{ alignItems: 'flex-start' }}>
            <Pressable
              onPress={() => {
                setAnswerText(qStatus.myAnswer?.payload?.text ?? '');
                setComposing(true);
              }}
              hitSlop={8}
            >
              <Text variant="caption" color="primary">
                {t('rituals.dailyQuestion.editAnswer')}
              </Text>
            </Pressable>
          </View>
        </View>
      ) : (
        <View style={styles.waitingWrap}>
          {qStatus?.partnerAnswered ? (
            <View style={styles.statusLine}>
              <Icon name="heartFilled" size={14} color={c.primary} />
              <Text variant="caption" color="primary" style={{ flex: 1, fontWeight: '600' }}>
                {t('rituals.dailyQuestion.partnerAnsweredPrompt', { name: partnerName })}
              </Text>
            </View>
          ) : null}
          <Button
            label={t('rituals.dailyQuestion.answerCta')}
            onPress={() => {
              setAnswerText('');
              setComposing(true);
            }}
          />
        </View>
      )}
    </Card>
  );
}

const styles = StyleSheet.create({
  writerContainer: {
    borderRadius: radii.md,
    padding: spacing.md,
    borderWidth: StyleSheet.hairlineWidth,
    gap: spacing.sm,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  eyebrowRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    flexShrink: 1,
  },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  textAction: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingVertical: 4,
  },
  categoryRow: {
    gap: spacing.md,
    paddingVertical: 2,
  },
  catLink: {
    paddingBottom: 4,
  },
  promptQuote: {
    fontSize: 16,
    lineHeight: 24,
    fontStyle: 'italic',
  },
  homePromptText: {
    fontSize: 19,
    lineHeight: 28,
    fontStyle: 'italic',
    paddingVertical: spacing.xs,
  },
  footerRow: {
    marginTop: spacing.xs,
  },
  composeWrap: {
    gap: spacing.sm,
    marginTop: spacing.xs,
  },
  answerInput: {
    borderWidth: 1,
    borderRadius: radii.md,
    padding: spacing.md,
    minHeight: 92,
    textAlignVertical: 'top',
    fontFamily: fonts.sans,
    fontSize: 15,
    lineHeight: 22,
  },
  composeActions: {
    flexDirection: 'row',
    gap: spacing.sm,
    alignItems: 'center',
  },
  waitingWrap: {
    gap: spacing.sm,
    marginTop: spacing.xs,
  },
  statusLine: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs + 2,
  },
  revealWrap: {
    gap: spacing.sm,
    marginTop: spacing.xs,
  },
  answerBox: {
    borderRadius: radii.md,
    borderWidth: StyleSheet.hairlineWidth,
    padding: spacing.md,
    gap: spacing.xs,
  },
  revealActions: {
    marginTop: spacing.xs,
  },
});
