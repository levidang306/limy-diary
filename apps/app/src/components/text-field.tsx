import { useId, useState, type ComponentRef, type Ref } from 'react';
import { Pressable, StyleSheet, TextInput, View, type TextInputProps } from 'react-native';

import { useI18n } from '@/i18n';
import { cleanId, webAria } from '@/lib/a11y';
import { fonts, radii, spacing, typeScale, useTheme } from '@/theme';

import { Text } from './text';

export type TextFieldHandle = ComponentRef<typeof TextInput>;

type Props = TextInputProps & {
  label: string;
  error?: string;
  hint?: string;
  secure?: boolean;
  ref?: Ref<TextFieldHandle>;
};

/** Labelled input with inline error, large touch target and optional show/hide for passwords. */
export function TextField({ label, error, hint, secure, style, ref, ...rest }: Props) {
  const { c } = useTheme();
  const { t } = useI18n();
  const [focused, setFocused] = useState(false);
  const [hidden, setHidden] = useState(true);
  const id = cleanId(useId());
  const note = error ?? hint;
  const borderColor = error ? c.danger : focused ? c.primary : c.border;
  return (
    <View style={{ gap: spacing.xs }}>
      <Text variant="label" color="textMuted" upper nativeID={`${id}-label`}>
        {label}
      </Text>
      <View style={[styles.box, { borderColor, backgroundColor: c.surface }]}>
        <TextInput
          ref={ref}
          accessibilityLabel={label}
          accessibilityHint={note}
          aria-labelledby={`${id}-label`}
          {...webAria({ describedBy: note ? `${id}-note` : undefined, invalid: !!error })}
          placeholderTextColor={c.textMuted}
          secureTextEntry={secure && hidden}
          onFocus={(e) => {
            setFocused(true);
            rest.onFocus?.(e);
          }}
          onBlur={(e) => {
            setFocused(false);
            rest.onBlur?.(e);
          }}
          style={[
            styles.input,
            { color: c.text, fontFamily: fonts.sans, fontSize: typeScale.body.fontSize },
            style,
          ]}
          {...rest}
        />
        {secure ? (
          <Pressable
            onPress={() => setHidden((h) => !h)}
            accessibilityRole="button"
            accessibilityLabel={t(hidden ? 'auth.fields.showPassword' : 'auth.fields.hidePassword')}
            hitSlop={8}
            style={styles.toggle}
          >
            <Text variant="label" color="primary" upper>
              {t(hidden ? 'common.actions.show' : 'common.actions.hide')}
            </Text>
          </Pressable>
        ) : null}
      </View>
      {error ? (
        <Text
          variant="caption"
          color="danger"
          nativeID={`${id}-note`}
          accessibilityLiveRegion="polite"
          aria-live="polite"
        >
          {error}
        </Text>
      ) : hint ? (
        <Text variant="caption" color="textMuted" nativeID={`${id}-note`}>
          {hint}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  box: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1.5,
    borderRadius: radii.md,
    minHeight: 50,
  },
  input: {
    flex: 1,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    outlineStyle: 'none',
  } as never,
  toggle: { paddingHorizontal: spacing.lg, paddingVertical: spacing.md },
});
