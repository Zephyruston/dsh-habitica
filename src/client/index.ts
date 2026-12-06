import { createElement as h } from 'react'
import type { Context } from '@deepseek-ai/cordis'
import { PLUGIN_ID } from '../shared/greeting'
import { DICTS } from './i18n'
import { GreetingPanel, type Translator } from './panel'

interface LocaleService {
  register(ns: string, dicts: Record<string, Record<string, string>>): () => void
  bind(ns: string): Translator
}

interface SlotRegistration {
  name: string
  id?: string
  key?: string
  order?: number
  locale?: string
  label?: () => string
  inject?: (sessionId?: string) => unknown
}

interface SlotsService {
  inject(name: string, callback: () => unknown): unknown
  register(registration: SlotRegistration, component: (props: Record<string, unknown>) => unknown): unknown
}

export type ClientCtx = Context & {
  slots: SlotsService
  locale: LocaleService
}

export const inject = ['slots', 'locale']

export function apply(ctx: ClientCtx): void {
  ctx.effect(() => ctx.locale.register(PLUGIN_ID, DICTS), 'dsh-plugin-template: dictionaries')
  const t = ctx.locale.bind(PLUGIN_ID)
  ctx.slots.inject('sidebar.panellist', () =>
    ctx.slots.register(
      { name: 'sidebar.panellist', id: PLUGIN_ID, order: 40, locale: PLUGIN_ID, label: () => t('panel.title') },
      PanelIcon,
    ),
  )
  ctx.slots.inject('main', () =>
    ctx.slots.register({ name: 'main', key: PLUGIN_ID }, props => h(GreetingPanel, { t, ...props })),
  )
}

function PanelIcon(): unknown {
  return h(
    'svg',
    { viewBox: '0 0 16 16', width: 16, height: 16, fill: 'none', stroke: 'currentColor', strokeWidth: 1.5 },
    h('circle', { cx: 8, cy: 8, r: 6 }),
    h('path', { d: 'M5 9c1-2 5-2 6 0' }),
  )
}
