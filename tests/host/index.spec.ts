import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, test, vi } from 'vitest'
import { Context, type Fiber } from '@deepseek-ai/cordis'
import type { ToolDefinition, ToolRunContext } from '@deepseek-ai/dsh-tools'
import type { WebResourceRoute, WebRoute } from '@deepseek-ai/dsh-host-webserver'
import { apply, inject, name } from '../../src/host/index'
import { HabiticaConfigStore } from '../../src/host/store'
import { API_ROUTE, DEFAULT_HABITICA_CONFIG, PLUGIN_ID, type HabiticaConfig } from '../../src/shared/habitica'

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
}

const originalDshHome = process.env.DSH_HOME
let dshHome = ''

beforeEach(() => {
  dshHome = mkdtempSync(join(tmpdir(), 'dsh-habitica-index-'))
  process.env.DSH_HOME = dshHome
})

afterEach(() => {
  rmSync(dshHome, { recursive: true, force: true })
  if (originalDshHome === undefined) delete process.env.DSH_HOME
  else process.env.DSH_HOME = originalDshHome
  vi.unstubAllGlobals()
})

function writeConfig(overrides: Partial<HabiticaConfig> = {}): void {
  new HabiticaConfigStore(join(dshHome, 'habitica', 'config.json')).write({
    ...DEFAULT_HABITICA_CONFIG,
    userId: 'user-1',
    apiToken: 'token-1',
    ...overrides,
  })
}

async function boot(): Promise<Boot> {
  const ctx = new Context()
  const tools = new FakeTools()
  const webServer = new FakeWebServer()
  ctx.provide('tools', tools)
  ctx.provide('webServer', webServer)
  const plugin = { name, inject, apply }
  const fiber = await ctx.plugin(plugin)
  const entry = webServer.routes[0]?.route
  assert.ok(entry !== undefined && 'handler' in entry)
  return { ctx, fiber, tools, webServer, route: entry as WebRoute }
}

test('registers the Habitica tools and prefixed API route', async () => {
  const { tools, route } = await boot()
  assert.equal(name, PLUGIN_ID)
  assert.equal(tools.registered.length, 5)
  assert.equal(route.kind, 'prefix')
  assert.equal(route.path, API_ROUTE)
  assert.equal(route.auth, 'required')
})

test('missing credentials keep the panel route and tools loaded in setup mode', async () => {
  writeConfig({ userId: '' })
  const missingUser = await boot()
  assert.equal(missingUser.tools.registered.length, 5)
  assert.equal(missingUser.webServer.routes.length, 1)
  await missingUser.fiber.dispose()

  writeConfig({ apiToken: '' })
  const missingToken = await boot()
  assert.equal(missingToken.tools.registered.length, 5)
  assert.equal(missingToken.webServer.routes.length, 1)
  await missingToken.fiber.dispose()
})

test('an invalid base URL does not block the setup interface', async () => {
  writeConfig({ baseUrl: 'not-a-url' })
  const { tools, webServer } = await boot()
  assert.equal(tools.registered.length, 5)
  assert.equal(webServer.routes.length, 1)
})

test('the list tool reads the live task limit and configured API', async () => {
  vi.stubGlobal('fetch', async (input: string | URL | Request) => {
    const pathname = new URL(String(input)).pathname
    if (pathname === '/api/v3/user') {
      return new Response(JSON.stringify({ _id: 'user-1', profile: { name: 'Ada' }, stats: {} }), { status: 200 })
    }
    return new Response(JSON.stringify([{ _id: 'task-1', text: 'Read', type: 'todo' }]), { status: 200 })
  })
  writeConfig({ taskLimit: 1 })
  const { tools } = await boot()
  const definition = tools.registered.find(candidate => candidate.name === 'habitica_list_tasks')
  assert.ok(definition !== undefined)
  const value = await definition.execute({}, { signal: new AbortController().signal } as ToolRunContext)
  assert.deepEqual(JSON.parse(value as string), { tasks: [{ id: 'task-1', text: 'Read', type: 'todo', notes: '', completed: false, priority: 1, value: 0, tags: [] }], truncated: false })
})

test('disposing the plugin removes every tool and the route', async () => {
  const { fiber, tools, webServer } = await boot()
  await fiber.dispose()
  assert.equal(tools.registered.length, 0)
  assert.equal(webServer.routes.length, 0)
})
