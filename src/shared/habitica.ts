export const PLUGIN_ID = 'dsh-habitica'
export const API_ROUTE = '/dsh-habitica/api'
export const TASK_TYPES = ['habit', 'daily', 'todo', 'reward'] as const

export type TaskType = (typeof TASK_TYPES)[number]
export type ScoreDirection = 'up' | 'down'

export interface HabiticaTask {
  id: string
  text: string
  type: TaskType
  notes: string
  completed: boolean
  priority: number
  value: number
  tags: string[]
  dueDate?: string
}

export interface HabiticaUser {
  id: string
  name: string
  hp: number
  maxHp: number
  mp: number
  maxMp: number
  xp: number
  toNextLevel: number
  gp: number
  level: number
  characterClass: string
  needsCron?: boolean
  dayStart?: number
  timezoneOffset?: number
}

export interface PanelState {
  user: HabiticaUser
  tasks: HabiticaTask[]
}

export interface HabiticaConfig {
  baseUrl: string
  userId: string
  apiToken: string
  clientName: string
  requestTimeoutMs: number
  taskLimit: number
}

export const DEFAULT_HABITICA_CONFIG: HabiticaConfig = {
  baseUrl: 'https://habitica.com',
  userId: '',
  apiToken: '',
  clientName: 'dsh-habitica',
  requestTimeoutMs: 15_000,
  taskLimit: 100,
}

export interface HabiticaConfigView {
  baseUrl: string
  userId: string
  clientName: string
  requestTimeoutMs: number
  taskLimit: number
  hasApiToken: boolean
}

export type PanelResponse =
  | { configured: false }
  | { configured: true; user: HabiticaUser; tasks: HabiticaTask[] }

export interface TaskInput {
  text: string
  type: TaskType
  notes?: string
  priority?: number
  value?: number
}

export type TaskUpdate = Partial<TaskInput>

export function asRecord(value: unknown): Record<string, unknown> | undefined {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    ? value as Record<string, unknown>
    : undefined
}

export function asString(value: unknown): string | undefined {
  return typeof value === 'string' ? value : undefined
}

export function asNumber(value: unknown): number | undefined {
  return typeof value === 'number' && Number.isFinite(value) ? value : undefined
}

export function parseTaskType(value: unknown): TaskType | undefined {
  return TASK_TYPES.find(type => type === value)
}

export function parseScoreDirection(value: unknown): ScoreDirection | undefined {
  return value === 'up' || value === 'down' ? value : undefined
}

export function parseHabiticaTask(value: unknown): HabiticaTask | undefined {
  const task = asRecord(value)
  if (task === undefined) return undefined
  const id = asString(task._id) ?? asString(task.id)
  const text = asString(task.text)
  const type = parseTaskType(task.type)
  if (id === undefined || text === undefined || type === undefined) return undefined
  const parsed: HabiticaTask = {
    id,
    text,
    type,
    notes: asString(task.notes) ?? '',
    completed: task.completed === true,
    priority: asNumber(task.priority) ?? 1,
    value: asNumber(task.value) ?? 0,
    tags: Array.isArray(task.tags) ? task.tags.filter((tag): tag is string => typeof tag === 'string') : [],
  }
  const dueDate = asString(task.date) ?? asString(task.dueDate)
  if (dueDate !== undefined) parsed.dueDate = dueDate
  return parsed
}

export function parseHabiticaUser(value: unknown): HabiticaUser | undefined {
  const user = asRecord(value)
  if (user === undefined) return undefined
  const profile = asRecord(user.profile)
  const stats = asRecord(user.stats) ?? user
  const preferences = asRecord(user.preferences)
  const id = asString(user._id) ?? asString(user.id)
  const name = asString(profile?.name) ?? asString(user.name)
  if (id === undefined || name === undefined) return undefined
  const parsed: HabiticaUser = {
    id,
    name,
    hp: asNumber(stats.hp) ?? 0,
    maxHp: asNumber(stats.maxHp) ?? 0,
    mp: asNumber(stats.mp) ?? 0,
    maxMp: asNumber(stats.maxMp) ?? asNumber(stats.maxMP) ?? 0,
    xp: asNumber(stats.xp) ?? 0,
    toNextLevel: asNumber(stats.toNextLevel) ?? 0,
    gp: asNumber(stats.gp) ?? 0,
    level: asNumber(stats.level) ?? asNumber(stats.lvl) ?? 0,
    characterClass: asString(stats.characterClass) ?? asString(stats.class) ?? '',
  }
  if (user.needsCron === true) parsed.needsCron = true
  const dayStart = asNumber(preferences?.dayStart)
  if (dayStart !== undefined && Number.isInteger(dayStart) && dayStart >= 0 && dayStart <= 23) parsed.dayStart = dayStart
  const timezoneOffset = asNumber(preferences?.timezoneOffset)
  if (timezoneOffset !== undefined) parsed.timezoneOffset = timezoneOffset
  return parsed
}

export function parseHabiticaTasks(value: unknown): HabiticaTask[] | undefined {
  if (!Array.isArray(value)) return undefined
  const tasks: HabiticaTask[] = []
  for (const item of value) {
    const task = parseHabiticaTask(item)
    if (task === undefined) return undefined
    tasks.push(task)
  }
  return tasks
}

export function parsePanelState(value: unknown): PanelState | undefined {
  const state = asRecord(value)
  if (state === undefined) return undefined
  const user = parseHabiticaUser(state.user)
  const tasks = parseHabiticaTasks(state.tasks)
  if (user === undefined || tasks === undefined) return undefined
  return { user, tasks }
}

export function parseHabiticaConfig(value: unknown): HabiticaConfig | undefined {
  const config = asRecord(value)
  if (config === undefined) return undefined
  const baseUrl = config.baseUrl === undefined ? DEFAULT_HABITICA_CONFIG.baseUrl : asString(config.baseUrl)
  const userId = config.userId === undefined ? DEFAULT_HABITICA_CONFIG.userId : asString(config.userId)
  const apiToken = config.apiToken === undefined ? DEFAULT_HABITICA_CONFIG.apiToken : asString(config.apiToken)
  const clientName = config.clientName === undefined ? DEFAULT_HABITICA_CONFIG.clientName : asString(config.clientName)
  if (baseUrl === undefined || userId === undefined || apiToken === undefined || clientName === undefined) return undefined
  const requestTimeoutMs = config.requestTimeoutMs === undefined
    ? DEFAULT_HABITICA_CONFIG.requestTimeoutMs
    : asNumber(config.requestTimeoutMs)
  const taskLimit = config.taskLimit === undefined ? DEFAULT_HABITICA_CONFIG.taskLimit : asNumber(config.taskLimit)
  if (requestTimeoutMs === undefined || !Number.isInteger(requestTimeoutMs) || requestTimeoutMs < 1_000 || requestTimeoutMs > 60_000) {
    return undefined
  }
  if (taskLimit === undefined || !Number.isInteger(taskLimit) || taskLimit < 1 || taskLimit > 500) return undefined
  return { baseUrl, userId, apiToken, clientName, requestTimeoutMs, taskLimit }
}

export function parseHabiticaConfigView(value: unknown): HabiticaConfigView | undefined {
  const config = asRecord(value)
  if (config === undefined) return undefined
  const baseUrl = asString(config.baseUrl)
  const userId = asString(config.userId)
  const clientName = asString(config.clientName)
  const requestTimeoutMs = asNumber(config.requestTimeoutMs)
  const taskLimit = asNumber(config.taskLimit)
  if (baseUrl === undefined || userId === undefined || clientName === undefined) return undefined
  if (requestTimeoutMs === undefined || taskLimit === undefined || typeof config.hasApiToken !== 'boolean') return undefined
  return { baseUrl, userId, clientName, requestTimeoutMs, taskLimit, hasApiToken: config.hasApiToken }
}

export function parsePanelResponse(value: unknown): PanelResponse | undefined {
  const state = asRecord(value)
  if (state === undefined) return undefined
  if (state.configured === false) return { configured: false }
  const parsed = parsePanelState(state)
  if (parsed === undefined) return undefined
  return { configured: true, ...parsed }
}

export function replacePanelTask(state: PanelResponse | null, task: HabiticaTask): PanelResponse | null {
  if (state === null || !state.configured) return state
  return { ...state, tasks: state.tasks.map(candidate => candidate.id === task.id ? task : candidate) }
}

const DAY_MS = 24 * 60 * 60 * 1000
const HOUR_MS = 60 * 60 * 1000

export function nextDailyResetDelay(nowMs: number, dayStart = 0, timezoneOffset = 0): number {
  const localMs = nowMs - timezoneOffset * 60_000
  const startMs = (((Math.trunc(dayStart) % 24) + 24) % 24) * HOUR_MS
  const dayStartMs = Math.floor(localMs / DAY_MS) * DAY_MS + startMs
  return (dayStartMs > localMs ? dayStartMs : dayStartMs + DAY_MS) - localMs
}

export function parseTaskInput(value: unknown): TaskInput | undefined {
  const input = asRecord(value)
  if (input === undefined) return undefined
  const text = asString(input.text)
  const type = parseTaskType(input.type)
  if (text === undefined || text.trim() === '' || type === undefined) return undefined
  const notes = asString(input.notes)
  const priority = asNumber(input.priority)
  const taskValue = asNumber(input.value)
  if (input.notes !== undefined && notes === undefined) return undefined
  if (input.priority !== undefined && (priority === undefined || !Number.isInteger(priority) || priority < 1 || priority > 3)) {
    return undefined
  }
  if (input.value !== undefined && taskValue === undefined) return undefined
  const task: TaskInput = { text: text.trim(), type }
  if (notes !== undefined) task.notes = notes
  if (priority !== undefined) task.priority = priority
  if (taskValue !== undefined) task.value = taskValue
  return task
}

export function parseTaskUpdate(value: unknown): TaskUpdate | undefined {
  const input = asRecord(value)
  if (input === undefined) return undefined
  const update: TaskUpdate = {}
  let present = false
  if (input.text !== undefined) {
    const text = asString(input.text)
    if (text === undefined || text.trim() === '') return undefined
    update.text = text.trim()
    present = true
  }
  if (input.type !== undefined) {
    const type = parseTaskType(input.type)
    if (type === undefined) return undefined
    update.type = type
    present = true
  }
  if (input.notes !== undefined) {
    const notes = asString(input.notes)
    if (notes === undefined) return undefined
    update.notes = notes
    present = true
  }
  if (input.priority !== undefined) {
    const priority = asNumber(input.priority)
    if (priority === undefined || !Number.isInteger(priority) || priority < 1 || priority > 3) return undefined
    update.priority = priority
    present = true
  }
  if (input.value !== undefined) {
    const taskValue = asNumber(input.value)
    if (taskValue === undefined) return undefined
    update.value = taskValue
    present = true
  }
  return present ? update : undefined
}
