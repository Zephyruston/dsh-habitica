import assert from 'node:assert/strict'
import { act } from 'react'
import { afterEach, test, vi } from 'vitest'
import { API_ROUTE } from '../../src/shared/habitica'
import { HabiticaSettings, HabiticaSettingsFromHost } from '../../src/client/settings'
import { createElement, mount, query, submit, testTranslator, typeText } from './harness'

const value = {
  baseUrl: 'https://habitica.example',
  userId: 'user-1',
  apiToken: 'token-1',
  clientName: 'dsh-test',
  requestTimeoutMs: 12000,
  taskLimit: 50,
}

interface TestForm {
  state: { status: 'loading' | 'ready' | 'unavailable'; value?: unknown; writable: boolean }
  mutate: (ops: ReadonlyArray<{ op: 'set'; path: [string]; value: unknown }>, revision?: number) => Promise<boolean>
}

function form(overrides: Partial<TestForm> = {}): TestForm {
  return {
    state: { status: 'ready', value, writable: true },
    mutate: async () => true,
    ...overrides,
  }
}

function input(container: HTMLElement, name: string): HTMLInputElement {
  const element = container.querySelector(`input[name="${name}"]`)
  assert.ok(element instanceof HTMLInputElement)
  return element
}

function buttonByText(container: HTMLElement, text: string): Element {
  const button = [...container.querySelectorAll('button')].find(candidate => candidate.textContent === text)
  assert.ok(button !== undefined)
  return button
}

function deferred<T>(): { promise: Promise<T>; resolve: (value: T) => void } {
  let resolve = (_value: T): void => {}
  const promise = new Promise<T>(done => {
    resolve = done
  })
  return { promise, resolve }
}

afterEach(() => {
  vi.unstubAllGlobals()
})

function configView(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    baseUrl: 'https://habitica.example',
    userId: 'user-1',
    clientName: 'dsh-test',
    requestTimeoutMs: 12000,
    taskLimit: 50,
    hasApiToken: true,
    ...overrides,
  }
}

function viewResponse(payload: unknown, status = 200): Response {
  return new Response(JSON.stringify(payload), { status })
}

test('loads configuration from the host config route and saves updates through it', async () => {
  const calls: Array<{ url: string; init?: RequestInit }> = []
  vi.stubGlobal('fetch', async (input: string | URL | Request, init?: RequestInit) => {
    calls.push({ url: String(input), ...(init === undefined ? {} : { init }) })
    if (init?.method === 'PUT') return viewResponse(configView({ userId: 'user-2' }))
    return viewResponse(configView())
  })
  const m = await mount(createElement(HabiticaSettingsFromHost, { t: testTranslator(), view: 'page' }))
  await act(async () => {})
  assert.equal(input(m.container, 'baseUrl').value, 'https://habitica.example')
  assert.equal(input(m.container, 'userId').value, 'user-1')
  assert.equal(input(m.container, 'apiToken').value, '')
  assert.equal(input(m.container, 'clientName').value, 'dsh-test')
  assert.equal(input(m.container, 'requestTimeoutMs').value, '12000')
  assert.equal(input(m.container, 'taskLimit').value, '50')
  await typeText(input(m.container, 'userId'), 'user-2')
  await typeText(input(m.container, 'apiToken'), 'token-2')
  await submit(query(m.container, 'form') as Element)
  assert.equal(calls[0]?.url, `${API_ROUTE}/config`)
  assert.equal(calls[1]?.url, `${API_ROUTE}/config`)
  assert.equal(calls[1]?.init?.method, 'PUT')
  assert.deepEqual(JSON.parse(String(calls[1]?.init?.body)), {
    baseUrl: 'https://habitica.example',
    userId: 'user-2',
    apiToken: 'token-2',
    clientName: 'dsh-test',
    requestTimeoutMs: 12000,
    taskLimit: 50,
  })
  assert.match(query(m.container, '[role="status"]')?.textContent ?? '', /Configuration saved/)
  await m.unmount()
})

test('reports failed config loads and ignores late responses after unmount', async () => {
  for (const stub of [
    async () => viewResponse({}, 500),
    async () => viewResponse({ baseUrl: 'https://habitica.example' }),
    async () => {
      throw new Error('offline')
    },
  ]) {
    vi.stubGlobal('fetch', stub)
    const m = await mount(createElement(HabiticaSettingsFromHost, { t: testTranslator(), view: 'page' }))
    await act(async () => {})
    assert.match(query(m.container, '[role="alert"]')?.textContent ?? '', /unavailable/)
    await m.unmount()
  }

  let resolveResponse = (_value: Response): void => {}
  const pending = new Promise<Response>(resolve => {
    resolveResponse = resolve
  })
  vi.stubGlobal('fetch', () => pending)
  const m = await mount(createElement(HabiticaSettingsFromHost, { t: testTranslator(), view: 'page' }))
  assert.match(query(m.container, '[role="status"]')?.textContent ?? '', /Loading Habitica configuration/)
  await m.unmount()
  await act(async () => {
    resolveResponse(viewResponse(configView()))
  })
})

test('renders the config summary without loading from the host', async () => {
  vi.stubGlobal('fetch', () => {
    throw new Error('unexpected fetch')
  })
  const m = await mount(createElement(HabiticaSettingsFromHost, { t: testTranslator(), view: 'summary' }))
  assert.match(m.container.textContent ?? '', /Configure the Habitica account/)
  await m.unmount()
})

test('reports refused and failed config saves from the host route', async () => {
  for (const save of [
    async () => viewResponse({}, 400),
    async () => {
      throw new Error('offline')
    },
  ]) {
    let saved = false
    vi.stubGlobal('fetch', async (_input: string | URL | Request, init?: RequestInit) => {
      if (init?.method === 'PUT') {
        saved = true
        return save()
      }
      return viewResponse(configView())
    })
    const m = await mount(createElement(HabiticaSettingsFromHost, { t: testTranslator(), view: 'page' }))
    await act(async () => {})
    await submit(query(m.container, 'form') as Element)
    assert.equal(saved, true)
    assert.match(query(m.container, '[role="alert"]')?.textContent ?? '', /Could not save/)
    await m.unmount()
  }
})

test('renders the configuration summary without requiring a form', async () => {
  const m = await mount(createElement(HabiticaSettings, { t: testTranslator(), view: 'summary' }))
  assert.match(m.container.textContent ?? '', /Configure the Habitica account/)
  assert.equal(m.container.querySelector('form'), null)
  await m.unmount()
})

test('renders unavailable and loading states', async () => {
  const unavailable = await mount(createElement(HabiticaSettings, { t: testTranslator(), view: 'page' }))
  assert.match(query(unavailable.container, '[role="alert"]')?.textContent ?? '', /unavailable/)
  await unavailable.unmount()

  const noNamespace = await mount(createElement(HabiticaSettings, {
    t: testTranslator(),
    view: 'page',
    form: form({ state: { status: 'unavailable', writable: false } }),
  }))
  assert.match(query(noNamespace.container, '[role="alert"]')?.textContent ?? '', /unavailable/)
  await noNamespace.unmount()

  const loading = await mount(createElement(HabiticaSettings, {
    t: testTranslator(),
    view: 'page',
    form: form({ state: { status: 'loading', writable: false } }),
  }))
  assert.match(query(loading.container, '[role="status"]')?.textContent ?? '', /Loading Habitica configuration/)
  await loading.unmount()
})

test('renders accepted values and saves all fields through the host form', async () => {
  const calls: Array<{ ops: ReadonlyArray<{ op: 'set'; path: [string]; value: unknown }>; revision?: number }> = []
  const settingsForm = form({
    mutate: async (ops, revision) => {
      calls.push({ ops, ...(revision === undefined ? {} : { revision }) })
      return true
    },
  })
  const m = await mount(createElement(HabiticaSettings, { t: testTranslator(), view: 'page', form: settingsForm }))
  assert.equal(input(m.container, 'baseUrl').value, value.baseUrl)
  assert.equal(input(m.container, 'userId').value, value.userId)
  assert.equal(input(m.container, 'apiToken').value, value.apiToken)
  assert.equal(input(m.container, 'apiToken').type, 'password')
  assert.equal(input(m.container, 'clientName').value, value.clientName)
  assert.equal(input(m.container, 'requestTimeoutMs').value, '12000')
  assert.equal(input(m.container, 'taskLimit').value, '50')
  assert.equal(document.querySelectorAll('style[data-plugin-css="dsh-habitica"]').length, 1)

  await typeText(input(m.container, 'userId'), 'user-2')
  await typeText(input(m.container, 'apiToken'), 'token-2')
  await typeText(input(m.container, 'clientName'), 'dsh-browser')
  await submit(query(m.container, 'form') as Element)
  assert.equal(calls.length, 1)
  assert.deepEqual(calls[0]?.ops, [
    { op: 'set', path: ['baseUrl'], value: value.baseUrl },
    { op: 'set', path: ['userId'], value: 'user-2' },
    { op: 'set', path: ['apiToken'], value: 'token-2' },
    { op: 'set', path: ['clientName'], value: 'dsh-browser' },
    { op: 'set', path: ['requestTimeoutMs'], value: 12000 },
    { op: 'set', path: ['taskLimit'], value: 50 },
  ])
  assert.match(query(m.container, '[role="status"]')?.textContent ?? '', /Configuration saved/)
  await m.unmount()
})

test('preserves a redacted API token when it is not re-entered', async () => {
  const calls: Array<{ ops: ReadonlyArray<{ op: 'set'; path: [string]; value: unknown }>; revision?: number }> = []
  const settingsForm = form({
    state: { status: 'ready', value: { ...value, apiToken: undefined }, writable: true },
    mutate: async (ops, revision) => {
      calls.push({ ops, ...(revision === undefined ? {} : { revision }) })
      return true
    },
  })
  const m = await mount(createElement(HabiticaSettings, { t: testTranslator(), view: 'page', form: settingsForm }))
  assert.equal(input(m.container, 'apiToken').value, '')
  await submit(query(m.container, 'form') as Element)
  assert.equal(calls[0]?.ops.some(op => op.path[0] === 'apiToken'), false)
  await m.unmount()
})

test('uses defaults for missing or invalid accepted values', async () => {
  const m = await mount(createElement(HabiticaSettings, {
    t: testTranslator(),
    view: 'page',
    form: form({ state: { status: 'ready', value: { baseUrl: 'http://localhost:3000', userId: 'user-1', requestTimeoutMs: 'bad' }, writable: true } }),
  }))
  assert.equal(input(m.container, 'baseUrl').value, 'http://localhost:3000')
  assert.equal(input(m.container, 'userId').value, 'user-1')
  assert.equal(input(m.container, 'apiToken').value, '')
  assert.equal(input(m.container, 'clientName').value, 'dsh-habitica')
  assert.equal(input(m.container, 'requestTimeoutMs').value, '15000')
  assert.equal(input(m.container, 'taskLimit').value, '100')
  await m.unmount()
})

test('rejects invalid URLs and numeric ranges without writing', async () => {
  let writes = 0
  const settingsForm = form({ mutate: async () => { writes += 1; return true } })
  const m = await mount(createElement(HabiticaSettings, { t: testTranslator(), view: 'page', form: settingsForm }))
  await typeText(input(m.container, 'baseUrl'), 'not-a-url')
  await typeText(input(m.container, 'requestTimeoutMs'), '10')
  await typeText(input(m.container, 'taskLimit'), '0')
  await submit(query(m.container, 'form') as Element)
  assert.equal(writes, 0)
  assert.match(query(m.container, '[role="alert"]')?.textContent ?? '', /Could not save/)

  await typeText(input(m.container, 'baseUrl'), 'ftp://habitica.example')
  await typeText(input(m.container, 'requestTimeoutMs'), '60001')
  await typeText(input(m.container, 'taskLimit'), '501')
  await submit(query(m.container, 'form') as Element)
  assert.equal(writes, 0)
  await m.unmount()
})

test('reports refused and failed writes', async () => {
  for (const mutate of [async () => false, async () => { throw new Error('offline') }]) {
    const m = await mount(createElement(HabiticaSettings, {
      t: testTranslator(),
      view: 'page',
      form: form({ mutate }),
    }))
    await submit(query(m.container, 'form') as Element)
    assert.match(query(m.container, '[role="alert"]')?.textContent ?? '', /Could not save/)
    await m.unmount()
  }
})

test('disables the form when the host configuration is read-only', async () => {
  const m = await mount(createElement(HabiticaSettings, {
    t: testTranslator(),
    view: 'page',
    form: form({ state: { status: 'ready', value, writable: false } }),
  }))
  assert.equal(input(m.container, 'userId').disabled, true)
  assert.equal(buttonByText(m.container, 'Save configuration').hasAttribute('disabled'), true)
  await m.unmount()
})

test('prevents duplicate submissions while a write is pending', async () => {
  const pending = deferred<boolean>()
  let writes = 0
  const settingsForm = form({
    mutate: async () => {
      writes += 1
      return pending.promise
    },
  })
  const m = await mount(createElement(HabiticaSettings, { t: testTranslator(), view: 'page', form: settingsForm }))
  await submit(query(m.container, 'form') as Element)
  await submit(query(m.container, 'form') as Element)
  assert.equal(writes, 1)
  assert.equal(buttonByText(m.container, 'Saving…').hasAttribute('disabled'), true)
  await act(async () => pending.resolve(true))
  assert.match(query(m.container, '[role="status"]')?.textContent ?? '', /Configuration saved/)
  await m.unmount()
})
