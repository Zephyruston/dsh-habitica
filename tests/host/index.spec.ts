import assert from 'node:assert/strict'
import { Context, type Fiber } from '@deepseek-ai/cordis'
import type { IncomingMessage, ServerResponse } from 'node:http'
import type { ToolDefinition, ToolRunContext } from '@deepseek-ai/dsh-tools'
import type { WebResourceRoute, WebRoute } from '@deepseek-ai/dsh-host-webserver'
import { test } from 'vitest'
import { apply, Config, inject, name } from '../../src/host/index'
import { GREETING_ROUTE } from '../../src/shared/greeting'

class FakeTools {
  registered: ToolDefinition[] = []
  register(definition: ToolDefinition): () => void {
    this.registered.push(definition)
    return () => {
      const index = this.registered.indexOf(definition)
      if (index >= 0) this.registered.splice(index, 1)
    }
  }
}

class FakeWebServer {
  routes: Array<{ route: WebRoute | WebResourceRoute }> = []
  register(route: WebRoute | WebResourceRoute): () => void {
    this.routes.push({ route })
    return () => {
      const index = this.routes.findIndex(entry => entry.route === route)
      if (index >= 0) this.routes.splice(index, 1)
    }
  }
}

interface Boot {
  ctx: Context
  fiber: Fiber
  tools: FakeTools
  webServer: FakeWebServer
  route: WebRoute
  config: ReturnType<typeof Config>
}

async function boot(configInput: Record<string, unknown> = {}): Promise<Boot> {
  const ctx = new Context()
  const tools = new FakeTools()
  const webServer = new FakeWebServer()
  ctx.provide('tools', tools)
  ctx.provide('webServer', webServer)
  const config = Config(configInput)
  const plugin = { name, inject, apply }
  const fiber = await ctx.plugin(plugin, config)
  const entry = webServer.routes[0]?.route
  assert.ok(entry !== undefined && 'handler' in entry)
  return { ctx, fiber, tools, webServer, route: entry as WebRoute, config }
}

function respond(handler: WebRoute['handler'], url?: string, headers: Record<string, string> = {}): { status: number; body: string } {
  let status = 0
  let body = ''
  const res = {
    statusCode: 0,
    setHeader: () => {},
    end: (chunk?: string) => {
      status = res.statusCode
      body = chunk ?? ''
    },
  }
  handler({ headers, url } as IncomingMessage, res as unknown as ServerResponse)
  return { status, body }
}

test('registers the greet tool and the greeting route', async () => {
  const { tools, route } = await boot()
  assert.equal(tools.registered.length, 1)
  assert.equal(tools.registered[0]?.name, 'template_greet')
  assert.equal(route.path, GREETING_ROUTE)
})

test('the tool renders the configured greeting through the model-facing output', async () => {
  const { tools } = await boot({ greeting: 'Howdy' })
  const definition = tools.registered[0]
  assert.ok(definition !== undefined)
  const blocks = definition.output.render({ name: 'Ada' }, 'Howdy, Ada!')
  assert.deepEqual(blocks, [{ type: 'text', text: 'Howdy, Ada!' }])
  const text = await definition.execute({ name: 'Ada' }, {} as ToolRunContext)
  assert.equal(text, 'Howdy, Ada!')
})

test('the route answers an authorized request with the greeting', async () => {
  const { ctx, route, config } = await boot({ greeting: 'Hi', suffix: 'welcome aboard' })
  ctx.provide('connection', { requestRejection: () => undefined })
  const answer = respond(route.handler, `${GREETING_ROUTE}?name=Ada`)
  assert.equal(answer.status, 200)
  assert.deepEqual(JSON.parse(answer.body), { text: 'Hi, Ada! welcome aboard' })
  assert.equal(config.suffix.get(), 'welcome aboard')
})

test('the route greets a generic subject when the request carries no URL or query', async () => {
  const { ctx, route } = await boot({ greeting: 'Hi' })
  ctx.provide('connection', { requestRejection: () => undefined })
  const answer = respond(route.handler)
  assert.equal(answer.status, 200)
  assert.deepEqual(JSON.parse(answer.body), { text: 'Hi, world!' })
})

test('the route fails closed when no connection service can authorize the request', async () => {
  const { route } = await boot()
  const answer = respond(route.handler, GREETING_ROUTE)
  assert.equal(answer.status, 403)
})

test('the route honors the connection service rejection', async () => {
  const { ctx, route } = await boot()
  ctx.provide('connection', { requestRejection: () => ({ error: 'denied' }) })
  const answer = respond(route.handler, `${GREETING_ROUTE}?name=Ada`)
  assert.equal(answer.status, 403)
  assert.deepEqual(JSON.parse(answer.body), { error: 'denied' })
})

test('disposing the plugin fiber removes the tool and the route', async () => {
  const { fiber, tools, webServer } = await boot()
  await fiber.dispose()
  assert.equal(tools.registered.length, 0)
  assert.equal(webServer.routes.length, 0)
})
