import type { Context } from '@deepseek-ai/cordis'
import type {} from '@deepseek-ai/dsh-host-webserver'
import { defineTool } from '@deepseek-ai/dsh-tools'
import { Config } from './config'
import { createGreetingRoute } from './route'
import { PLUGIN_ID, formatGreeting, type GreetingStyle } from '../shared/greeting'

export const name = PLUGIN_ID
export const inject = ['tools', 'webServer']
export { Config }

export function apply(ctx: Context, config: Config): void {
  const style = (): GreetingStyle => ({
    greeting: config.greeting,
    uppercase: config.uppercase,
    suffix: config.suffix.get(),
  })
  ctx.effect(
    () =>
      ctx.tools.register(
        defineTool({
          name: 'template_greet',
          description:
            'Compose a greeting with the plugin-configured style. Use it when the user asks for a demo greeting.',
          parameters: {
            name: { type: 'string', required: true, description: 'Who to greet; an empty name greets a generic subject.' },
          },
          output: {
            schema: { type: 'string' },
            render: (_args, value) => [{ type: 'text', text: value }],
          },
          execute(args) {
            return Promise.resolve(formatGreeting(args.name, style()))
          },
        }),
      ),
    'dsh-plugin-template: greet tool',
  )
  ctx.effect(() => ctx.webServer.register(createGreetingRoute(ctx, style)), 'dsh-plugin-template: greeting route')
}
