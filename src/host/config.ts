import z from '@deepseek-ai/schemastery'
import {
  asRecord,
  asString,
  parseHabiticaConfig,
  type HabiticaConfig,
} from '../shared/habitica'

export const Config = z.object({})

export function parseConfigUpdate(value: unknown, existing: HabiticaConfig): HabiticaConfig | undefined {
  const record = asRecord(value)
  if (record === undefined) return undefined
  if (record.baseUrl === undefined || record.userId === undefined || record.clientName === undefined) return undefined
  if (record.requestTimeoutMs === undefined || record.taskLimit === undefined) return undefined
  const apiToken = record.apiToken === undefined ? existing.apiToken : asString(record.apiToken)
  if (apiToken === undefined) return undefined
  const parsed = parseHabiticaConfig({ ...record, apiToken })
  if (parsed === undefined || parsed.clientName.trim() === '') return undefined
  const token = apiToken.trim() === '' ? existing.apiToken : apiToken.trim()
  return { ...parsed, userId: parsed.userId.trim(), apiToken: token, clientName: parsed.clientName.trim() }
}
