/// <reference types="node" />
import type { IncomingMessage, ServerResponse } from 'node:http'
import type { Context } from '@deepseek-ai/cordis'
import type { WebRoute } from '@deepseek-ai/dsh-host-webserver'
import {
  API_ROUTE,
  asRecord,
  parseScoreDirection,
  parseTaskInput,
  type PanelState,
} from '../shared/habitica'
import { HabiticaError, type HabiticaApi } from './habitica'

const MAX_BODY_BYTES = 64 * 1024

interface ConnectionFace {
  requestRejection?: (input: { headers: IncomingMessage['headers'] }) => unknown
}

export class HttpError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
  ) {
    super(message)
  }
}

export function rejectionOf(ctx: Context, headers: IncomingMessage['headers']): unknown {
  const connection = ctx.get('connection') as ConnectionFace | undefined
  if (typeof connection?.requestRejection !== 'function') return undefined
  return connection.requestRejection({ headers })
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

export function createHabiticaRoute(ctx: Context, client: HabiticaApi | undefined): WebRoute {
  return {
    kind: 'prefix',
    path: API_ROUTE,
    auth: 'required',
    handler: async (req: IncomingMessage, res: ServerResponse) => {
      const rejection = rejectionOf(ctx, req.headers)
      if (rejection) {
        sendJson(res, 403, rejection)
        return
      }
      try {
        await handle(req, res, client)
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

async function handle(req: IncomingMessage, res: ServerResponse, client: HabiticaApi | undefined): Promise<void> {
  const url = new URL(req.url ?? '/', 'http://dsh.local')
  const path = url.pathname.slice(API_ROUTE.length)
  if (path === '/state' && req.method === 'GET') {
    if (client === undefined || !client.isConfigured()) {
      sendJson(res, 200, { configured: false })
      return
    }
    const [user, tasks] = await Promise.all([client.getUser(), client.listTasks()])
    const state: PanelState = { user, tasks }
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
    sendJson(res, 200, { task: await client.scoreTask(id, direction) })
    return
  }
  if ((path === '/state' && req.method !== 'GET') || (path === '/tasks' && req.method !== 'POST')) {
    throw new HttpError(405, 'METHOD_NOT_ALLOWED', 'Method not allowed.')
  }
  throw new HttpError(404, 'NOT_FOUND', 'Route not found.')
}
