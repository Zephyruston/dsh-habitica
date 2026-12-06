export const STYLES = `
.dsh-habitica-panel { container: habitica-panel / inline-size; box-sizing: border-box; display: flex; flex: 1 1 auto; flex-direction: column; gap: 20px; min-width: 0; min-block-size: 0; overflow-x: clip; overflow-y: auto; overscroll-behavior: contain; padding: 20px; color: inherit; scrollbar-gutter: stable; --dsh-habitica-accent: #6d4bd0; --dsh-habitica-surface: color-mix(in oklab, Canvas 98%, currentColor); --dsh-habitica-surface-muted: color-mix(in oklab, Canvas 93%, currentColor); --dsh-habitica-task: color-mix(in oklab, Canvas 96%, currentColor); --dsh-habitica-border: color-mix(in oklab, currentColor 15%, Canvas); --dsh-habitica-muted: color-mix(in oklab, currentColor 62%, Canvas); --dsh-habitica-success: #2f9e68; --dsh-habitica-danger: #d64545; }
.dsh-habitica-icon { display: block; flex: none; inline-size: 100%; block-size: 100%; }
.dsh-habitica-header { display: flex; align-items: flex-start; justify-content: space-between; gap: 12px; }
.dsh-habitica-header h2 { margin: 0; font-size: 24px; font-weight: 700; letter-spacing: -0.02em; }
.dsh-habitica-user { margin: 4px 0 0; color: var(--dsh-habitica-muted); font-size: 14px; }
.dsh-habitica-button { display: inline-flex; align-items: center; justify-content: center; min-block-size: 40px; padding: 7px 16px; border: 1px solid var(--dsh-habitica-border); border-radius: 7px; background: var(--dsh-habitica-surface); color: inherit; font: inherit; font-size: 13px; font-weight: 600; line-height: 1.2; text-box: trim-both cap alphabetic; cursor: pointer; }
.dsh-habitica-button:hover:not(:disabled) { background: var(--dsh-habitica-surface-muted); }
.dsh-habitica-button:disabled { cursor: default; opacity: 0.55; }
.dsh-habitica-button:focus-visible, .dsh-habitica-column-filters button:focus-visible, .dsh-habitica-add-task input:focus-visible, .dsh-habitica-task-check:focus-visible, .dsh-habitica-habit-score:focus-visible { outline: 3px solid color-mix(in oklab, var(--dsh-habitica-accent) 65%, transparent); outline-offset: 2px; }
.dsh-habitica-setup { max-inline-size: 720px; padding: 20px; border: 1px solid var(--dsh-habitica-border); border-radius: 10px; background: var(--dsh-habitica-surface); }
.dsh-habitica-setup h3 { margin: 0; font-size: 17px; font-weight: 700; }
.dsh-habitica-setup p, .dsh-habitica-setup li { font-size: 13px; line-height: 1.65; overflow-wrap: anywhere; }
.dsh-habitica-setup p { margin: 10px 0 0; }
.dsh-habitica-setup ol { margin: 12px 0 0; padding-inline-start: 1.3rem; }
.dsh-habitica-setup li + li { margin-block-start: 8px; }
.dsh-habitica-setup-note { color: var(--dsh-habitica-muted); font-size: 12px; }
.dsh-habitica-settings { container: habitica-settings / inline-size; display: flex; flex-direction: column; gap: 14px; min-inline-size: 0; padding: 18px; border: 1px solid var(--dsh-habitica-border); border-radius: 14px; background: var(--dsh-habitica-column); --dsh-habitica-accent: #6d5bd0; --dsh-habitica-column: color-mix(in oklab, currentColor 5%, transparent); --dsh-habitica-task: color-mix(in oklab, currentColor 3%, transparent); --dsh-habitica-border: color-mix(in oklab, currentColor 13%, transparent); --dsh-habitica-muted: color-mix(in oklab, currentColor 58%, transparent); }
.dsh-habitica-settings-header h3 { margin: 0; font-size: 17px; font-weight: 700; }
.dsh-habitica-settings-header p { margin: 6px 0 0; color: var(--dsh-habitica-muted); font-size: 13px; line-height: 1.5; }
.dsh-habitica-settings-grid { display: grid; grid-template-columns: minmax(140px, 220px) minmax(0, 1fr); align-items: center; gap: 10px 14px; }
.dsh-habitica-settings-grid label { font-size: 13px; font-weight: 600; }
.dsh-habitica-settings-grid input { box-sizing: border-box; min-inline-size: 0; min-block-size: 42px; padding: 8px 10px; border: 1px solid color-mix(in oklab, currentColor 24%, transparent); border-radius: 9px; background: transparent; color: inherit; font: inherit; font-size: 14px; }
.dsh-habitica-settings-grid input:focus-visible { outline: 3px solid color-mix(in oklab, var(--dsh-habitica-accent) 65%, transparent); outline-offset: 2px; }
.dsh-habitica-settings-grid input:disabled { cursor: default; opacity: 0.6; }
.dsh-habitica-settings-hint { margin: 0; color: var(--dsh-habitica-muted); font-size: 12px; line-height: 1.5; }
.dsh-habitica-settings-save { align-self: flex-start; }
.dsh-habitica-settings-saved { margin: 0; color: #2f855a; font-size: 13px; }
@container habitica-settings (max-width: 560px) {
  .dsh-habitica-settings-grid { grid-template-columns: minmax(0, 1fr); }
  .dsh-habitica-settings-save { align-self: stretch; }
}
.dsh-habitica-stats { display: grid; grid-template-columns: repeat(auto-fit, minmax(120px, 1fr)); gap: 10px; margin: 0; }
.dsh-habitica-stats div { min-width: 0; padding: 12px 14px; border: 1px solid var(--dsh-habitica-border); border-radius: 8px; background: var(--dsh-habitica-surface); }
.dsh-habitica-stats dt { color: var(--dsh-habitica-muted); font-size: 12px; }
.dsh-habitica-stats dd { margin: 4px 0 0; font-size: 18px; font-weight: 700; overflow-wrap: anywhere; }
.dsh-habitica-columns { display: grid; grid-template-columns: minmax(0, 1fr); gap: 16px; align-items: stretch; }
.dsh-habitica-column { min-width: 0; padding: 16px; border: 1px solid var(--dsh-habitica-border); border-radius: 10px; background: var(--dsh-habitica-surface); display: flex; flex-direction: column; }
.dsh-habitica-column-header h3 { margin: 0; font-size: 20px; font-weight: 700; letter-spacing: -0.01em; }
.dsh-habitica-column-filters { display: flex; gap: 20px; margin-top: 10px; border-block-end: 1px solid var(--dsh-habitica-border); }
.dsh-habitica-column-filters button { position: relative; display: inline-flex; align-items: center; flex: none; min-block-size: 38px; padding: 0 0 10px; border: 0; background: transparent; color: var(--dsh-habitica-muted); font: inherit; font-size: 13px; line-height: 1.2; text-box: trim-both cap alphabetic; cursor: pointer; }
.dsh-habitica-column-filters button[aria-pressed="true"] { color: var(--dsh-habitica-accent); }
.dsh-habitica-column-filters button[aria-pressed="true"]::after { content: ""; position: absolute; inset: auto 0 -1px; border-block-end: 3px solid var(--dsh-habitica-accent); }
.dsh-habitica-add-task { display: flex; align-items: center; gap: 10px; min-block-size: 46px; margin: 14px 0; padding: 0 14px; border: 1px solid transparent; border-radius: 7px; background: var(--dsh-habitica-surface-muted); }
.dsh-habitica-add-task:focus-within { border-color: var(--dsh-habitica-accent); }
.dsh-habitica-add-icon { display: grid; place-items: center; flex: none; inline-size: 22px; block-size: 22px; color: var(--dsh-habitica-accent); }
.dsh-habitica-add-task input { flex: 1; min-inline-size: 0; min-block-size: 44px; border: 0; background: transparent; color: inherit; font: inherit; font-size: 14px; line-height: 1.4; text-box: trim-both cap alphabetic; }
.dsh-habitica-add-task input:focus-visible { outline: none; }
.dsh-habitica-add-task input:disabled { cursor: default; opacity: 0.6; }
.dsh-habitica-visually-hidden { position: absolute; inline-size: 1px; block-size: 1px; padding: 0; margin: -1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; border: 0; }
.dsh-habitica-empty { display: flex; flex: 1; flex-direction: column; align-items: center; justify-content: center; gap: 6px; min-block-size: 260px; padding: 28px 12px; color: var(--dsh-habitica-muted); text-align: center; }
.dsh-habitica-empty-icon { display: grid; place-items: center; inline-size: 54px; block-size: 54px; border: 1px solid var(--dsh-habitica-border); border-radius: 12px; background: var(--dsh-habitica-surface); color: var(--dsh-habitica-accent); }
.dsh-habitica-empty-icon .dsh-habitica-icon { inline-size: 24px; block-size: 24px; }
.dsh-habitica-empty p { margin: 10px 0 0; color: inherit; font-size: 15px; font-weight: 650; }
.dsh-habitica-empty > span:last-child { max-inline-size: 250px; font-size: 12px; line-height: 1.7; }
.dsh-habitica-task-list { display: flex; flex: 1; flex-direction: column; align-content: start; gap: 10px; margin: 0; padding: 0; list-style: none; }
.dsh-habitica-task { display: flex; align-items: center; gap: 12px; min-inline-size: 0; min-block-size: 60px; padding: 10px 12px; border: 1px solid var(--dsh-habitica-border); border-radius: 8px; background: var(--dsh-habitica-task); box-shadow: 0 1px 2px color-mix(in oklab, currentColor 5%, transparent); }
.dsh-habitica-task-main { display: flex; flex: 1; flex-direction: column; gap: 3px; min-inline-size: 0; }
.dsh-habitica-task-text { font-size: 14px; font-weight: 500; line-height: 1.4; overflow-wrap: anywhere; }
.dsh-habitica-task-notes, .dsh-habitica-task-date { margin: 0; color: var(--dsh-habitica-muted); font-size: 12px; line-height: 1.4; overflow-wrap: anywhere; }
.dsh-habitica-task.is-complete .dsh-habitica-task-text { color: var(--dsh-habitica-muted); text-decoration: line-through; }
.dsh-habitica-task-value { display: inline-flex; flex: none; align-items: center; gap: 4px; min-inline-size: 42px; justify-content: flex-end; color: var(--dsh-habitica-muted); font-size: 13px; line-height: 1.2; font-variant-numeric: tabular-nums; }
.dsh-habitica-task-value .dsh-habitica-icon { inline-size: 14px; block-size: 14px; }
.dsh-habitica-reward-task .dsh-habitica-task-value { color: var(--dsh-habitica-accent); font-weight: 650; }
.dsh-habitica-task-check { display: grid; place-items: center; flex: none; inline-size: 40px; block-size: 40px; padding: 0; border: 2px solid color-mix(in oklab, currentColor 26%, Canvas); border-radius: 50%; background: var(--dsh-habitica-surface); color: #fff; cursor: pointer; }
.dsh-habitica-task-check .dsh-habitica-icon { inline-size: 20px; block-size: 20px; }
.dsh-habitica-task-check:hover:not([aria-disabled="true"]) { border-color: var(--dsh-habitica-accent); }
.dsh-habitica-task-check[aria-pressed="true"] { border-color: var(--dsh-habitica-accent); background: var(--dsh-habitica-accent); }
.dsh-habitica-habit-score { display: grid; place-items: center; flex: none; inline-size: 40px; block-size: 40px; padding: 0; border: 0; border-radius: 50%; color: #fff; cursor: pointer; }
.dsh-habitica-habit-score .dsh-habitica-icon { inline-size: 22px; block-size: 22px; }
.dsh-habitica-score-up { background: var(--dsh-habitica-success); }
.dsh-habitica-score-down { background: var(--dsh-habitica-danger); }
.dsh-habitica-task-check[aria-disabled="true"], .dsh-habitica-habit-score[aria-disabled="true"] { cursor: default; opacity: 0.5; }
.dsh-habitica-status, .dsh-habitica-error { margin: 0; font-size: 13px; line-height: 1.5; }
.dsh-habitica-status { color: var(--dsh-habitica-muted); }
.dsh-habitica-error { color: #d64545; }
.dsh-habitica-error-code { margin-inline-end: 8px; font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 11px; font-weight: 700; }
@container habitica-panel (min-width: 720px) {
  .dsh-habitica-columns { grid-template-columns: repeat(2, minmax(0, 1fr)); }
}
@container habitica-panel (min-width: 980px) {
  .dsh-habitica-columns { grid-template-columns: repeat(3, minmax(0, 1fr)); }
}
@container habitica-panel (min-width: 1040px) {
  .dsh-habitica-columns { grid-template-columns: repeat(4, minmax(0, 1fr)); }
}
@container habitica-panel (max-width: 520px) {
  .dsh-habitica-panel { padding: 14px; }
  .dsh-habitica-header { flex-wrap: wrap; }
  .dsh-habitica-column-filters { gap: 10px; }
}
`

const STYLE_ID = 'dsh-habitica'

export function ensureStyles(): void {
  if (document.querySelector(`style[data-plugin-css="${STYLE_ID}"]`) !== null) return
  const tag = document.createElement('style')
  tag.dataset.pluginCss = STYLE_ID
  tag.textContent = STYLES
  document.head.appendChild(tag)
}
