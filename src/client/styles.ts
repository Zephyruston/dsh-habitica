export const STYLES = `
.dsh-plugin-template-panel { display: flex; flex-direction: column; gap: 12px; max-width: 480px; padding: 16px; }
.dsh-plugin-template-panel h2 { margin: 0; font-size: 16px; font-weight: 600; }
.dsh-plugin-template-panel label { display: flex; flex-direction: column; gap: 4px; font-size: 13px; }
.dsh-plugin-template-panel input { padding: 6px 10px; border: 1px solid color-mix(in oklab, currentColor 25%, transparent); border-radius: 8px; background: transparent; color: inherit; font: inherit; }
.dsh-plugin-template-panel button { align-self: flex-start; padding: 6px 14px; border: none; border-radius: 8px; background: color-mix(in oklab, currentColor 12%, transparent); color: inherit; font: inherit; cursor: pointer; }
.dsh-plugin-template-panel p { margin: 0; font-size: 13px; line-height: 1.5; }
.dsh-plugin-template-result { font-size: 15px; font-weight: 500; }
.dsh-plugin-template-failed { color: #d64545; }
`

const STYLE_ID = 'dsh-plugin-template'

export function ensureStyles(): void {
  if (document.querySelector(`style[data-plugin-css="${STYLE_ID}"]`) !== null) return
  const tag = document.createElement('style')
  tag.dataset.pluginCss = STYLE_ID
  tag.textContent = STYLES
  document.head.appendChild(tag)
}
