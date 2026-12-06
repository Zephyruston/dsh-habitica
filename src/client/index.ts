import { createElement as h } from 'react'
import type { Context } from '@deepseek-ai/cordis'
import { PLUGIN_ID } from '../shared/habitica'
import { DICTS } from './i18n'
import { HabiticaPanel, type Translator } from './panel'
import { HabiticaSettingsFromForm, type HabiticaConfigFormFace } from './settings'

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

interface ConfigFormsFace {
  get(entryId: string): HabiticaConfigFormFace
}

export type ClientCtx = Context & {
  slots: SlotsService
  locale: LocaleService
  configForms: ConfigFormsFace
}

export const inject = ['slots', 'locale', 'configForms']

export function apply(ctx: ClientCtx): void {
  ctx.effect(() => ctx.locale.register(PLUGIN_ID, DICTS), 'dsh-habitica: dictionaries')
  const t = ctx.locale.bind(PLUGIN_ID)
  const configForm = ctx.configForms.get(PLUGIN_ID)
  ctx.slots.inject('sidebar.panellist', () =>
    ctx.slots.register(
      { name: 'sidebar.panellist', id: PLUGIN_ID, order: 40, locale: PLUGIN_ID, label: () => t('panel.title') },
      PanelIcon,
    ),
  )
  ctx.slots.inject('main', () =>
    ctx.slots.register({ name: 'main', key: PLUGIN_ID }, props => h(HabiticaPanel, { t, ...props })),
  )
  ctx.slots.inject('plugins.bundle.config', () =>
    ctx.slots.register({ name: 'plugins.bundle.config', key: PLUGIN_ID, locale: PLUGIN_ID }, props => h(HabiticaSettingsFromForm, { ...props, t, view: 'page', form: configForm })),
  )
}

function PanelIcon(): unknown {
  return h(
    'svg',
    { viewBox: '0 0 16 16', width: 16, height: 16, fill: 'none', stroke: 'currentColor', strokeWidth: 1.5 },
    h('rect', { x: 3, y: 2.5, width: 10, height: 11, rx: 2 }),
    h('path', { d: 'M5.5 8l1.8 1.8L10.8 6' }),
  )
}
