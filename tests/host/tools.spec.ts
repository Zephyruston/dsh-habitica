import assert from 'node:assert/strict'
import { ToolArgsError, type ToolDefinition, type ToolRunContext } from '@deepseek-ai/dsh-tools'
import { test } from 'vitest'
import type { HabiticaTask, HabiticaUser, TaskInput, TaskUpdate } from '../../src/shared/habitica'
import type { HabiticaApi, HabiticaScoreResult } from '../../src/host/habitica'
import { createHabiticaTools } from '../../src/host/tools'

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

class FakeClient implements HabiticaApi {
  readonly calls: Array<{ method: string; args: unknown[]; signal?: AbortSignal }> = []
  tasks: HabiticaTask[] = [task]
  needsCron = false

  isConfigured(): boolean {
    return true
  }
  async getUser(signal?: AbortSignal): Promise<HabiticaUser> {
    this.calls.push({ method: 'getUser', args: [], ...(signal === undefined ? {} : { signal }) })
    return this.needsCron ? { ...user, needsCron: true } : user
  }
  async listTasks(type?: 'habit' | 'daily' | 'todo' | 'reward', signal?: AbortSignal): Promise<HabiticaTask[]> {
    this.calls.push({ method: 'listTasks', args: type === undefined ? [] : [type], ...(signal === undefined ? {} : { signal }) })
    return this.tasks
  }
  async createTask(input: TaskInput, signal?: AbortSignal): Promise<HabiticaTask> {
    this.calls.push({ method: 'createTask', args: [input], ...(signal === undefined ? {} : { signal }) })
    return { ...task, ...input }
  }
  async updateTask(id: string, input: TaskUpdate, signal?: AbortSignal): Promise<HabiticaTask> {
    this.calls.push({ method: 'updateTask', args: [id, input], ...(signal === undefined ? {} : { signal }) })
    return { ...task, ...input }
  }
  async scoreTask(id: string, direction: 'up' | 'down', signal?: AbortSignal): Promise<HabiticaScoreResult> {
    this.calls.push({ method: 'scoreTask', args: [id, direction], ...(signal === undefined ? {} : { signal }) })
    return { delta: 2 }
  }
  async cron(signal?: AbortSignal): Promise<void> {
    this.calls.push({ method: 'cron', args: [], ...(signal === undefined ? {} : { signal }) })
    this.needsCron = false
  }
}

function tool(tools: ToolDefinition[], name: string): ToolDefinition {
  const found = tools.find(candidate => candidate.name === name)
  assert.ok(found !== undefined)
  return found
}

function exec(signal = new AbortController().signal): ToolRunContext {
  return { signal } as ToolRunContext
}

test('registers all Habitica model tools', () => {
  const tools = createHabiticaTools(new FakeClient(), () => 100)
  assert.deepEqual(tools.map(candidate => candidate.name), [
    'habitica_get_user',
    'habitica_list_tasks',
    'habitica_create_task',
    'habitica_update_task',
    'habitica_score_task',
  ])
})

test('the user tool returns stats and forwards cancellation', async () => {
  const client = new FakeClient()
  const definition = tool(createHabiticaTools(client, () => 100), 'habitica_get_user')
  const controller = new AbortController()
  const value = await definition.execute({}, exec(controller.signal))
  assert.equal(value, JSON.stringify(user, null, 2))
  assert.equal(client.calls[0]?.signal, controller.signal)
  assert.deepEqual(definition.output.render({}, value as string), [{ type: 'text', text: value }])
})

test('the list tool filters tasks and truncates large results', async () => {
  const client = new FakeClient()
  client.tasks = Array.from({ length: 3 }, (_, index) => ({ ...task, id: `task-${index}` }))
  const definition = tool(createHabiticaTools(client, () => 2), 'habitica_list_tasks')
  const value = JSON.parse(await definition.execute({ type: 'daily' }, exec()) as string) as { tasks: HabiticaTask[]; truncated: boolean }
  assert.equal(value.tasks.length, 2)
  assert.equal(value.truncated, true)
  assert.deepEqual(client.calls.find(call => call.method === 'listTasks')?.args, ['daily'])
  client.tasks = client.tasks.slice(0, 2)
  const complete = JSON.parse(await definition.execute({}, exec()) as string) as { truncated: boolean }
  assert.equal(complete.truncated, false)
})

test('the create tool defaults to todo and forwards optional fields', async () => {
  const client = new FakeClient()
  const definition = tool(createHabiticaTools(client, () => 100), 'habitica_create_task')
  await definition.execute({ text: '  Read  ', type: 'daily', notes: 'Chapter one', priority: 2, value: 4 }, exec())
  assert.deepEqual(client.calls[0]?.args, [{ text: 'Read', type: 'daily', notes: 'Chapter one', priority: 2, value: 4 }])
  await definition.execute({ text: 'Walk' }, exec())
  assert.deepEqual(client.calls[1]?.args, [{ text: 'Walk', type: 'todo' }])
  await assert.rejects(definition.execute({ text: '   ' }, exec()), ToolArgsError)
})

test('the update tool requires a field and rejects blank text', async () => {
  const client = new FakeClient()
  const definition = tool(createHabiticaTools(client, () => 100), 'habitica_update_task')
  await definition.execute({ id: 'task-1', text: ' Read more ', type: 'habit', notes: '', priority: 3, value: 0 }, exec())
  assert.deepEqual(client.calls[0]?.args, ['task-1', { text: 'Read more', type: 'habit', notes: '', priority: 3, value: 0 }])
  await assert.rejects(definition.execute({ id: 'task-1' }, exec()), ToolArgsError)
  await assert.rejects(definition.execute({ id: 'task-1', text: ' ' }, exec()), ToolArgsError)
})

test('the score tool forwards the task ID and direction', async () => {
  const client = new FakeClient()
  const definition = tool(createHabiticaTools(client, () => 100), 'habitica_score_task')
  const value = await definition.execute({ id: 'task-1', direction: 'down' }, exec())
  assert.deepEqual(client.calls.find(call => call.method === 'scoreTask')?.args, ['task-1', 'down'])
  assert.deepEqual(JSON.parse(value as string), { delta: 2 })
})

test('the read and score tools run cron when Habitica reports a missed day', async () => {
  const client = new FakeClient()
  const tools = createHabiticaTools(client, () => 100)
  client.needsCron = true
  await tool(tools, 'habitica_get_user').execute({}, exec())
  assert.deepEqual(client.calls.map(call => call.method), ['getUser', 'cron', 'getUser'])
  client.calls.length = 0
  client.needsCron = true
  await tool(tools, 'habitica_list_tasks').execute({}, exec())
  assert.deepEqual(client.calls.map(call => call.method), ['getUser', 'cron', 'listTasks'])
  client.calls.length = 0
  client.needsCron = true
  await tool(tools, 'habitica_score_task').execute({ id: 'task-1', direction: 'up' }, exec())
  assert.deepEqual(client.calls.map(call => call.method), ['getUser', 'cron', 'scoreTask'])
})
