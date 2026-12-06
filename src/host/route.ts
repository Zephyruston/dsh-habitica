/// <reference types="node" />
import type { IncomingMessage, ServerResponse } from 'node:http'
import type { Context } from '@deepseek-ai/cordis'
import type { WebRoute } from '@deepseek-ai/dsh-host-webserver'
import { formatGreeting, GREETING_ROUTE, type GreetingStyle } from '../shared/greeting'

interface ConnectionFace {
  requestRejection?: (input: { headers: IncomingMessage['headers'] }) => unknown
}

export function rejectionOf(ctx: Context, headers: IncomingMessage['headers']): unknown {
  const connection = ctx.get('connection') as ConnectionFace | undefined
  if (typeof connection?.requestRejection !== 'function') return { error: 'unauthorized' }
  return connection.requestRejection({ headers })
}

export function sendJson(res: ServerResponse, status: number, payload: unknown): void {
  res.statusCode = status
  res.setHeader('content-type', 'application/json; charset=utf-8')
  res.setHeader('cache-control', 'no-store')
  res.end(JSON.stringify(payload))
}

export function createGreetingRoute(ctx: Context, style: () => GreetingStyle): WebRoute {
  return {
    kind: 'exact',
    path: GREETING_ROUTE,
    handler: (req: IncomingMessage, res: ServerResponse) => {
      const rejection = rejectionOf(ctx, req.headers)
      if (rejection) {
        sendJson(res, 403, rejection)
        return
      }
      const url = new URL(req.url ?? '/', 'http://dsh.local')
      const text = formatGreeting(url.searchParams.get('name') ?? '', style())
      sendJson(res, 200, { text })
    },
  }
}
