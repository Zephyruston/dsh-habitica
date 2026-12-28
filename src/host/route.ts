/// <reference types="node" />
import type { IncomingMessage, ServerResponse } from 'node:http'
import type { WebRoute } from '@deepseek-ai/dsh-host-webserver'
import {
  API_ROUTE,
  asRecord,
  parseScoreDirection,
  parseTaskInput,
  type HabiticaConfig,
  type HabiticaConfigView,
} from '../shared/habitica'
import { parseConfigUpdate } from './config'
import { HabiticaError, ensureHabiticaCron, normalizeBaseUrl, readHabiticaState, type HabiticaApi } from './habitica'
import type { HabiticaConfigStore } from './store'

const MAX_BODY_BYTES = 64 * 1024

export class HttpError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
  ) {
    super(message)
  }
}

export function sendJson(res: ServerResponse, status: number, payload: unknown): void {
  res.statusCode = status
  res.setHeader('content-type', 'application/json; charset=utf-8')
  res.setHeader('cache-control', 'no-store')
  res.end(JSON.stringify(payload))
}

export async function readJsonBody(req: IncomingMessage): Promise<unknown> {
  const contentType = req.headers['content-type']
  if (typeof contentType !== 'string' || !contentType.toLowerCase().startsWith('application/json')) {
    throw new HttpError(415, 'UNSUPPORTED_MEDIA_TYPE', 'Content-Type must be application/json.')
  }
  const chunks: Uint8Array[] = []
  let total = 0
  for await (const chunk of req) {
    const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk)
    total += buffer.length
    if (total > MAX_BODY_BYTES) throw new HttpError(413, 'BODY_TOO_LARGE', 'Request body is too large.')
    chunks.push(buffer)
  }
  try {
    const value: unknown = JSON.parse(Buffer.concat(chunks).toString('utf8'))
    return value
  } catch {
    throw new HttpError(400, 'INVALID_JSON', 'Request body must be valid JSON.')
  }
}

function notConfigured(): HttpError {
  return new HttpError(503, 'HABITICA_NOT_CONFIGURED', 'Configure Habitica userId and apiToken in the dsh plugin settings.')
}

export function createHabiticaRoute(client: HabiticaApi | undefined, store: HabiticaConfigStore): WebRoute {
  return {
    kind: 'prefix',
    path: API_ROUTE,
    auth: 'required',
    handler: async (req: IncomingMessage, res: ServerResponse) => {
      try {
        await handle(req, res, client, store)
      } catch (error) {
        if (error instanceof HttpError) {
          sendJson(res, error.status, { error: { code: error.code, message: error.message } })
          return
        }
        if (error instanceof HabiticaError) {
          sendJson(res, 502, { error: { code: error.code, message: error.message } })
          return
        }
        sendJson(res, 500, { error: { code: 'INTERNAL', message: 'The Habitica plugin failed to handle the request.' } })
      }
    },
  }
}

function configView(config: HabiticaConfig): HabiticaConfigView {
  return {
    baseUrl: config.baseUrl,
    userId: config.userId,
    clientName: config.clientName,
    requestTimeoutMs: config.requestTimeoutMs,
    taskLimit: config.taskLimit,
    hasApiToken: config.apiToken.trim() !== '',
  }
}

function readConfig(store: HabiticaConfigStore): HabiticaConfig {
  try {
    return store.read()
  } catch {
    throw new HttpError(500, 'HABITICA_CONFIG', 'Unable to read the Habitica configuration.')
  }
}

async function handle(
  req: IncomingMessage,
  res: ServerResponse,
  client: HabiticaApi | undefined,
  store: HabiticaConfigStore,
): Promise<void> {
  const url = new URL(req.url ?? '/', 'http://dsh.local')
  const path = url.pathname.slice(API_ROUTE.length)
  if (path === '/config' && req.method === 'GET') {
    sendJson(res, 200, configView(readConfig(store)))
    return
  }
  if (path === '/config' && req.method === 'PUT') {
    const existing = readConfig(store)
    const parsed = parseConfigUpdate(await readJsonBody(req), existing)
    if (parsed === undefined) {
      throw new HttpError(400, 'INVALID_CONFIG', 'The Habitica configuration is invalid.')
    }
    let baseUrl: string
    try {
      baseUrl = normalizeBaseUrl(parsed.baseUrl)
    } catch {
      throw new HttpError(400, 'INVALID_CONFIG', 'The Habitica base URL is invalid.')
    }
    const config: HabiticaConfig = { ...parsed, baseUrl }
    store.write(config)
    sendJson(res, 200, configView(config))
    return
  }
  if (path === '/state' && req.method === 'GET') {
    if (client === undefined || !client.isConfigured()) {
      sendJson(res, 200, { configured: false })
      return
    }
    const state = await readHabiticaState(client)
    sendJson(res, 200, { configured: true, ...state })
    return
  }
  if (path === '/tasks' && req.method === 'POST') {
    if (client === undefined || !client.isConfigured()) throw notConfigured()
    const input = parseTaskInput(await readJsonBody(req))
    if (input === undefined) throw new HttpError(400, 'INVALID_TASK', 'A task needs a non-empty text and a valid type.')
    sendJson(res, 201, { task: await client.createTask(input) })
    return
  }
  const match = /^\/tasks\/([^/]+)\/score$/.exec(path)
  if (match !== null) {
    if (req.method !== 'POST') throw new HttpError(405, 'METHOD_NOT_ALLOWED', 'Method not allowed.')
    if (client === undefined || !client.isConfigured()) throw notConfigured()
    const id = match[1]
    const body = asRecord(await readJsonBody(req))
    const direction = parseScoreDirection(body?.direction)
    if (id === undefined || direction === undefined) {
      throw new HttpError(400, 'INVALID_SCORE', 'A task ID and up or down direction are required.')
    }
    await ensureHabiticaCron(client)
    sendJson(res, 200, { result: await client.scoreTask(id, direction) })
    return
  }
  if ((path === '/state' && req.method !== 'GET') || (path === '/tasks' && req.method !== 'POST') || path === '/config') {
    throw new HttpError(405, 'METHOD_NOT_ALLOWED', 'Method not allowed.')
  }
  throw new HttpError(404, 'NOT_FOUND', 'Route not found.')
}
