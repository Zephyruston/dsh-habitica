import assert from 'node:assert/strict'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { Readable } from 'node:stream'
import { ServerResponse } from 'node:http'
import type { IncomingMessage } from 'node:http'
import { afterEach, test } from 'vitest'
import { API_ROUTE, DEFAULT_HABITICA_CONFIG, type HabiticaTask, type HabiticaUser, type TaskInput, type TaskUpdate } from '../../src/shared/habitica'
import { HabiticaError, type HabiticaApi, type HabiticaScoreResult } from '../../src/host/habitica'
import { createHabiticaRoute } from '../../src/host/route'
import { HabiticaConfigStore } from '../../src/host/store'

const dirs: string[] = []

function tempStore(): HabiticaConfigStore {
  const dir = mkdtempSync(join(tmpdir(), 'dsh-habitica-route-'))
  dirs.push(dir)
  return new HabiticaConfigStore(join(dir, 'habitica', 'config.json'))
}

function routeFor(client: HabiticaApi | undefined): ReturnType<typeof createHabiticaRoute> {
  return createHabiticaRoute(client, tempStore())
}

afterEach(() => {
  while (dirs.length > 0) {
    const dir = dirs.pop()
    if (dir !== undefined) rmSync(dir, { recursive: true, force: true })
  }
})

const user: HabiticaUser = {
  id: 'user-1',
  name: 'Ada',
  hp: 40,
  maxHp: 50,
  mp: 20,
  maxMp: 30,
  xp: 100,
  toNextLevel: 200,
  gp: 300,
  level: 7,
  characterClass: 'warrior',
}
const task: HabiticaTask = {
  id: 'task-1',
  text: 'Read',
  type: 'todo',
  notes: '',
  completed: false,
  priority: 1,
  value: 0,
  tags: [],
}
const scoreResult: HabiticaScoreResult = { delta: 2, hp: 40 }

class FakeClient implements HabiticaApi {
  readonly calls: string[] = []
  needsCron = false
  postCronUser: HabiticaUser = user
  postCronTasks: HabiticaTask[] = [task]
  isConfigured(): boolean {
    return true
  }
  async getUser(): Promise<HabiticaUser> {
    this.calls.push('getUser')
    return this.needsCron ? { ...user, needsCron: true } : this.postCronUser
  }
  async listTasks(): Promise<HabiticaTask[]> {
    this.calls.push('listTasks')
    return this.needsCron ? [task] : this.postCronTasks
  }
  async createTask(input: TaskInput): Promise<HabiticaTask> {
    this.calls.push(`create:${JSON.stringify(input)}`)
    return { ...task, ...input }
  }
  async updateTask(_id: string, _input: TaskUpdate): Promise<HabiticaTask> {
    this.calls.push('update')
    return task
  }
  async scoreTask(id: string, direction: 'up' | 'down'): Promise<HabiticaScoreResult> {
    this.calls.push(`score:${id}:${direction}`)
    return scoreResult
  }
  async cron(): Promise<void> {
    this.calls.push('cron')
    this.needsCron = false
  }
}

interface RequestOptions {
  method?: string
  url?: string | null
  body?: string | Buffer
  headers?: Record<string, string>
}

function request(options: RequestOptions = {}): IncomingMessage {
  const req = Object.assign(Readable.from(options.body === undefined ? [] : [options.body]), {
    method: options.method ?? 'GET',
    ...(options.url === null ? {} : { url: options.url ?? `${API_ROUTE}/state` }),
    headers: options.headers ?? {},
  })
  return req as IncomingMessage
}

async function respond(handler: ReturnType<typeof createHabiticaRoute>['handler'], req: IncomingMessage): Promise<{ status: number; body: string }> {
  let status = 0
  let body = ''
  const res = Object.assign(new ServerResponse(req), {
    end: (chunk?: string) => {
      status = res.statusCode
      body = chunk ?? ''
    },
  })
  await handler(req, res)
  return { status, body }
}

test('the state route returns the user and tasks for authorized requests', async () => {
  const client = new FakeClient()
  const route = routeFor(client)
  const answer = await respond(route.handler, request())
  assert.equal(answer.status, 200)
  assert.deepEqual(JSON.parse(answer.body), { configured: true, user, tasks: [task] })
  assert.deepEqual(client.calls, ['getUser', 'listTasks'])
})

test('the state route reports setup mode when no client is configured', async () => {
  const route = routeFor(undefined)
  const answer = await respond(route.handler, request())
  assert.equal(answer.status, 200)
  assert.deepEqual(JSON.parse(answer.body), { configured: false })
})

test('the state route runs cron before returning a missed-day state', async () => {
  const client = new FakeClient()
  client.needsCron = true
  client.postCronUser = { ...user, hp: 35 }
  client.postCronTasks = [{ ...task, completed: false }]
  const route = routeFor(client)
  const answer = await respond(route.handler, request())
  assert.equal(answer.status, 200)
  assert.deepEqual(JSON.parse(answer.body), { configured: true, user: client.postCronUser, tasks: client.postCronTasks })
  assert.deepEqual(client.calls, ['getUser', 'listTasks', 'cron', 'getUser', 'listTasks'])
})

test('task mutations fail clearly when no client is configured', async () => {
  const route = routeFor(undefined)
  const create = await respond(route.handler, request({
    method: 'POST',
    url: `${API_ROUTE}/tasks`,
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ text: 'Read', type: 'todo' }),
  }))
  assert.equal(create.status, 503)
  assert.equal(JSON.parse(create.body).error.code, 'HABITICA_NOT_CONFIGURED')
  const score = await respond(route.handler, request({
    method: 'POST',
    url: `${API_ROUTE}/tasks/task-1/score`,
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ direction: 'up' }),
  }))
  assert.equal(score.status, 503)
  assert.equal(JSON.parse(score.body).error.code, 'HABITICA_NOT_CONFIGURED')
})

test('the handler runs after the WebServer admitted the request', async () => {
  const client = new FakeClient()
  const route = routeFor(client)
  const answer = await respond(route.handler, request())
  assert.equal(answer.status, 200)
  assert.deepEqual(client.calls, ['getUser', 'listTasks'])
})

test('the create route validates JSON and creates a task', async () => {
  const client = new FakeClient()
  const route = routeFor(client)
  const answer = await respond(route.handler, request({
    method: 'POST',
    url: `${API_ROUTE}/tasks`,
    headers: { 'content-type': 'application/json; charset=utf-8' },
    body: JSON.stringify({ text: ' Read ', type: 'daily', notes: 'Chapter one', priority: 2, value: 4 }),
  }))
  assert.equal(answer.status, 201)
  assert.equal(JSON.parse(answer.body).task.text, 'Read')
  assert.deepEqual(client.calls, ['create:{"text":"Read","type":"daily","notes":"Chapter one","priority":2,"value":4}'])
})

test('the create route rejects invalid task payloads', async () => {
  const route = routeFor(new FakeClient())
  const answer = await respond(route.handler, request({
    method: 'POST',
    url: `${API_ROUTE}/tasks`,
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ text: '', type: 'todo' }),
  }))
  assert.equal(answer.status, 400)
  assert.equal(JSON.parse(answer.body).error.code, 'INVALID_TASK')
})

test('the body reader rejects wrong content types, invalid JSON, and oversized bodies', async () => {
  const route = routeFor(new FakeClient())
  const wrongType = await respond(route.handler, request({ method: 'POST', url: `${API_ROUTE}/tasks`, body: '{}' }))
  assert.equal(wrongType.status, 415)
  const invalidJson = await respond(route.handler, request({
    method: 'POST',
    url: `${API_ROUTE}/tasks`,
    headers: { 'content-type': 'application/json' },
    body: '{',
  }))
  assert.equal(invalidJson.status, 400)
  assert.equal(JSON.parse(invalidJson.body).error.code, 'INVALID_JSON')
  const oversized = await respond(route.handler, request({
    method: 'POST',
    url: `${API_ROUTE}/tasks`,
    headers: { 'content-type': 'application/json' },
    body: 'x'.repeat(64 * 1024 + 1),
  }))
  assert.equal(oversized.status, 413)
  const buffered = await respond(route.handler, request({
    method: 'POST',
    url: `${API_ROUTE}/tasks`,
    headers: { 'content-type': 'application/json' },
    body: Buffer.from(JSON.stringify({ text: 'Read', type: 'todo' })),
  }))
  assert.equal(buffered.status, 201)
})

test('the score route accepts up and down directions', async () => {
  const client = new FakeClient()
  const route = routeFor(client)
  for (const direction of ['up', 'down']) {
    const answer = await respond(route.handler, request({
      method: 'POST',
      url: `${API_ROUTE}/tasks/task-1/score`,
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ direction }),
    }))
    assert.equal(answer.status, 200)
    assert.deepEqual(JSON.parse(answer.body), { result: scoreResult })
  }
  assert.deepEqual(client.calls, ['getUser', 'score:task-1:up', 'getUser', 'score:task-1:down'])
})

test('the score route runs cron before scoring a missed-day state', async () => {
  const client = new FakeClient()
  client.needsCron = true
  const route = routeFor(client)
  const answer = await respond(route.handler, request({
    method: 'POST',
    url: `${API_ROUTE}/tasks/task-1/score`,
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ direction: 'up' }),
  }))
  assert.equal(answer.status, 200)
  assert.deepEqual(client.calls, ['getUser', 'cron', 'score:task-1:up'])
})

test('the score route rejects missing or invalid directions', async () => {
  const route = routeFor(new FakeClient())
  for (const body of ['{}', 'null', '{"direction":"sideways"}']) {
    const answer = await respond(route.handler, request({
      method: 'POST',
      url: `${API_ROUTE}/tasks/task-1/score`,
      headers: { 'content-type': 'application/json' },
      body,
    }))
    assert.equal(answer.status, 400)
    assert.equal(JSON.parse(answer.body).error.code, 'INVALID_SCORE')
  }
})

test('the route reports method and path errors', async () => {
  const route = routeFor(new FakeClient())
  const stateMethod = await respond(route.handler, request({ method: 'POST' }))
  assert.equal(stateMethod.status, 405)
  const taskMethod = await respond(route.handler, request({ method: 'GET', url: `${API_ROUTE}/tasks` }))
  assert.equal(taskMethod.status, 405)
  const scoreMethod = await respond(route.handler, request({ method: 'GET', url: `${API_ROUTE}/tasks/task-1/score` }))
  assert.equal(scoreMethod.status, 405)
  const missing = await respond(route.handler, request({ url: `${API_ROUTE}/missing` }))
  assert.equal(missing.status, 404)
  const noUrl = await respond(route.handler, request({ url: null }))
  assert.equal(noUrl.status, 404)
})

test('the config route reads and updates the file without exposing the token', async () => {
  const store = tempStore()
  store.write({ ...DEFAULT_HABITICA_CONFIG, userId: 'user-1', apiToken: 'token-1' })
  const route = createHabiticaRoute(new FakeClient(), store)
  const read = await respond(route.handler, request({ url: `${API_ROUTE}/config` }))
  assert.equal(read.status, 200)
  assert.deepEqual(JSON.parse(read.body), {
    baseUrl: DEFAULT_HABITICA_CONFIG.baseUrl,
    userId: 'user-1',
    clientName: DEFAULT_HABITICA_CONFIG.clientName,
    requestTimeoutMs: DEFAULT_HABITICA_CONFIG.requestTimeoutMs,
    taskLimit: DEFAULT_HABITICA_CONFIG.taskLimit,
    hasApiToken: true,
  })
  const updated = await respond(route.handler, request({
    method: 'PUT',
    url: `${API_ROUTE}/config`,
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      baseUrl: ' https://habitica.example/ ',
      userId: ' user-2 ',
      apiToken: 'token-2',
      clientName: ' dsh-next ',
      requestTimeoutMs: 12_000,
      taskLimit: 50,
    }),
  }))
  assert.equal(updated.status, 200)
  assert.deepEqual(JSON.parse(updated.body), {
    baseUrl: 'https://habitica.example',
    userId: 'user-2',
    clientName: 'dsh-next',
    requestTimeoutMs: 12_000,
    taskLimit: 50,
    hasApiToken: true,
  })
  assert.equal(store.read().apiToken, 'token-2')
  const kept = await respond(route.handler, request({
    method: 'PUT',
    url: `${API_ROUTE}/config`,
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      baseUrl: 'https://habitica.example',
      userId: 'user-3',
      apiToken: '',
      clientName: 'dsh-next',
      requestTimeoutMs: 12_000,
      taskLimit: 50,
    }),
  }))
  assert.equal(kept.status, 200)
  assert.equal(store.read().apiToken, 'token-2')
})

test('the config route rejects invalid updates and unreadable stores', async () => {
  const store = tempStore()
  const route = createHabiticaRoute(new FakeClient(), store)
  const invalid = await respond(route.handler, request({
    method: 'PUT',
    url: `${API_ROUTE}/config`,
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ baseUrl: 'https://habitica.example' }),
  }))
  assert.equal(invalid.status, 400)
  assert.equal(JSON.parse(invalid.body).error.code, 'INVALID_CONFIG')
  const badUrl = await respond(route.handler, request({
    method: 'PUT',
    url: `${API_ROUTE}/config`,
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      baseUrl: 'ftp://habitica.example',
      userId: 'user-1',
      clientName: 'dsh-test',
      requestTimeoutMs: 15_000,
      taskLimit: 100,
    }),
  }))
  assert.equal(badUrl.status, 400)
  assert.equal(JSON.parse(badUrl.body).error.code, 'INVALID_CONFIG')
  const method = await respond(route.handler, request({ method: 'POST', url: `${API_ROUTE}/config` }))
  assert.equal(method.status, 405)
  store.write({ ...DEFAULT_HABITICA_CONFIG })
  writeFileSync(store.path, '{')
  const failed = await respond(route.handler, request({ url: `${API_ROUTE}/config` }))
  assert.equal(failed.status, 500)
  assert.equal(JSON.parse(failed.body).error.code, 'HABITICA_CONFIG')
})

test('the route maps Habitica and unexpected failures without leaking details', async () => {
  const client = new FakeClient()
  client.getUser = async () => {
    throw new HabiticaError('upstream failed', 'HABITICA_AUTH')
  }
  const route = routeFor(client)
  const upstream = await respond(route.handler, request())
  assert.equal(upstream.status, 502)
  assert.deepEqual(JSON.parse(upstream.body), { error: { code: 'HABITICA_AUTH', message: 'upstream failed' } })
  client.getUser = async () => {
    throw new Error('secret detail')
  }
  const internal = await respond(route.handler, request())
  assert.equal(internal.status, 500)
  assert.equal(JSON.parse(internal.body).error.message, 'The Habitica plugin failed to handle the request.')
})
