import assert from 'node:assert/strict'
import { test } from 'vitest'
import {
  asNumber,
  asRecord,
  asString,
  parseHabiticaConfig,
  parseHabiticaConfigView,
  parseHabiticaTask,
  parseHabiticaTasks,
  parseHabiticaUser,
  nextDailyResetDelay,
  parsePanelResponse,
  parsePanelState,
  parseScoreDirection,
  parseTaskInput,
  parseTaskType,
  parseTaskUpdate,
  replacePanelTask,
  type HabiticaTask,
  type HabiticaUser,
} from '../../src/shared/habitica'

test('record and scalar guards reject non-matching values', () => {
  assert.deepEqual(asRecord({ value: 1 }), { value: 1 })
  assert.equal(asRecord(null), undefined)
  assert.equal(asRecord([]), undefined)
  assert.equal(asRecord('value'), undefined)
  assert.equal(asString('value'), 'value')
  assert.equal(asString(1), undefined)
  assert.equal(asNumber(1.5), 1.5)
  assert.equal(asNumber(Number.NaN), undefined)
  assert.equal(asNumber(Number.POSITIVE_INFINITY), undefined)
  assert.equal(asNumber('1'), undefined)
})

test('task types and score directions parse only supported values', () => {
  assert.equal(parseTaskType('habit'), 'habit')
  assert.equal(parseTaskType('daily'), 'daily')
  assert.equal(parseTaskType('todo'), 'todo')
  assert.equal(parseTaskType('reward'), 'reward')
  assert.equal(parseTaskType('other'), undefined)
  assert.equal(parseScoreDirection('up'), 'up')
  assert.equal(parseScoreDirection('down'), 'down')
  assert.equal(parseScoreDirection('sideways'), undefined)
})

test('tasks normalize upstream fields and discard invalid tags', () => {
  assert.deepEqual(parseHabiticaTask({
    _id: 'task-1',
    text: 'Read',
    type: 'daily',
    notes: 'Chapter one',
    completed: true,
    priority: 2,
    value: 12.5,
    tags: ['learning', 1, null],
    date: '2026-12-10',
  }), {
    id: 'task-1',
    text: 'Read',
    type: 'daily',
    notes: 'Chapter one',
    completed: true,
    priority: 2,
    value: 12.5,
    tags: ['learning'],
    dueDate: '2026-12-10',
  })
})

test('tasks accept normalized IDs and apply defaults', () => {
  assert.deepEqual(parseHabiticaTask({ id: 'task-2', text: 'Walk', type: 'habit' }), {
    id: 'task-2',
    text: 'Walk',
    type: 'habit',
    notes: '',
    completed: false,
    priority: 1,
    value: 0,
    tags: [],
  })
})

test('tasks reject malformed values', () => {
  assert.equal(parseHabiticaTask(null), undefined)
  assert.equal(parseHabiticaTask({ text: 'Read', type: 'todo' }), undefined)
  assert.equal(parseHabiticaTask({ _id: 'task-1', type: 'todo' }), undefined)
  assert.equal(parseHabiticaTask({ _id: 'task-1', text: 'Read', type: 'other' }), undefined)
})

test('users normalize upstream profile and stats', () => {
  assert.deepEqual(parseHabiticaUser({
    _id: 'user-1',
    profile: { name: 'Ada' },
    stats: { hp: 40, maxHp: 50, mp: 20, maxMP: 30, xp: 100, toNextLevel: 200, gp: 300, lvl: 7, class: 'warrior' },
  }), {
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
  })
})

test('users accept normalized flat fields and defaults', () => {
  assert.deepEqual(parseHabiticaUser({ id: 'user-2', name: 'Grace', level: 3, maxMp: 10, characterClass: 'mage' }), {
    id: 'user-2',
    name: 'Grace',
    hp: 0,
    maxHp: 0,
    mp: 0,
    maxMp: 10,
    xp: 0,
    toNextLevel: 0,
    gp: 0,
    level: 3,
    characterClass: 'mage',
  })
})

test('users reject malformed values', () => {
  assert.equal(parseHabiticaUser(null), undefined)
  assert.equal(parseHabiticaUser({ profile: { name: 'Ada' }, stats: {} }), undefined)
  assert.equal(parseHabiticaUser({ _id: 'user-1', stats: {} }), undefined)
})

test('users expose cron needs and valid day-start preferences', () => {
  const parsed = parseHabiticaUser({
    _id: 'user-1',
    profile: { name: 'Ada' },
    stats: {},
    needsCron: true,
    preferences: { dayStart: 4, timezoneOffset: -480 },
  })
  assert.equal(parsed?.needsCron, true)
  assert.equal(parsed?.dayStart, 4)
  assert.equal(parsed?.timezoneOffset, -480)
})

test('users omit false cron needs and invalid preferences', () => {
  const parsed = parseHabiticaUser({
    _id: 'user-1',
    profile: { name: 'Ada' },
    stats: {},
    needsCron: false,
    preferences: { dayStart: 24, timezoneOffset: 'east' },
  })
  assert.equal(parsed?.needsCron, undefined)
  assert.equal(parsed?.dayStart, undefined)
  assert.equal(parsed?.timezoneOffset, undefined)
})

test('daily reset delays target the configured Habitica day start', () => {
  assert.equal(nextDailyResetDelay(Date.parse('2026-12-14T23:59:00Z'), 0, 0), 60_000)
  assert.equal(nextDailyResetDelay(Date.parse('2026-12-14T02:00:00Z'), 4, 0), 2 * 3_600_000)
  assert.equal(nextDailyResetDelay(Date.parse('2026-12-14T00:00:00Z'), 0, 0), 24 * 3_600_000)
  assert.equal(nextDailyResetDelay(Date.parse('2026-12-14T00:01:00Z'), 0, 0), 24 * 3_600_000 - 60_000)
  assert.equal(nextDailyResetDelay(Date.parse('2026-12-14T12:00:00Z'), 4, 0), 16 * 3_600_000)
  assert.equal(nextDailyResetDelay(Date.parse('2026-12-14T12:00:00Z'), 4, -480), 8 * 3_600_000)
  assert.equal(nextDailyResetDelay(Date.parse('2026-12-14T12:00:00Z'), 4, 300), 21 * 3_600_000)
  assert.equal(nextDailyResetDelay(Date.parse('2026-12-14T12:00:00Z'), 28, 0), 16 * 3_600_000)
})

test('panel task replacement updates configured panels only', () => {
  const user: HabiticaUser = {
    id: 'user-1',
    name: 'Ada',
    hp: 0,
    maxHp: 0,
    mp: 0,
    maxMp: 0,
    xp: 0,
    toNextLevel: 0,
    gp: 0,
    level: 1,
    characterClass: '',
  }
  const task: HabiticaTask = { id: 'task-1', text: 'Read', type: 'todo', notes: '', completed: false, priority: 1, value: 0, tags: [] }
  const other: HabiticaTask = { ...task, id: 'task-2' }
  const updated: HabiticaTask = { ...task, completed: true }
  assert.equal(replacePanelTask(null, updated), null)
  assert.deepEqual(replacePanelTask({ configured: false }, updated), { configured: false })
  assert.deepEqual(replacePanelTask({ configured: true, user, tasks: [task, other] }, updated), {
    configured: true,
    user,
    tasks: [updated, other],
  })
})

test('task lists and panel state validate every item', () => {
  const task = { _id: 'task-1', text: 'Read', type: 'todo' }
  assert.deepEqual(parseHabiticaTasks([task]), [parseHabiticaTask(task)])
  assert.equal(parseHabiticaTasks({}), undefined)
  assert.equal(parseHabiticaTasks([task, null]), undefined)
  const user = { _id: 'user-1', profile: { name: 'Ada' }, stats: {} }
  assert.deepEqual(parsePanelState({ user, tasks: [task] }), {
    user: parseHabiticaUser(user),
    tasks: [parseHabiticaTask(task)],
  })
  assert.equal(parsePanelState(null), undefined)
  assert.equal(parsePanelState({ user: null, tasks: [] }), undefined)
  assert.equal(parsePanelState({ user, tasks: [null] }), undefined)
})

test('panel responses distinguish setup and configured states', () => {
  assert.deepEqual(parsePanelResponse({ configured: false }), { configured: false })
  const user = { _id: 'user-1', profile: { name: 'Ada' }, stats: {} }
  const task = { _id: 'task-1', text: 'Read', type: 'todo' }
  assert.deepEqual(parsePanelResponse({ configured: true, user, tasks: [task] }), {
    configured: true,
    user: parseHabiticaUser(user),
    tasks: [parseHabiticaTask(task)],
  })
  assert.deepEqual(parsePanelResponse({ user, tasks: [task] }), {
    configured: true,
    user: parseHabiticaUser(user),
    tasks: [parseHabiticaTask(task)],
  })
  assert.equal(parsePanelResponse(null), undefined)
  assert.equal(parsePanelResponse({ configured: true, user: null, tasks: [] }), undefined)
})

test('task input accepts minimal and complete objects', () => {
  assert.deepEqual(parseTaskInput({ text: '  Read  ', type: 'todo' }), { text: 'Read', type: 'todo' })
  assert.deepEqual(parseTaskInput({ text: 'Read', type: 'daily', notes: '', priority: 3, value: -2 }), {
    text: 'Read',
    type: 'daily',
    notes: '',
    priority: 3,
    value: -2,
  })
})

test('task input rejects malformed fields', () => {
  assert.equal(parseTaskInput(null), undefined)
  assert.equal(parseTaskInput({ text: ' ', type: 'todo' }), undefined)
  assert.equal(parseTaskInput({ text: 'Read', type: 'other' }), undefined)
  assert.equal(parseTaskInput({ text: 'Read', type: 'todo', notes: 1 }), undefined)
  assert.equal(parseTaskInput({ text: 'Read', type: 'todo', priority: '2' }), undefined)
  assert.equal(parseTaskInput({ text: 'Read', type: 'todo', priority: 1.5 }), undefined)
  assert.equal(parseTaskInput({ text: 'Read', type: 'todo', priority: 0 }), undefined)
  assert.equal(parseTaskInput({ text: 'Read', type: 'todo', priority: 4 }), undefined)
  assert.equal(parseTaskInput({ text: 'Read', type: 'todo', value: '2' }), undefined)
})

test('task updates accept every supported field', () => {
  assert.deepEqual(parseTaskUpdate({ text: ' Read ', type: 'habit', notes: '', priority: 1, value: 0 }), {
    text: 'Read',
    type: 'habit',
    notes: '',
    priority: 1,
    value: 0,
  })
})

test('stored Habitica configuration defaults and validates every field', () => {
  assert.deepEqual(parseHabiticaConfig({}), {
    baseUrl: 'https://habitica.com',
    userId: '',
    apiToken: '',
    clientName: 'dsh-habitica',
    requestTimeoutMs: 15_000,
    taskLimit: 100,
  })
  assert.deepEqual(parseHabiticaConfig({
    baseUrl: 'https://habitica.example',
    userId: 'user-1',
    apiToken: 'token-1',
    clientName: 'dsh-test',
    requestTimeoutMs: 1_000,
    taskLimit: 500,
  }), {
    baseUrl: 'https://habitica.example',
    userId: 'user-1',
    apiToken: 'token-1',
    clientName: 'dsh-test',
    requestTimeoutMs: 1_000,
    taskLimit: 500,
  })
  assert.equal(parseHabiticaConfig(null), undefined)
  assert.equal(parseHabiticaConfig({ baseUrl: 1 }), undefined)
  assert.equal(parseHabiticaConfig({ userId: 1 }), undefined)
  assert.equal(parseHabiticaConfig({ apiToken: 1 }), undefined)
  assert.equal(parseHabiticaConfig({ clientName: 1 }), undefined)
  assert.equal(parseHabiticaConfig({ requestTimeoutMs: 999 }), undefined)
  assert.equal(parseHabiticaConfig({ requestTimeoutMs: 60_001 }), undefined)
  assert.equal(parseHabiticaConfig({ requestTimeoutMs: 1_000.5 }), undefined)
  assert.equal(parseHabiticaConfig({ requestTimeoutMs: '1000' }), undefined)
  assert.equal(parseHabiticaConfig({ taskLimit: 0 }), undefined)
  assert.equal(parseHabiticaConfig({ taskLimit: 501 }), undefined)
  assert.equal(parseHabiticaConfig({ taskLimit: 1.5 }), undefined)
  assert.equal(parseHabiticaConfig({ taskLimit: '100' }), undefined)
})

test('public Habitica configuration views require every displayed field', () => {
  assert.deepEqual(parseHabiticaConfigView({
    baseUrl: 'https://habitica.example',
    userId: 'user-1',
    clientName: 'dsh-test',
    requestTimeoutMs: 15_000,
    taskLimit: 100,
    hasApiToken: true,
  }), {
    baseUrl: 'https://habitica.example',
    userId: 'user-1',
    clientName: 'dsh-test',
    requestTimeoutMs: 15_000,
    taskLimit: 100,
    hasApiToken: true,
  })
  assert.equal(parseHabiticaConfigView(null), undefined)
  assert.equal(parseHabiticaConfigView({ baseUrl: 1 }), undefined)
  assert.equal(parseHabiticaConfigView({ baseUrl: 'x', userId: 1 }), undefined)
  assert.equal(parseHabiticaConfigView({ baseUrl: 'x', userId: 'u', clientName: 1 }), undefined)
  assert.equal(parseHabiticaConfigView({ baseUrl: 'x', userId: 'u', clientName: 'c', requestTimeoutMs: '1' }), undefined)
  assert.equal(parseHabiticaConfigView({ baseUrl: 'x', userId: 'u', clientName: 'c', requestTimeoutMs: 1, taskLimit: '1' }), undefined)
  assert.equal(parseHabiticaConfigView({ baseUrl: 'x', userId: 'u', clientName: 'c', requestTimeoutMs: 1, taskLimit: 1, hasApiToken: 'yes' }), undefined)
})

test('task updates reject malformed or empty objects', () => {
  assert.equal(parseTaskUpdate(null), undefined)
  assert.equal(parseTaskUpdate({}), undefined)
  assert.equal(parseTaskUpdate({ text: ' ' }), undefined)
  assert.equal(parseTaskUpdate({ text: 1 }), undefined)
  assert.equal(parseTaskUpdate({ type: 'other' }), undefined)
  assert.equal(parseTaskUpdate({ notes: 1 }), undefined)
  assert.equal(parseTaskUpdate({ priority: 0 }), undefined)
  assert.equal(parseTaskUpdate({ value: '1' }), undefined)
})
