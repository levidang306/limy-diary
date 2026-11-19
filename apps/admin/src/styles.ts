import { colors, fontFamilies, radii } from '@limy/design';

/** Design tokens as CSS variables so the admin shares Limy's palette (light theme: an internal desk tool). */
const c = colors.light;
const css = `
:root {
  color-scheme: light;
  --bg: ${c.background}; --surface: ${c.surface}; --muted: ${c.surfaceMuted}; --border: ${c.border};
  --text: ${c.text}; --text-muted: ${c.textMuted}; --primary: ${c.primary}; --primary-pressed: ${c.primaryPressed};
  --primary-soft: ${c.primarySoft}; --success: #4F7A4B; --warning: #9A6A12; --danger: ${c.danger};
  --radius: ${radii.lg}px;
  /* Chart series (validated: scripts/validate_palette.js, surface ${c.surface}) */
  --series-1: #C8566E; --series-2: #2a78d6; --grid: #EFE4D8;
}
* { box-sizing: border-box; }
html, body { margin: 0; background: var(--bg); color: var(--text); font: 14px/1.5 ${fontFamilies.sansFallback}; }
h1, h2, h3 { font-family: ${fontFamilies.serifFallback}; font-weight: 600; margin: 0; }
h2 { font-size: 26px; } h3 { font-size: 17px; margin-bottom: 10px; }
a { color: var(--primary-pressed); }
button, input, select, textarea { font: inherit; color: inherit; }
.sr-only { position: absolute; width: 1px; height: 1px; padding: 0; margin: -1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; border: 0; }
:focus-visible { outline: 2px solid var(--primary); outline-offset: 2px; }

.layout { display: flex; min-height: 100vh; }
.sidebar { width: 228px; flex-shrink: 0; background: var(--surface); border-right: 1px solid var(--border);
  padding: 22px 12px; display: flex; flex-direction: column; gap: 2px; position: sticky; top: 0; height: 100vh; }
.brand { padding: 0 12px 18px; }
.brand h1 { font-size: 24px; } .brand small { color: var(--text-muted); }
.nav { display: block; width: 100%; text-align: left; border: 0; background: none; padding: 8px 12px;
  border-radius: 12px; color: var(--text-muted); cursor: pointer; text-decoration: none; }
.nav:hover { background: var(--muted); color: var(--text); }
.nav[aria-current='page'] { background: var(--primary-soft); color: var(--text); font-weight: 600; }
.whoami { margin-top: auto; padding: 12px; border-top: 1px solid var(--border); font-size: 13px; }
.whoami div { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
main { flex: 1; min-width: 0; padding: 28px 32px 64px; max-width: 1180px; }
.page-head { display: flex; align-items: flex-end; justify-content: space-between; gap: 16px; margin-bottom: 18px; flex-wrap: wrap; }
.page-head p { margin: 4px 0 0; }

.card { background: var(--surface); border: 1px solid var(--border); border-radius: var(--radius); padding: 18px 20px; }
.stack { display: flex; flex-direction: column; gap: 16px; }
.grid { display: grid; gap: 16px; grid-template-columns: repeat(auto-fit, minmax(240px, 1fr)); }
.grid-2 { display: grid; gap: 16px; grid-template-columns: repeat(auto-fit, minmax(380px, 1fr)); }
.row { display: flex; gap: 10px; align-items: center; flex-wrap: wrap; }
.spread { display: flex; justify-content: space-between; align-items: center; gap: 12px; }
.muted { color: var(--text-muted); } .small { font-size: 12.5px; }
.mono { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 12.5px; }

.tile { background: var(--surface); border: 1px solid var(--border); border-radius: var(--radius); padding: 16px 18px; }
.tile .label { color: var(--text-muted); font-size: 12.5px; }
.tile .value { font-family: ${fontFamilies.serifFallback}; font-size: 30px; font-weight: 600; line-height: 1.2; margin: 2px 0; }
.tile .sub { color: var(--text-muted); font-size: 12.5px; }

.btn { border: 1px solid var(--border); background: var(--surface); border-radius: 999px; padding: 7px 16px;
  cursor: pointer; font-weight: 600; }
.btn:hover:not(:disabled) { background: var(--muted); }
.btn:disabled { opacity: .5; cursor: not-allowed; }
.btn.primary { background: var(--primary); border-color: var(--primary); color: #fff; }
.btn.primary:hover:not(:disabled) { background: var(--primary-pressed); }
.btn.danger { color: var(--danger); border-color: #E7B9B3; }
.btn.small { padding: 4px 12px; font-size: 13px; }
.link { border: 0; background: none; color: var(--primary-pressed); cursor: pointer; padding: 0; text-decoration: underline; }

label.field { display: flex; flex-direction: column; gap: 4px; font-weight: 600; font-size: 13px; }
.input, select.input, textarea.input { border: 1px solid var(--border); background: #fff; border-radius: 12px;
  padding: 8px 12px; font-weight: 400; min-width: 0; }
textarea.input { resize: vertical; min-height: 80px; }

table.data { border-collapse: collapse; width: 100%; }
table.data th { text-align: left; font-size: 12px; font-weight: 600; color: var(--text-muted); padding: 8px 10px;
  border-bottom: 1px solid var(--border); white-space: nowrap; }
table.data td { padding: 9px 10px; border-bottom: 1px solid var(--grid); vertical-align: top; }
table.data tr.click { cursor: pointer; } table.data tr.click:hover td { background: var(--bg); }
table.data td.num, table.data th.num { text-align: right; font-variant-numeric: tabular-nums; }
.table-wrap { overflow-x: auto; }

dl.facts { display: grid; grid-template-columns: max-content 1fr; gap: 6px 18px; margin: 0; }
dl.facts dt { color: var(--text-muted); } dl.facts dd { margin: 0; overflow-wrap: anywhere; }

.badge { display: inline-flex; align-items: center; gap: 5px; border-radius: 999px; padding: 1px 9px;
  font-size: 12px; font-weight: 600; border: 1px solid; white-space: nowrap; }
.badge::before { content: ''; width: 6px; height: 6px; border-radius: 50%; background: currentColor; }
.badge.good { color: var(--success); border-color: #C7D8C4; background: #F1F6EF; }
.badge.warn { color: var(--warning); border-color: #EBD3A6; background: #FBF4E6; }
.badge.bad { color: var(--danger); border-color: #E7B9B3; background: #FBEDEA; }
.badge.neutral { color: var(--text-muted); border-color: var(--border); background: var(--bg); }

.notice { border-radius: var(--radius); padding: 12px 16px; background: var(--muted); border: 1px solid var(--border); }
.notice.error { background: #FBEDEA; border-color: #E7B9B3; color: #8A2A1F; }
.notice.success { background: #F1F6EF; border-color: #C7D8C4; color: #3B5E38; }

.tabs { display: flex; gap: 4px; border-bottom: 1px solid var(--border); margin-bottom: 14px; flex-wrap: wrap; }
.tab { border: 0; background: none; padding: 8px 14px; cursor: pointer; color: var(--text-muted); border-bottom: 2px solid transparent; margin-bottom: -1px; }
.tab[aria-pressed='true'] { color: var(--text); border-bottom-color: var(--primary); font-weight: 600; }

.dialog::backdrop { background: rgba(59,47,47,.35); }
.dialog { border: 0; color: var(--text); max-height: calc(100% - 32px); background: var(--surface); border-radius: var(--radius); padding: 22px; width: min(460px, 100%);
  box-shadow: 0 12px 40px rgba(59,47,47,.25); display: flex; flex-direction: column; gap: 14px; }

.meter { height: 8px; border-radius: 999px; background: var(--muted); overflow: hidden; }
.meter > span { display: block; height: 100%; background: var(--series-1); border-radius: 999px; }

.auth { min-height: 100vh; display: grid; place-items: center; padding: 24px; }
.auth h1 { font-size: 26px; }
.auth .card { width: min(420px, 100%); display: flex; flex-direction: column; gap: 14px; padding: 28px; }
.qr { background: #fff; border: 1px solid var(--border); border-radius: 12px; padding: 10px; width: 196px; height: 196px; align-self: center; }

.chart { position: relative; }
.chart svg { display: block; width: 100%; overflow: visible; }
.chart .tick { fill: var(--text-muted); font-size: 11px; }
.legend { display: flex; gap: 14px; flex-wrap: wrap; font-size: 12.5px; margin-bottom: 6px; color: var(--text); }
.legend i { display: inline-block; width: 10px; height: 10px; border-radius: 3px; margin-right: 6px; vertical-align: -1px; }
.tooltip { position: absolute; pointer-events: none; background: var(--text); color: #fff; border-radius: 10px;
  padding: 7px 10px; font-size: 12.5px; white-space: nowrap; transform: translate(-50%, calc(-100% - 10px)); z-index: 2; }
.tooltip i { display: inline-block; width: 8px; height: 8px; border-radius: 2px; margin-right: 6px; }
.hbar { display: grid; grid-template-columns: 110px 1fr 52px; align-items: center; gap: 10px; padding: 3px 0; }
.hbar .track { height: 14px; }
.hbar .track span { display: block; height: 100%; min-width: 2px; background: var(--series-1); border-radius: 0 4px 4px 0; }

@media (max-width: 760px) {
  .layout { flex-direction: column; }
  .sidebar { width: auto; height: auto; position: static; flex-direction: row; flex-wrap: wrap; padding: 12px; }
  .brand { width: 100%; padding-bottom: 6px; } .nav { width: auto; } .whoami { width: 100%; margin-top: 8px; }
  main { padding: 20px 16px 48px; }
  .grid-2 { grid-template-columns: 1fr; }
}
`;
const style = document.createElement('style');
style.textContent = css;
document.head.appendChild(style);
