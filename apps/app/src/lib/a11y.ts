import { Platform } from 'react-native';

/**
 * ARIA attributes that react-native-web renders but React Native's types don't list yet
 * (`aria-describedby`, `aria-invalid`, `aria-level`, `aria-required`). Spread the result onto a
 * component; on iOS/Android it is empty, where the native equivalents (accessibilityHint,
 * accessibilityRole="header") are set separately.
 */
export function webAria(a: {
  describedBy?: string;
  invalid?: boolean;
  level?: number;
  required?: boolean;
  /** `aria-current="page"` for the navigation item of the page being shown. */
  current?: boolean;
}): object {
  if (Platform.OS !== 'web') return {};
  const out: Record<string, unknown> = {};
  if (a.describedBy) out['aria-describedby'] = a.describedBy;
  if (a.invalid) out['aria-invalid'] = true;
  if (a.level) out['aria-level'] = a.level;
  if (a.required) out['aria-required'] = true;
  if (a.current) out['aria-current'] = 'page';
  return out;
}

/**
 * "On/off" state of a toggle button (a calendar day, a reaction, a year chip). Web gets
 * `aria-pressed` (`aria-selected` isn't allowed on buttons); iOS/Android get the native
 * "selected" trait.
 */
export function toggleState(on: boolean): object {
  return Platform.OS === 'web' ? { 'aria-pressed': on } : { accessibilityState: { selected: on } };
}

/** A DOM/native id from React's useId (which may contain characters such as «» or :). */
export const cleanId = (id: string) => `l${id.replace(/[^a-zA-Z0-9_-]/g, '')}`;
