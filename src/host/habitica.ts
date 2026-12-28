import { HarnessError } from '@deepseek-ai/dsh-llm'
import {
  asRecord,
  parseHabiticaTask,
  parseHabiticaTasks,
  parseHabiticaUser,
  type HabiticaConfig,
  type HabiticaTask,
  type HabiticaUser,
  type PanelState,
  type ScoreDirection,
  type TaskInput,
  type TaskType,
  type TaskUpdate,
} from '../shared/habitica'

export interface HabiticaClientConfig {
  baseUrl: string
  userId: string
  apiToken: string
  clientName: string
  requestTimeoutMs: number
}

export type HabiticaScoreResult = Record<string, unknown>

export interface HabiticaApi {
  isConfigured(): boolean
  getUser(signal?: AbortSignal): Promise<HabiticaUser>
  listTasks(type?: TaskType, signal?: AbortSignal): Promise<HabiticaTask[]>
  createTask(input: TaskInput, signal?: AbortSignal): Promise<HabiticaTask>
  updateTask(id: string, input: TaskUpdate, signal?: AbortSignal): Promise<HabiticaTask>
  scoreTask(id: string, direction: ScoreDirection, signal?: AbortSignal): Promise<HabiticaScoreResult>
  cron(signal?: AbortSignal): Promise<void>
}

export class HabiticaError extends HarnessError {}

export function normalizeBaseUrl(value: string): string {
  let url: URL
  try {
    url = new URL(value)
  } catch {
    throw new Error('Habitica baseUrl must be an absolute HTTP(S) URL.')
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    throw new Error('Habitica baseUrl must use HTTP or HTTPS.')
  }
  if (url.username !== '' || url.password !== '' || url.search !== '' || url.hash !== '') {
    throw new Error('Habitica baseUrl must not contain credentials, a query, or a fragment.')
  }
  return url.toString().replace(/\/+$/, '')
}

function unwrapResponse(payload: unknown): unknown {
  const response = asRecord(payload)
  return response?.success === true ? response.data : payload
}

export class HabiticaClient implements HabiticaApi {
  private readonly baseUrl: string
  private readonly userId: string
  private readonly apiToken: string
  private readonly clientName: string
  private readonly timeoutMs: number

  constructor(config: HabiticaClientConfig) {
    this.baseUrl = normalizeBaseUrl(config.baseUrl)
    this.userId = config.userId.trim()
    this.apiToken = config.apiToken.trim()
    this.clientName = config.clientName.trim()
    this.timeoutMs = config.requestTimeoutMs
  }

  isConfigured(): boolean {
    return this.userId !== '' && this.apiToken !== ''
  }

  getUser(signal?: AbortSignal): Promise<HabiticaUser> {
    return this.request('/user', {}, parseHabiticaUser, signal)
  }

  listTasks(type?: TaskType, signal?: AbortSignal): Promise<HabiticaTask[]> {
    const path = type === undefined ? '/tasks/user' : `/tasks/user?type=${type}`
    return this.request(path, {}, parseHabiticaTasks, signal)
  }

  createTask(input: TaskInput, signal?: AbortSignal): Promise<HabiticaTask> {
    return this.request('/tasks/user', { method: 'POST', body: JSON.stringify(input) }, parseHabiticaTask, signal)
  }

  updateTask(id: string, input: TaskUpdate, signal?: AbortSignal): Promise<HabiticaTask> {
    return this.request(`/tasks/${encodeURIComponent(id)}`, { method: 'PUT', body: JSON.stringify(input) }, parseHabiticaTask, signal)
  }

  scoreTask(id: string, direction: ScoreDirection, signal?: AbortSignal): Promise<HabiticaScoreResult> {
    return this.request(`/tasks/${encodeURIComponent(id)}/score/${direction}`, { method: 'POST' }, value => asRecord(value), signal)
  }

  async cron(signal?: AbortSignal): Promise<void> {
    await this.request('/cron', { method: 'POST' }, () => true, signal)
  }

  private async request<T>(
    path: string,
    init: { method?: string; body?: string },
    parse: (value: unknown) => T | undefined,
    signal?: AbortSignal,
  ): Promise<T> {
    const controller = new AbortController()
    const abort = (): void => {
      controller.abort(signal?.reason)
    }
    if (signal?.aborted === true) abort()
    else signal?.addEventListener('abort', abort, { once: true })
    const timer = setTimeout(() => {
      controller.abort(new DOMException('Habitica request timed out.', 'TimeoutError'))
    }, this.timeoutMs)
    try {
      const headers: Record<string, string> = {
        'x-api-user': this.userId,
        'x-api-key': this.apiToken,
        'x-client': this.clientName,
      }
      if (init.body !== undefined) headers['content-type'] = 'application/json'
      const response = await fetch(`${this.baseUrl}/api/v3${path}`, {
        method: init.method ?? 'GET',
        headers,
        ...(init.body === undefined ? {} : { body: init.body }),
        signal: controller.signal,
      })
      if (!response.ok) throw this.apiError(response.status)
      let payload: unknown
      try {
        payload = await response.json()
      } catch {
        throw new HabiticaError('Habitica returned invalid JSON.', 'HABITICA_PROTOCOL')
      }
      const parsed = parse(unwrapResponse(payload))
      if (parsed === undefined) {
        throw new HabiticaError('Habitica returned an unexpected response shape.', 'HABITICA_PROTOCOL')
      }
      return parsed
    } catch (error) {
      if (signal?.aborted === true) throw error
      if (controller.signal.aborted) {
        throw new HabiticaError('Habitica request timed out.', 'HABITICA_TIMEOUT')
      }
      if (error instanceof HabiticaError) throw error
      throw new HabiticaError('Unable to reach Habitica.', 'HABITICA_NETWORK')
    } finally {
      clearTimeout(timer)
      signal?.removeEventListener('abort', abort)
    }
  }

  private apiError(status: number): HabiticaError {
    if (status === 401 || status === 403) {
      return new HabiticaError('Habitica rejected the configured credentials.', 'HABITICA_AUTH')
    }
    if (status === 404) return new HabiticaError('Habitica resource was not found.', 'HABITICA_NOT_FOUND')
    if (status === 429) return new HabiticaError('Habitica rate limit was reached.', 'HABITICA_RATE_LIMIT')
    return new HabiticaError(`Habitica API request failed with status ${status}.`, 'HABITICA_API')
  }
}

export interface HabiticaConfigSource {
  read(): HabiticaConfig
}

export class DynamicHabiticaApi implements HabiticaApi {
  constructor(private readonly store: HabiticaConfigSource) {}

  isConfigured(): boolean {
    const config = this.readConfig()
    return config.userId.trim() !== '' && config.apiToken.trim() !== ''
  }

  async getUser(signal?: AbortSignal): Promise<HabiticaUser> {
    return await this.client().getUser(signal)
  }

  async listTasks(type?: TaskType, signal?: AbortSignal): Promise<HabiticaTask[]> {
    return await this.client().listTasks(type, signal)
  }

  async createTask(input: TaskInput, signal?: AbortSignal): Promise<HabiticaTask> {
    return await this.client().createTask(input, signal)
  }

  async updateTask(id: string, input: TaskUpdate, signal?: AbortSignal): Promise<HabiticaTask> {
    return await this.client().updateTask(id, input, signal)
  }

  async scoreTask(id: string, direction: ScoreDirection, signal?: AbortSignal): Promise<HabiticaScoreResult> {
    return await this.client().scoreTask(id, direction, signal)
  }

  async cron(signal?: AbortSignal): Promise<void> {
    await this.client().cron(signal)
  }

  private client(): HabiticaClient {
    const config = this.readConfig()
    if (config.userId.trim() === '' || config.apiToken.trim() === '') {
      throw new HabiticaError('Habitica userId and apiToken must be configured first.', 'HABITICA_NOT_CONFIGURED')
    }
    try {
      return new HabiticaClient(config)
    } catch (error) {
      throw new HabiticaError(error instanceof Error ? error.message : 'Invalid Habitica configuration.', 'HABITICA_CONFIG')
    }
  }

  private readConfig(): HabiticaConfig {
    try {
      return this.store.read()
    } catch (error) {
      throw new HabiticaError(error instanceof Error ? error.message : 'Invalid Habitica configuration.', 'HABITICA_CONFIG')
    }
  }
}

export async function readHabiticaUser(client: HabiticaApi, signal?: AbortSignal): Promise<HabiticaUser> {
  const user = await client.getUser(signal)
  if (user.needsCron !== true) return user
  await client.cron(signal)
  return client.getUser(signal)
}

export async function readHabiticaTasks(client: HabiticaApi, type?: TaskType, signal?: AbortSignal): Promise<HabiticaTask[]> {
  const user = await client.getUser(signal)
  if (user.needsCron === true) await client.cron(signal)
  return client.listTasks(type, signal)
}

export async function readHabiticaState(client: HabiticaApi, signal?: AbortSignal): Promise<PanelState> {
  const [user, tasks] = await Promise.all([client.getUser(signal), client.listTasks(undefined, signal)])
  if (user.needsCron !== true) return { user, tasks }
  await client.cron(signal)
  const [refreshed, refreshedTasks] = await Promise.all([client.getUser(signal), client.listTasks(undefined, signal)])
  return { user: refreshed, tasks: refreshedTasks }
}

export async function ensureHabiticaCron(client: HabiticaApi, signal?: AbortSignal): Promise<void> {
  const user = await client.getUser(signal)
  if (user.needsCron === true) await client.cron(signal)
}
