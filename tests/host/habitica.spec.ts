import assert from 'node:assert/strict'
import { afterEach, test, vi } from 'vitest'
import type { HabiticaTask, HabiticaUser, TaskInput, TaskUpdate } from '../../src/shared/habitica'
import { Config } from '../../src/host/config'
import {
  DynamicHabiticaApi,
  HabiticaClient,
  HabiticaError,
  ensureHabiticaCron,
  normalizeBaseUrl,
  readHabiticaState,
  readHabiticaTasks,
  readHabiticaUser,
  type HabiticaApi,
  type HabiticaScoreResult,
} from '../../src/host/habitica'

const config = {
  baseUrl: 'https://habitica.example',
  userId: ' user-1 ',
  apiToken: ' token-1 ',
  clientName: ' dsh-test ',
  requestTimeoutMs: 15_000,
}

function volatile<T>(initial: T): { get: () => T; set: (value: T) => void } {
  let value = initial
  return {
    get: () => value,
    set: next => {
      value = next
    },
  }
}

const user: HabiticaUser = {
  id: 'user-1',
  name: 'Ada',
  hp: 10,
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
  type: 'daily',
  notes: '',
  completed: true,
  priority: 1,
  value: 0,
  tags: [],
}

class FakeApi implements HabiticaApi {
  readonly calls: string[] = []
  readonly profile: HabiticaUser
  needsCron: boolean

  constructor(
    profile: HabiticaUser,
    readonly tasks: HabiticaTask[],
  ) {
    this.profile = { ...profile }
    this.needsCron = this.profile.needsCron === true
    delete this.profile.needsCron
  }

  isConfigured(): boolean {
    return true
  }
  async getUser(): Promise<HabiticaUser> {
    this.calls.push('getUser')
    return this.needsCron ? { ...this.profile, needsCron: true } : this.profile
  }
  async listTasks(): Promise<HabiticaTask[]> {
    this.calls.push('listTasks')
    return this.tasks
  }
  async createTask(input: TaskInput): Promise<HabiticaTask> {
    return { ...task, ...input }
  }
  async updateTask(_id: string, input: TaskUpdate): Promise<HabiticaTask> {
    return { ...task, ...input }
  }
  async scoreTask(): Promise<HabiticaScoreResult> {
    return { delta: 2 }
  }
  async cron(): Promise<void> {
    this.calls.push('cron')
    this.needsCron = false
  }
}

afterEach(() => {
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

test('base URLs normalize and reject unsafe or invalid values', () => {
  assert.equal(normalizeBaseUrl('https://habitica.example///'), 'https://habitica.example')
  assert.equal(normalizeBaseUrl('http://localhost:3000/base/'), 'http://localhost:3000/base')
  assert.throws(() => normalizeBaseUrl('habitica.example'), /absolute HTTP/)
  assert.throws(() => normalizeBaseUrl('ftp://habitica.example'), /HTTP or HTTPS/)
  assert.throws(() => normalizeBaseUrl('https://user:pass@habitica.example'), /credentials/)
  assert.throws(() => normalizeBaseUrl('https://habitica.example?x=1'), /query/)
  assert.throws(() => normalizeBaseUrl('https://habitica.example#x'), /fragment/)
})

test('the client sends Habitica authentication headers and normalizes the user', async () => {
  const calls: Array<{ input: string; init?: RequestInit }> = []
  vi.stubGlobal('fetch', async (input: string | URL | Request, init?: RequestInit) => {
    calls.push({ input: String(input), ...(init === undefined ? {} : { init }) })
    return new Response(JSON.stringify({ _id: 'user-1', profile: { name: 'Ada' }, stats: { hp: 10 } }), { status: 200 })
  })
  const user = await new HabiticaClient(config).getUser()
  assert.equal(user.name, 'Ada')
  assert.equal(calls[0]?.input, 'https://habitica.example/api/v3/user')
  assert.equal(calls[0]?.init?.method, 'GET')
  const headers = new Headers(calls[0]?.init?.headers)
  assert.equal(headers.get('x-api-user'), 'user-1')
  assert.equal(headers.get('x-api-key'), 'token-1')
  assert.equal(headers.get('x-client'), 'dsh-test')
})

test('the client unwraps Habitica API response envelopes', async () => {
  vi.stubGlobal('fetch', async () => new Response(JSON.stringify({
    success: true,
    data: { _id: 'user-1', profile: { name: 'Ada' }, stats: { hp: 10 } },
    notifications: [],
    appVersion: 'test',
  }), { status: 200 }))
  const user = await new HabiticaClient(config).getUser()
  assert.equal(user.name, 'Ada')
})

test('the client lists all tasks or filters by type', async () => {
  const urls: string[] = []
  vi.stubGlobal('fetch', async (input: string | URL | Request) => {
    urls.push(String(input))
    return new Response(JSON.stringify([{ _id: 'task-1', text: 'Read', type: 'todo' }]), { status: 200 })
  })
  const client = new HabiticaClient(config)
  assert.equal((await client.listTasks()).length, 1)
  assert.equal((await client.listTasks('daily')).length, 1)
  assert.deepEqual(urls, [
    'https://habitica.example/api/v3/tasks/user',
    'https://habitica.example/api/v3/tasks/user?type=daily',
  ])
})

test('the client creates and updates tasks with JSON bodies', async () => {
  const calls: Array<{ input: string; init?: RequestInit }> = []
  vi.stubGlobal('fetch', async (input: string | URL | Request, init?: RequestInit) => {
    calls.push({ input: String(input), ...(init === undefined ? {} : { init }) })
    return new Response(JSON.stringify({ _id: 'task/1', text: 'Read', type: 'todo' }), { status: 200 })
  })
  const client = new HabiticaClient(config)
  await client.createTask({ text: 'Read', type: 'todo', notes: 'Chapter one' })
  await client.updateTask('task/1', { priority: 2 })
  assert.equal(calls[0]?.input, 'https://habitica.example/api/v3/tasks/user')
  assert.equal(calls[0]?.init?.method, 'POST')
  assert.equal(calls[0]?.init?.body, JSON.stringify({ text: 'Read', type: 'todo', notes: 'Chapter one' }))
  assert.equal(new Headers(calls[0]?.init?.headers).get('content-type'), 'application/json')
  assert.equal(calls[1]?.input, 'https://habitica.example/api/v3/tasks/task%2F1')
  assert.equal(calls[1]?.init?.method, 'PUT')
  assert.equal(calls[1]?.init?.body, JSON.stringify({ priority: 2 }))
})

test('the client scores tasks in both directions', async () => {
  const urls: string[] = []
  vi.stubGlobal('fetch', async (input: string | URL | Request) => {
    urls.push(String(input))
    return new Response(JSON.stringify({ delta: 2, hp: 40 }), { status: 200 })
  })
  const client = new HabiticaClient(config)
  assert.deepEqual(await client.scoreTask('task-1', 'up'), { delta: 2, hp: 40 })
  assert.deepEqual(await client.scoreTask('task-1', 'down'), { delta: 2, hp: 40 })
  assert.deepEqual(urls, [
    'https://habitica.example/api/v3/tasks/task-1/score/up',
    'https://habitica.example/api/v3/tasks/task-1/score/down',
  ])
})

test('the client runs cron through the Habitica API', async () => {
  const calls: Array<{ input: string; init?: RequestInit }> = []
  vi.stubGlobal('fetch', async (input: string | URL | Request, init?: RequestInit) => {
    calls.push({ input: String(input), ...(init === undefined ? {} : { init }) })
    return new Response(JSON.stringify({ success: true, data: {} }), { status: 200 })
  })
  await new HabiticaClient(config).cron()
  assert.equal(calls[0]?.input, 'https://habitica.example/api/v3/cron')
  assert.equal(calls[0]?.init?.method, 'POST')
  assert.equal(new Headers(calls[0]?.init?.headers).get('x-api-user'), 'user-1')
})

test('cron-aware reads refresh after a missed day', async () => {
  const client = new FakeApi({ ...user, needsCron: true }, [task])
  assert.equal((await readHabiticaUser(client)).needsCron, undefined)
  assert.deepEqual(client.calls, ['getUser', 'cron', 'getUser'])

  client.calls.length = 0
  client.needsCron = false
  assert.equal((await readHabiticaUser(client)).name, 'Ada')
  assert.deepEqual(client.calls, ['getUser'])

  client.calls.length = 0
  client.needsCron = true
  assert.deepEqual(await readHabiticaTasks(client, 'daily'), [task])
  assert.deepEqual(client.calls, ['getUser', 'cron', 'listTasks'])

  client.calls.length = 0
  client.needsCron = false
  assert.deepEqual(await readHabiticaTasks(client), [task])
  assert.deepEqual(client.calls, ['getUser', 'listTasks'])
})

test('cron-aware state refreshes the user and tasks after a missed day', async () => {
  const client = new FakeApi({ ...user, needsCron: true }, [task])
  assert.deepEqual(await readHabiticaState(client), { user, tasks: [task] })
  assert.deepEqual(client.calls, ['getUser', 'listTasks', 'cron', 'getUser', 'listTasks'])

  client.calls.length = 0
  client.needsCron = false
  assert.deepEqual(await readHabiticaState(client), { user, tasks: [task] })
  assert.deepEqual(client.calls, ['getUser', 'listTasks'])
})

test('cron enforcement only runs when Habitica asks for it', async () => {
  const client = new FakeApi({ ...user, needsCron: true }, [task])
  await ensureHabiticaCron(client)
  assert.deepEqual(client.calls, ['getUser', 'cron'])

  client.calls.length = 0
  client.needsCron = false
  await ensureHabiticaCron(client)
  assert.deepEqual(client.calls, ['getUser'])
})

test('the client maps upstream HTTP failures to stable codes', async () => {
  const cases = [
    [401, 'HABITICA_AUTH'],
    [403, 'HABITICA_AUTH'],
    [404, 'HABITICA_NOT_FOUND'],
    [429, 'HABITICA_RATE_LIMIT'],
    [500, 'HABITICA_API'],
  ] as const
  for (const [status, code] of cases) {
    vi.stubGlobal('fetch', async () => new Response('failed', { status }))
    await assert.rejects(new HabiticaClient(config).getUser(), (error: unknown) => {
      assert.ok(error instanceof HabiticaError)
      assert.equal(error.code, code)
      return true
    })
  }
})

test('the client rejects invalid JSON and unexpected payloads', async () => {
  vi.stubGlobal('fetch', async () => new Response('not json', { status: 200 }))
  await assert.rejects(new HabiticaClient(config).getUser(), { code: 'HABITICA_PROTOCOL' })
  vi.stubGlobal('fetch', async () => new Response(JSON.stringify({}), { status: 200 }))
  await assert.rejects(new HabiticaClient(config).getUser(), { code: 'HABITICA_PROTOCOL' })
})

test('the client wraps network failures', async () => {
  vi.stubGlobal('fetch', async () => {
    throw new Error('offline')
  })
  await assert.rejects(new HabiticaClient(config).getUser(), { code: 'HABITICA_NETWORK' })
})

test('the client times out stalled requests', async () => {
  vi.useFakeTimers()
  vi.stubGlobal('fetch', (_input: string | URL | Request, init?: RequestInit) => new Promise<Response>((_resolve, reject) => {
    init?.signal?.addEventListener('abort', () => reject(init.signal?.reason), { once: true })
  }))
  const client = new HabiticaClient({ ...config, requestTimeoutMs: 1000 })
  const pending = client.getUser()
  const rejection = assert.rejects(pending, { code: 'HABITICA_TIMEOUT' })
  await vi.advanceTimersByTimeAsync(1000)
  await rejection
})

test('the client preserves caller cancellation', async () => {
  const controller = new AbortController()
  const reason = new Error('cancelled by caller')
  controller.abort(reason)
  vi.stubGlobal('fetch', async (_input: string | URL | Request, init?: RequestInit) => {
    throw init?.signal?.reason
  })
  await assert.rejects(new HabiticaClient(config).getUser(controller.signal), error => error === reason)
})

test('the direct client reports whether credentials are present', () => {
  assert.equal(new HabiticaClient(config).isConfigured(), true)
  assert.equal(new HabiticaClient({ ...config, userId: '' }).isConfigured(), false)
  assert.equal(new HabiticaClient({ ...config, apiToken: '' }).isConfigured(), false)
})

test('the dynamic API stays in setup mode until credentials exist', async () => {
  const dynamicConfig = {
    baseUrl: volatile('https://habitica.example'),
    userId: volatile(''),
    apiToken: volatile(''),
    clientName: volatile('dsh-test'),
    requestTimeoutMs: volatile(15_000),
    taskLimit: volatile(100),
  } satisfies Config
  const api = new DynamicHabiticaApi(dynamicConfig)
  assert.equal(api.isConfigured(), false)
  await assert.rejects(api.getUser(), { code: 'HABITICA_NOT_CONFIGURED' })
})

test('the dynamic API reads live configuration for every call', async () => {
  const dynamicConfig = {
    baseUrl: volatile('https://habitica.example'),
    userId: volatile('user-1'),
    apiToken: volatile('token-1'),
    clientName: volatile('dsh-test'),
    requestTimeoutMs: volatile(15_000),
    taskLimit: volatile(100),
  } satisfies Config
  const calls: Array<{ input: string; headers: Headers }> = []
  vi.stubGlobal('fetch', async (input: string | URL | Request, init?: RequestInit) => {
    calls.push({ input: String(input), headers: new Headers(init?.headers) })
    return new Response(JSON.stringify({ _id: 'user-1', profile: { name: 'Ada' }, stats: {} }), { status: 200 })
  })
  const api = new DynamicHabiticaApi(dynamicConfig)
  await api.getUser()
  dynamicConfig.userId.set('user-2')
  dynamicConfig.apiToken.set('token-2')
  dynamicConfig.clientName.set('dsh-live')
  await api.getUser()
  assert.equal(calls[1]?.headers.get('x-api-user'), 'user-2')
  assert.equal(calls[1]?.headers.get('x-api-key'), 'token-2')
  assert.equal(calls[1]?.headers.get('x-client'), 'dsh-live')
})

test('the dynamic API delegates task operations to the live client', async () => {
  const dynamicConfig = {
    baseUrl: volatile('https://habitica.example'),
    userId: volatile('user-1'),
    apiToken: volatile('token-1'),
    clientName: volatile('dsh-test'),
    requestTimeoutMs: volatile(15_000),
    taskLimit: volatile(100),
  } satisfies Config
  const task = { _id: 'task-1', text: 'Read', type: 'todo' }
  vi.stubGlobal('fetch', async (input: string | URL | Request, init?: RequestInit) => {
    const url = String(input)
    if (url.endsWith('/tasks/user') && init?.method === 'GET') return new Response(JSON.stringify([task]), { status: 200 })
    if (url.endsWith('/score/up')) return new Response(JSON.stringify({ delta: 2 }), { status: 200 })
    return new Response(JSON.stringify(task), { status: 200 })
  })
  const api = new DynamicHabiticaApi(dynamicConfig)
  assert.equal((await api.listTasks()).length, 1)
  assert.equal((await api.createTask({ text: 'Read', type: 'todo' })).id, 'task-1')
  assert.equal((await api.updateTask('task-1', { priority: 2 })).id, 'task-1')
  assert.equal((await api.scoreTask('task-1', 'up')).delta, 2)
})

test('the dynamic API delegates cron to the live client', async () => {
  const dynamicConfig = {
    baseUrl: volatile('https://habitica.example'),
    userId: volatile('user-1'),
    apiToken: volatile('token-1'),
    clientName: volatile('dsh-test'),
    requestTimeoutMs: volatile(15_000),
    taskLimit: volatile(100),
  } satisfies Config
  const urls: string[] = []
  vi.stubGlobal('fetch', async (input: string | URL | Request) => {
    urls.push(String(input))
    return new Response(JSON.stringify({ success: true, data: {} }), { status: 200 })
  })
  await new DynamicHabiticaApi(dynamicConfig).cron()
  assert.deepEqual(urls, ['https://habitica.example/api/v3/cron'])
})

test('the dynamic API reports invalid live configuration', async () => {
  const dynamicConfig = {
    baseUrl: volatile('not-a-url'),
    userId: volatile('user-1'),
    apiToken: volatile('token-1'),
    clientName: volatile('dsh-test'),
    requestTimeoutMs: volatile(15_000),
    taskLimit: volatile(100),
  } satisfies Config
  await assert.rejects(new DynamicHabiticaApi(dynamicConfig).getUser(), { code: 'HABITICA_CONFIG' })
})

test('the dynamic API handles non-error configuration failures', async () => {
  const dynamicConfig = {
    baseUrl: { get: (): string => { throw 'bad config' } },
    userId: volatile('user-1'),
    apiToken: volatile('token-1'),
    clientName: volatile('dsh-test'),
    requestTimeoutMs: volatile(15_000),
    taskLimit: volatile(100),
  } satisfies Config
  await assert.rejects(new DynamicHabiticaApi(dynamicConfig).getUser(), {
    code: 'HABITICA_CONFIG',
    message: 'Invalid Habitica configuration.',
  })
})
