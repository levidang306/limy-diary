import { colors } from '@limy/design';
import { Platform } from 'react-native';

/**
 * Web: a clear keyboard focus ring (WCAG 2.4.7) in the theme's colour — the browser default is a
 * thin line that disappears on the rose buttons. Only for keyboard focus (`:focus-visible`), so
 * mouse and touch users don't see it. Text fields keep their own focus border instead.
 */
export function installFocusStyle() {
  if (Platform.OS !== 'web' || typeof document === 'undefined') return;
  if (document.getElementById('limy-focus-style')) return;
  const style = document.createElement('style');
  style.id = 'limy-focus-style';
  style.textContent = `
:root { --limy-focus: ${colors.light.primary}; }
@media (prefers-color-scheme: dark) { :root { --limy-focus: ${colors.dark.primary}; } }
:focus-visible { outline: 3px solid var(--limy-focus) !important; outline-offset: 2px; }
input:focus-visible, textarea:focus-visible { outline: none !important; }
`;
  document.head.appendChild(style);
}
