import type { Context } from '@deepseek-ai/cordis'
import type {} from '@deepseek-ai/dsh-host-webserver'
import { PLUGIN_ID } from '../shared/habitica'
import { Config, legacyHabiticaConfig } from './config'
import { DynamicHabiticaApi } from './habitica'
import { createHabiticaRoute } from './route'
import { HabiticaConfigStore } from './store'
import { createHabiticaTools } from './tools'

export const name = PLUGIN_ID
export const inject = ['tools', 'webServer']
export { Config }

export function apply(ctx: Context, config: Config): void {
  const store = new HabiticaConfigStore()
  store.migrateLegacy(legacyHabiticaConfig(config))
  const client = new DynamicHabiticaApi(store)
  ctx.effect(
    () => {
      const disposers = createHabiticaTools(client, () => store.read().taskLimit).map(definition => ctx.tools.register(definition))
      return () => {
        for (const dispose of disposers) dispose()
      }
    },
    'dsh-habitica: model tools',
  )
  ctx.effect(() => ctx.webServer.register(createHabiticaRoute(client, store)), 'dsh-habitica: API route')
}
