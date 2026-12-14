import assert from 'node:assert/strict'
import { act } from 'react'
import { afterEach, test, vi } from 'vitest'
import { API_ROUTE, type PanelState, type TaskType } from '../../src/shared/habitica'
import { HabiticaPanel } from '../../src/client/panel'
import { click, createElement, mount, query, submit, testTranslator, typeText } from './harness'

const state: PanelState = {
  user: {
    id: 'user-1',
    name: 'Ada',
    hp: 40.4,
    maxHp: 50,
    mp: 20,
    maxMp: 30,
    xp: 100,
    toNextLevel: 200,
    gp: 300.8,
    level: 7,
    characterClass: 'warrior',
  },
  tasks: [
    { id: 'todo-1', text: 'Read', type: 'todo', notes: '', completed: false, priority: 1, value: 2, tags: [] },
    { id: 'todo-2', text: 'Write', type: 'todo', notes: 'Draft', completed: false, priority: 1, value: 3, tags: [], dueDate: '2026-12-10' },
    { id: 'todo-3', text: 'Archive', type: 'todo', notes: '', completed: true, priority: 1, value: 1, tags: [] },
    { id: 'todo-4', text: 'Plan', type: 'todo', notes: '', completed: false, priority: 1, value: 1, tags: [], dueDate: '' },
    { id: 'daily-1', text: 'Walk', type: 'daily', notes: 'Outside', completed: true, priority: 2, value: 4, tags: [] },
    { id: 'daily-2', text: 'Exercise', type: 'daily', notes: '', completed: false, priority: 2, value: 4, tags: [] },
    { id: 'habit-1', text: 'Meditate', type: 'habit', notes: '', completed: false, priority: 1, value: 1, tags: [], dueDate: '2026-12-09' },
    { id: 'habit-2', text: 'Read', type: 'habit', notes: 'Ten pages', completed: true, priority: 1, value: 1, tags: [] },
    { id: 'reward-1', text: 'Watch an episode', type: 'reward', notes: 'One episode', completed: false, priority: 1, value: 10, tags: [] },
    { id: 'reward-2', text: 'Buy a book', type: 'reward', notes: '', completed: false, priority: 1, value: 20, tags: [] },
  ],
}

function deferred<T>(): { promise: Promise<T>; resolve: (value: T) => void; reject: (reason: unknown) => void } {
  let resolve = (_value: T): void => {}
  let reject = (_reason: unknown): void => {}
  const promise = new Promise<T>((done, fail) => {
    resolve = done
    reject = fail
  })
  return { promise, resolve, reject }
}

function response(payload: unknown, status = 200): Response {
  return new Response(JSON.stringify(payload), { status })
}

function buttonByText(container: HTMLElement, text: string): Element {
  const button = [...container.querySelectorAll('button')].find(candidate => candidate.textContent === text)
  assert.ok(button !== undefined)
  return button
}

function taskSection(container: HTMLElement, type: TaskType): HTMLElement {
  const section = query(container, `[data-task-type="${type}"]`)
  assert.ok(section instanceof HTMLElement)
  return section
}

function taskInput(container: HTMLElement, type: TaskType): HTMLInputElement {
  const input = taskSection(container, type).querySelector('input')
  assert.ok(input instanceof HTMLInputElement)
  return input
}

function taskForm(container: HTMLElement, type: TaskType): Element {
  const form = taskSection(container, type).querySelector('form')
  assert.ok(form !== null)
  return form
}

afterEach(() => {
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

test('shows loading first, injects styles once, and renders Habitica-style columns', async () => {
  const pending = deferred<Response>()
  vi.stubGlobal('fetch', () => pending.promise)
  const m = await mount(createElement(HabiticaPanel, { t: testTranslator() }))
  assert.notEqual(query(m.container, '.dsh-habitica-status'), null)
  assert.equal(document.querySelectorAll('style[data-plugin-css="dsh-habitica"]').length, 1)
  const panel = query(m.container, '.dsh-habitica-panel')
  assert.ok(panel instanceof HTMLElement)
  assert.equal(getComputedStyle(panel).overflowY, 'auto')
  await act(async () => pending.resolve(response(state)))
  assert.equal(query(m.container, '.dsh-habitica-user')?.textContent, 'Ada')
  assert.match(query(m.container, '.dsh-habitica-stats')?.textContent ?? '', /40 \/ 50/)
  assert.match(query(m.container, '.dsh-habitica-stats')?.textContent ?? '', /300/)
  assert.equal(m.container.querySelectorAll('.dsh-habitica-column').length, 4)
  assert.equal(taskSection(m.container, 'habit').querySelector('h3')?.textContent, 'Habits')
  assert.equal(taskSection(m.container, 'daily').querySelector('h3')?.textContent, 'Dailies')
  assert.equal(taskSection(m.container, 'todo').querySelector('h3')?.textContent, 'To-dos')
  assert.equal(taskSection(m.container, 'reward').querySelector('h3')?.textContent, 'Rewards')
  assert.equal(taskSection(m.container, 'reward').parentElement?.classList.contains('dsh-habitica-columns'), true)
  assert.equal(taskSection(m.container, 'habit').querySelectorAll('.dsh-habitica-task').length, 2)
  assert.equal(taskSection(m.container, 'daily').querySelectorAll('.dsh-habitica-task').length, 2)
  assert.equal(taskSection(m.container, 'todo').querySelectorAll('.dsh-habitica-task').length, 4)
  assert.equal(taskSection(m.container, 'reward').querySelectorAll('.dsh-habitica-task').length, 2)
  assert.equal(taskSection(m.container, 'daily').querySelector('.dsh-habitica-task-check')?.getAttribute('aria-pressed'), 'true')
  assert.equal(taskSection(m.container, 'todo').querySelector('.dsh-habitica-task-date')?.textContent, '2026-12-10')
  assert.equal(taskSection(m.container, 'todo').querySelector('.dsh-habitica-task-value')?.textContent, '2')
  assert.equal(m.container.querySelectorAll('.dsh-habitica-add-icon svg').length, 4)
  assert.equal(m.container.querySelectorAll('.dsh-habitica-habit-score').length, 4)
  assert.equal(m.container.querySelectorAll('.dsh-habitica-habit-score svg').length, 4)
  assert.notEqual(query(m.container, '.dsh-habitica-task-check svg'), null)
  assert.notEqual(query(m.container, '.dsh-habitica-task-value svg'), null)
  assert.equal(m.container.querySelectorAll('.dsh-habitica-score-up').length, 2)
  assert.equal(m.container.querySelectorAll('.dsh-habitica-score-down').length, 2)
  await m.unmount()
})

test('formats task values as whole numbers', async () => {
  const values = [29.3837180436578, 50.25693198254429, 7.5, -3.456, 0.004, -0.004, 12]
  const tasks = values.map((value, index) => ({
    id: `todo-${index}`,
    text: `Task ${index}`,
    type: 'todo' as const,
    notes: '',
    completed: false,
    priority: 1,
    value,
    tags: [],
  }))
  vi.stubGlobal('fetch', async () => response({ ...state, tasks }))
  const m = await mount(createElement(HabiticaPanel, { t: testTranslator() }))
  const rendered = [...m.container.querySelectorAll('.dsh-habitica-task-value')].map(element => element.textContent)
  assert.deepEqual(rendered, ['29', '50', '8', '-3', '0', '0', '12'])
  await m.unmount()
})

test('renders per-column empty states and a dash for an unknown class', async () => {
  vi.stubGlobal('fetch', async () => response({ ...state, user: { ...state.user, characterClass: '' }, tasks: [] }))
  const m = await mount(createElement(HabiticaPanel, { t: testTranslator() }))
  assert.equal(m.container.querySelectorAll('.dsh-habitica-empty').length, 4)
  assert.match(taskSection(m.container, 'habit').textContent ?? '', /These are your habits/)
  assert.match(taskSection(m.container, 'daily').textContent ?? '', /These are your dailies/)
  assert.match(taskSection(m.container, 'todo').textContent ?? '', /These are your to-dos/)
  assert.match(taskSection(m.container, 'reward').textContent ?? '', /These are your rewards/)
  assert.equal(m.container.querySelectorAll('.dsh-habitica-empty-icon svg').length, 4)
  assert.equal(taskSection(m.container, 'reward').querySelectorAll('.dsh-habitica-task').length, 0)
  assert.match(query(m.container, '.dsh-habitica-stats')?.textContent ?? '', /—/)
  await m.unmount()
})

test('shows setup guidance before credentials and loads the dashboard after refresh', async () => {
  let calls = 0
  vi.stubGlobal('fetch', async () => {
    calls += 1
    return response(calls === 1 ? { configured: false } : state)
  })
  const m = await mount(createElement(HabiticaPanel, { t: testTranslator() }))
  assert.match(query(m.container, '.dsh-habitica-setup')?.textContent ?? '', /Connect your Habitica account/)
  assert.match(query(m.container, '.dsh-habitica-setup')?.textContent ?? '', /Plugins → Habitica/)
  assert.equal(m.container.querySelectorAll('.dsh-habitica-column').length, 0)
  assert.equal(query(m.container, '[role="alert"]'), null)
  await click(buttonByText(m.container, 'Refresh'))
  assert.equal(m.container.querySelectorAll('.dsh-habitica-column').length, 4)
  assert.equal(query(m.container, '.dsh-habitica-setup'), null)
  await m.unmount()
})

test('shows the sanitized host error code and message', async () => {
  vi.stubGlobal('fetch', async () => response({
    error: { code: 'HABITICA_AUTH', message: 'Habitica rejected the configured credentials.' },
  }, 502))
  const m = await mount(createElement(HabiticaPanel, { t: testTranslator() }))
  const alert = query(m.container, '[role="alert"]')
  assert.ok(alert !== null)
  assert.match(alert.textContent ?? '', /HABITICA_AUTH/)
  assert.match(alert.textContent ?? '', /Habitica rejected the configured credentials/)
  assert.equal(query(m.container, '.dsh-habitica-error-code')?.textContent, 'HABITICA_AUTH')
  await m.unmount()
})

test('shows an alert for host and malformed response failures', async () => {
  const outcomes: Array<() => Promise<Response>> = [
    async () => new Response('failed', { status: 502 }),
    async () => response([], 502),
    async () => response({ error: {} }, 502),
    async () => response({}),
    async () => {
      throw new Error('offline')
    },
  ]
  for (const outcome of outcomes) {
    vi.stubGlobal('fetch', outcome)
    const m = await mount(createElement(HabiticaPanel, { t: testTranslator() }))
    assert.notEqual(query(m.container, '[role="alert"]'), null)
    await m.unmount()
  }
})

test('refreshes the state through the host route', async () => {
  let calls = 0
  vi.stubGlobal('fetch', async (_input: string | URL | Request) => {
    calls += 1
    return response(calls === 1 ? state : { ...state, user: { ...state.user, name: 'Ada Updated' } })
  })
  const m = await mount(createElement(HabiticaPanel, { t: testTranslator() }))
  await click(buttonByText(m.container, 'Refresh'))
  assert.equal(query(m.container, '.dsh-habitica-user')?.textContent, 'Ada Updated')
  assert.equal(calls, 2)
  await m.unmount()
})

test('filters each Habitica column independently', async () => {
  vi.stubGlobal('fetch', async () => response(state))
  const m = await mount(createElement(HabiticaPanel, { t: testTranslator() }))
  const habits = taskSection(m.container, 'habit')
  await click(buttonByText(habits, 'Open'))
  assert.equal(habits.querySelectorAll('.dsh-habitica-task').length, 1)
  assert.match(habits.textContent ?? '', /Meditate/)
  await click(buttonByText(habits, 'Done'))
  assert.equal(habits.querySelectorAll('.dsh-habitica-task').length, 1)
  assert.match(habits.textContent ?? '', /Ten pages/)

  const dailies = taskSection(m.container, 'daily')
  await click(buttonByText(dailies, 'Open'))
  assert.equal(dailies.querySelectorAll('.dsh-habitica-task').length, 1)
  assert.match(dailies.textContent ?? '', /Exercise/)
  await click(buttonByText(dailies, 'Done'))
  assert.equal(dailies.querySelectorAll('.dsh-habitica-task').length, 1)
  assert.match(dailies.textContent ?? '', /Walk/)

  const todos = taskSection(m.container, 'todo')
  await click(buttonByText(todos, 'Dated'))
  assert.equal(todos.querySelectorAll('.dsh-habitica-task').length, 1)
  assert.match(todos.textContent ?? '', /Write/)
  await click(buttonByText(todos, 'Done'))
  assert.equal(todos.querySelectorAll('.dsh-habitica-task').length, 1)
  assert.match(todos.textContent ?? '', /Archive/)
  await click(buttonByText(todos, 'All'))
  assert.equal(todos.querySelectorAll('.dsh-habitica-task').length, 4)
  await m.unmount()
})

test('creates a task from its column form and reloads the state', async () => {
  const calls: Array<{ input: string; init?: RequestInit }> = []
  const firstTask = state.tasks[0]
  assert.ok(firstTask !== undefined)
  vi.stubGlobal('fetch', async (input: string | URL | Request, init?: RequestInit) => {
    calls.push({ input: String(input), ...(init === undefined ? {} : { init }) })
    if (init?.method === 'POST') return response({ task: firstTask }, 201)
    return response(calls.length === 1 ? state : {
      ...state,
      tasks: [...state.tasks, { ...firstTask, id: 'habit-3', text: 'Stretch', type: 'habit' }],
    })
  })
  const m = await mount(createElement(HabiticaPanel, { t: testTranslator() }))
  await typeText(taskInput(m.container, 'habit'), '  Stretch  ')
  await submit(taskForm(m.container, 'habit'))
  const post = calls.find(call => call.init?.method === 'POST')
  assert.equal(post?.input, `${API_ROUTE}/tasks`)
  assert.equal(post?.init?.body, JSON.stringify({ text: 'Stretch', type: 'habit' }))
  assert.equal(taskSection(m.container, 'habit').querySelectorAll('.dsh-habitica-task').length, 3)
  assert.equal(taskInput(m.container, 'habit').value, '')
  await m.unmount()
})

test('does not submit blank task text', async () => {
  const calls: string[] = []
  vi.stubGlobal('fetch', async (input: string | URL | Request) => {
    calls.push(String(input))
    return response(state)
  })
  const m = await mount(createElement(HabiticaPanel, { t: testTranslator() }))
  await submit(taskForm(m.container, 'habit'))
  assert.deepEqual(calls, [`${API_ROUTE}/state`])
  await m.unmount()
})

test('disables column inputs and shows progress while creating a reward', async () => {
  const post = deferred<Response>()
  const calls: Array<{ input: string; init?: RequestInit }> = []
  vi.stubGlobal('fetch', async (input: string | URL | Request, init?: RequestInit) => {
    calls.push({ input: String(input), ...(init === undefined ? {} : { init }) })
    if (init?.method === 'POST') return post.promise
    return response(state)
  })
  const m = await mount(createElement(HabiticaPanel, { t: testTranslator() }))
  await typeText(taskInput(m.container, 'reward'), 'Buy a book')
  await submit(taskForm(m.container, 'reward'))
  assert.equal(taskInput(m.container, 'reward').placeholder, 'Adding…')
  assert.equal(taskInput(m.container, 'habit').disabled, true)
  assert.equal(taskInput(m.container, 'daily').disabled, true)
  assert.equal(taskInput(m.container, 'todo').disabled, true)
  assert.equal(taskInput(m.container, 'reward').disabled, true)
  assert.equal(calls.find(call => call.init?.method === 'POST')?.init?.body, JSON.stringify({ text: 'Buy a book', type: 'reward' }))
  await act(async () => post.resolve(response({ task: state.tasks[0] }, 201)))
  await m.unmount()
})

test('scores habits up and down and toggles daily or todo completion', async () => {
  const calls: Array<{ input: string; init?: RequestInit }> = []
  vi.stubGlobal('fetch', async (input: string | URL | Request, init?: RequestInit) => {
    calls.push({ input: String(input), ...(init === undefined ? {} : { init }) })
    return response(init?.method === 'POST' ? { delta: 2 } : state)
  })
  const m = await mount(createElement(HabiticaPanel, { t: testTranslator() }))
  const habitUp = query(m.container, '[aria-label="Score up: Meditate"]')
  const habitDown = query(m.container, '[aria-label="Score down: Meditate"]')
  const todoUp = query(taskSection(m.container, 'todo'), '[aria-label="Score up: Read"]')
  const dailyDown = query(m.container, '[aria-label="Score down: Walk"]')
  assert.ok(habitUp !== null && habitDown !== null && todoUp !== null && dailyDown !== null)
  await click(habitUp)
  await click(habitDown)
  await click(todoUp)
  await click(dailyDown)
  const posts = calls.filter(call => call.init?.method === 'POST')
  assert.equal(posts[0]?.input, `${API_ROUTE}/tasks/habit-1/score`)
  assert.equal(posts[0]?.init?.body, JSON.stringify({ direction: 'up' }))
  assert.equal(posts[1]?.init?.body, JSON.stringify({ direction: 'down' }))
  assert.equal(posts[2]?.input, `${API_ROUTE}/tasks/todo-1/score`)
  assert.equal(posts[2]?.init?.body, JSON.stringify({ direction: 'up' }))
  assert.equal(posts[3]?.input, `${API_ROUTE}/tasks/daily-1/score`)
  assert.equal(posts[3]?.init?.body, JSON.stringify({ direction: 'down' }))
  await m.unmount()
})

test('updates the clicked daily immediately and keeps it after the reload', async () => {
  const post = deferred<Response>()
  const reload = deferred<Response>()
  let calls = 0
  vi.stubGlobal('fetch', async (_input: string | URL | Request, init?: RequestInit) => {
    calls += 1
    if (init?.method === 'POST') return post.promise
    return calls === 1 ? response(state) : reload.promise
  })
  const m = await mount(createElement(HabiticaPanel, { t: testTranslator() }))
  const check = query(m.container, '[aria-label="Score up: Exercise"]')
  assert.ok(check !== null)
  assert.equal(check.getAttribute('aria-pressed'), 'false')
  await click(check)
  assert.equal(check.getAttribute('aria-pressed'), 'true')
  const target = state.tasks.find(task => task.id === 'daily-2')
  assert.ok(target !== undefined)
  const updated = { ...target, completed: true }
  await act(async () => {
    post.resolve(response({ delta: 2 }))
  })
  assert.equal(check.getAttribute('aria-pressed'), 'true')
  await act(async () => {
    reload.resolve(response({ ...state, tasks: state.tasks.map(task => task.id === updated.id ? updated : task) }))
  })
  assert.equal(check.getAttribute('aria-pressed'), 'true')
  await m.unmount()
})

test('reverts an optimistic daily update when scoring fails', async () => {
  let posts = 0
  vi.stubGlobal('fetch', async (_input: string | URL | Request, init?: RequestInit) => {
    if (init?.method === 'POST') {
      posts += 1
      return new Response('failed', { status: 502 })
    }
    return response(state)
  })
  const m = await mount(createElement(HabiticaPanel, { t: testTranslator() }))
  const check = query(m.container, '[aria-label="Score up: Exercise"]')
  assert.ok(check !== null)
  await click(check)
  assert.equal(posts, 1)
  assert.equal(check.getAttribute('aria-pressed'), 'false')
  assert.notEqual(query(m.container, '[role="alert"]'), null)
  await m.unmount()
})

test('shows an alert when create or score fails', async () => {
  vi.stubGlobal('fetch', async (_input: string | URL | Request, init?: RequestInit) => {
    if (init?.method === 'POST') return new Response('failed', { status: 502 })
    return response(state)
  })
  const m = await mount(createElement(HabiticaPanel, { t: testTranslator() }))
  await typeText(taskInput(m.container, 'habit'), 'Stretch')
  await submit(taskForm(m.container, 'habit'))
  assert.notEqual(query(m.container, '[role="alert"]'), null)
  const up = query(m.container, '[aria-label="Score up: Meditate"]')
  assert.ok(up !== null)
  await click(up)
  assert.notEqual(query(m.container, '[role="alert"]'), null)
  await m.unmount()
})

test('ignores a create response that settles after unmount', async () => {
  const post = deferred<Response>()
  vi.stubGlobal('fetch', async (_input: string | URL | Request, init?: RequestInit) => {
    if (init?.method === 'POST') return post.promise
    return response(state)
  })
  const m = await mount(createElement(HabiticaPanel, { t: testTranslator() }))
  await typeText(taskInput(m.container, 'habit'), 'Stretch')
  await submit(taskForm(m.container, 'habit'))
  await m.unmount()
  await act(async () => post.resolve(response({ task: state.tasks[0] }, 201)))
})

test('aborts the initial request when the panel unmounts', async () => {
  vi.stubGlobal('fetch', (_input: string | URL | Request, init?: RequestInit) => new Promise<Response>((_resolve, reject) => {
    init?.signal?.addEventListener('abort', () => reject(init.signal?.reason), { once: true })
  }))
  const m = await mount(createElement(HabiticaPanel, { t: testTranslator() }))
  await m.unmount()
  await act(async () => {})
})

test('ignores refresh success and failure after unmount', async () => {
  for (const fails of [false, true]) {
    const refresh = deferred<Response>()
    let calls = 0
    vi.stubGlobal('fetch', async () => {
      calls += 1
      return calls === 1 ? response(state) : refresh.promise
    })
    const m = await mount(createElement(HabiticaPanel, { t: testTranslator() }))
    await click(buttonByText(m.container, 'Refresh'))
    await m.unmount()
    await act(async () => {
      if (fails) refresh.reject(new Error('offline'))
      else refresh.resolve(response(state))
    })
  }
})

test('ignores a create failure that settles after unmount', async () => {
  const post = deferred<Response>()
  vi.stubGlobal('fetch', async (_input: string | URL | Request, init?: RequestInit) => {
    if (init?.method === 'POST') return post.promise
    return response(state)
  })
  const m = await mount(createElement(HabiticaPanel, { t: testTranslator() }))
  await typeText(taskInput(m.container, 'habit'), 'Stretch')
  await submit(taskForm(m.container, 'habit'))
  await m.unmount()
  await act(async () => post.reject(new Error('offline')))
})

test('does not start a second score while one is pending', async () => {
  const post = deferred<Response>()
  let posts = 0
  vi.stubGlobal('fetch', async (_input: string | URL | Request, init?: RequestInit) => {
    if (init?.method === 'POST') {
      posts += 1
      return post.promise
    }
    return response(state)
  })
  const m = await mount(createElement(HabiticaPanel, { t: testTranslator() }))
  const up = query(m.container, '[aria-label="Score up: Meditate"]')
  const down = query(m.container, '[aria-label="Score down: Meditate"]')
  assert.ok(up !== null && down !== null)
  await click(up)
  await click(down)
  assert.equal(posts, 1)
  await act(async () => post.resolve(response({ delta: 2 })))
  await m.unmount()
})

test('does not score while a refresh is loading', async () => {
  const refresh = deferred<Response>()
  let calls = 0
  let posts = 0
  vi.stubGlobal('fetch', async (_input: string | URL | Request, init?: RequestInit) => {
    calls += 1
    if (init?.method === 'POST') {
      posts += 1
      return response({ delta: 2 })
    }
    return calls === 1 ? response(state) : refresh.promise
  })
  const m = await mount(createElement(HabiticaPanel, { t: testTranslator() }))
  await click(buttonByText(m.container, 'Refresh'))
  const up = query(m.container, '[aria-label="Score up: Meditate"]')
  assert.ok(up !== null)
  await click(up)
  assert.equal(posts, 0)
  await act(async () => refresh.resolve(response(state)))
  await m.unmount()
})

test('ignores score success and failure after unmount', async () => {
  for (const fails of [false, true]) {
    const post = deferred<Response>()
    vi.stubGlobal('fetch', async (_input: string | URL | Request, init?: RequestInit) => {
      if (init?.method === 'POST') return post.promise
      return response(state)
    })
    const m = await mount(createElement(HabiticaPanel, { t: testTranslator() }))
    const up = query(m.container, '[aria-label="Score up: Meditate"]')
    assert.ok(up !== null)
    await click(up)
    await m.unmount()
    await act(async () => {
      if (fails) post.reject(new Error('offline'))
      else post.resolve(response({ delta: 2 }))
    })
  }
})

test('refreshes at the Habitica day start and shows reset dailies', async () => {
  vi.useFakeTimers()
  vi.setSystemTime(new Date('2026-12-14T23:00:00Z'))
  let calls = 0
  const rawUser = { ...state.user, preferences: { dayStart: 0, timezoneOffset: 0 } }
  vi.stubGlobal('fetch', async () => {
    calls += 1
    const tasks = calls === 1
      ? state.tasks
      : state.tasks.map(task => task.type === 'daily' ? { ...task, completed: false } : task)
    return response({ configured: true, user: rawUser, tasks })
  })
  const m = await mount(createElement(HabiticaPanel, { t: testTranslator() }))
  assert.equal(taskSection(m.container, 'daily').querySelector('.dsh-habitica-task-check')?.getAttribute('aria-pressed'), 'true')
  await act(async () => {
    await vi.advanceTimersByTimeAsync(60 * 60 * 1000 + 5_000)
  })
  assert.equal(calls, 2)
  assert.equal(taskSection(m.container, 'daily').querySelector('.dsh-habitica-task-check')?.getAttribute('aria-pressed'), 'false')
  await m.unmount()
})

test('refreshes when the panel becomes visible or focused', async () => {
  let calls = 0
  vi.stubGlobal('fetch', async () => {
    calls += 1
    return response(state)
  })
  const m = await mount(createElement(HabiticaPanel, { t: testTranslator() }))
  assert.equal(calls, 1)
  await act(async () => {
    document.dispatchEvent(new Event('visibilitychange'))
  })
  assert.equal(calls, 2)
  await act(async () => {
    window.dispatchEvent(new Event('focus'))
  })
  assert.equal(calls, 3)
  await m.unmount()
})

test('does not refresh while the document is hidden', async () => {
  let calls = 0
  vi.stubGlobal('fetch', async () => {
    calls += 1
    return response(state)
  })
  const m = await mount(createElement(HabiticaPanel, { t: testTranslator() }))
  assert.equal(calls, 1)
  Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'hidden' })
  await act(async () => {
    document.dispatchEvent(new Event('visibilitychange'))
  })
  await act(async () => {
    window.dispatchEvent(new Event('focus'))
  })
  assert.equal(calls, 1)
  Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'visible' })
  await m.unmount()
})

test('cancels a scheduled refresh that settles after unmount', async () => {
  vi.useFakeTimers()
  vi.setSystemTime(new Date('2026-12-14T23:00:00Z'))
  const refresh = deferred<Response>()
  const rawUser = { ...state.user, preferences: { dayStart: 0, timezoneOffset: 0 } }
  let calls = 0
  vi.stubGlobal('fetch', async () => {
    calls += 1
    if (calls === 1) return response({ configured: true, user: rawUser, tasks: state.tasks })
    return refresh.promise
  })
  const m = await mount(createElement(HabiticaPanel, { t: testTranslator() }))
  await act(async () => {
    await vi.advanceTimersByTimeAsync(60 * 60 * 1000 + 5_000)
  })
  assert.equal(calls, 2)
  await m.unmount()
  await act(async () => {
    refresh.resolve(response({ configured: true, user: rawUser, tasks: state.tasks }))
  })
})

test('ignores an older response that settles after a newer refresh', async () => {
  const first = deferred<Response>()
  const second = deferred<Response>()
  let calls = 0
  vi.stubGlobal('fetch', async () => {
    calls += 1
    return calls === 1 ? first.promise : second.promise
  })
  const m = await mount(createElement(HabiticaPanel, { t: testTranslator() }))
  await act(async () => {
    document.dispatchEvent(new Event('visibilitychange'))
  })
  await act(async () => {
    second.resolve(response({ ...state, user: { ...state.user, name: 'Ada Newer' } }))
  })
  await act(async () => {
    first.reject(new Error('offline'))
  })
  assert.equal(query(m.container, '.dsh-habitica-user')?.textContent, 'Ada Newer')
  assert.equal(query(m.container, '[role="alert"]'), null)
  await m.unmount()
})
