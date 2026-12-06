import type { Context } from '@deepseek-ai/cordis'
import type {} from '@deepseek-ai/dsh-host-webserver'
import { PLUGIN_ID } from '../shared/habitica'
import { Config } from './config'
import { DynamicHabiticaApi } from './habitica'
import { createHabiticaRoute } from './route'
import { createHabiticaTools } from './tools'

export const name = PLUGIN_ID
export const inject = ['tools', 'webServer']
export { Config }

export function apply(ctx: Context, config: Config): void {
  const client = new DynamicHabiticaApi(config)
  ctx.effect(
    () => {
      const disposers = createHabiticaTools(client, () => config.taskLimit.get()).map(definition => ctx.tools.register(definition))
      return () => {
        for (const dispose of disposers) dispose()
      }
    },
    'dsh-habitica: model tools',
  )
  ctx.effect(() => ctx.webServer.register(createHabiticaRoute(ctx, client)), 'dsh-habitica: API route')
}
