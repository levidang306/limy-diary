import { colors, fontFamilies, radii } from '@limy/design';

/** Inject design tokens as CSS variables so the admin shares Limy's palette (light theme only). */
const c = colors.light;
const css = `
:root {
  --bg: ${c.background}; --surface: ${c.surface}; --muted: ${c.surfaceMuted}; --border: ${c.border};
  --text: ${c.text}; --text-muted: ${c.textMuted}; --primary: ${c.primary}; --primary-soft: ${c.primarySoft};
  --success: ${c.success}; --danger: ${c.danger}; --radius: ${radii.lg}px;
}
* { box-sizing: border-box; }
body { margin: 0; background: var(--bg); color: var(--text); font: 15px/1.5 ${fontFamilies.sansFallback}; }
h1, h2 { font-family: ${fontFamilies.serifFallback}; font-weight: 600; margin: 0 0 4px; }
.layout { display: flex; min-height: 100vh; }
.sidebar { width: 232px; background: var(--surface); border-right: 1px solid var(--border); padding: 24px 12px; }
.sidebar h1 { padding: 0 12px; font-size: 22px; }
.sidebar small { display: block; padding: 0 12px 20px; color: var(--text-muted); }
.nav { display: block; width: 100%; text-align: left; border: 0; background: none; padding: 9px 12px; border-radius: 12px; color: var(--text-muted); font: inherit; cursor: pointer; }
.nav:hover { background: var(--muted); }
.nav[aria-current='page'] { background: var(--primary-soft); color: var(--text); font-weight: 600; }
main { flex: 1; padding: 32px; max-width: 960px; }
.card { background: var(--surface); border: 1px solid var(--border); border-radius: var(--radius); padding: 20px; margin-top: 16px; }
.muted { color: var(--text-muted); }
.ok { color: var(--success); font-weight: 600; } .down { color: var(--danger); font-weight: 600; }
table { border-collapse: collapse; width: 100%; } td { padding: 6px 0; border-bottom: 1px solid var(--border); }
td:first-child { color: var(--text-muted); width: 40%; }
`;
const style = document.createElement('style');
style.textContent = css;
document.head.appendChild(style);
