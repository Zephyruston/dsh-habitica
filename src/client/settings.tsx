import { useEffect, useId, useState, type SubmitEvent } from 'react'
import { API_ROUTE, asNumber, asRecord, asString, parseHabiticaConfigView } from '../shared/habitica'
import type { Translator } from './panel'
import { ensureStyles } from './styles'

interface HabiticaConfigValue {
  baseUrl: string
  userId: string
  apiToken: string
  clientName: string
  requestTimeoutMs: number
  taskLimit: number
}

interface ConfigFormSnapshot {
  status: 'loading' | 'ready' | 'unavailable'
  value?: unknown
  writable: boolean
}

interface ConfigOp {
  op: 'set'
  path: [string]
  value: unknown
}

interface ConfigPageForm {
  state: ConfigFormSnapshot
  mutate(ops: readonly ConfigOp[], revision?: number): Promise<boolean>
}

export interface HabiticaSettingsProps {
  t: Translator
  view: 'summary' | 'page'
  form?: ConfigPageForm
}

const DEFAULTS: HabiticaConfigValue = {
  baseUrl: 'https://habitica.com',
  userId: '',
  apiToken: '',
  clientName: 'dsh-habitica',
  requestTimeoutMs: 15_000,
  taskLimit: 100,
}

function configValue(value: unknown): HabiticaConfigValue {
  const record = asRecord(value) ?? {}
  return {
    baseUrl: asString(record.baseUrl) ?? DEFAULTS.baseUrl,
    userId: asString(record.userId) ?? DEFAULTS.userId,
    apiToken: asString(record.apiToken) ?? DEFAULTS.apiToken,
    clientName: asString(record.clientName) ?? DEFAULTS.clientName,
    requestTimeoutMs: asNumber(record.requestTimeoutMs) ?? DEFAULTS.requestTimeoutMs,
    taskLimit: asNumber(record.taskLimit) ?? DEFAULTS.taskLimit,
  }
}

function validBaseUrl(value: string): boolean {
  try {
    const url = new URL(value)
    return url.protocol === 'http:' || url.protocol === 'https:'
  } catch {
    return false
  }
}

export function HabiticaSettingsFromHost(props: { t: Translator; view: 'summary' | 'page' }) {
  const { t, view } = props
  const [state, setState] = useState<ConfigFormSnapshot>({ status: 'loading', writable: false })
  useEffect(() => {
    if (view !== 'page') return
    let active = true
    const update = (next: ConfigFormSnapshot): void => {
      if (active) setState(next)
    }
    void (async () => {
      try {
        const response = await fetch(`${API_ROUTE}/config`)
        if (!response.ok) throw new Error('config request failed')
        const parsed = parseHabiticaConfigView(await response.json())
        if (parsed === undefined) throw new Error('invalid config response')
        update({ status: 'ready', value: parsed, writable: true })
      } catch {
        update({ status: 'unavailable', writable: false })
      }
    })()
    return () => {
      active = false
    }
  }, [view])
  if (view === 'summary') return <HabiticaSettings t={t} view="summary" />
  return (
    <HabiticaSettings
      t={t}
      view="page"
      form={{
        state,
        mutate: async (ops) => {
          const fields: Record<string, unknown> = { ...configValue(state.value) }
          for (const op of ops) fields[op.path[0]] = op.value
          try {
            const response = await fetch(`${API_ROUTE}/config`, {
              method: 'PUT',
              headers: { 'content-type': 'application/json' },
              body: JSON.stringify({
                baseUrl: fields.baseUrl,
                userId: fields.userId,
                apiToken: fields.apiToken,
                clientName: fields.clientName,
                requestTimeoutMs: fields.requestTimeoutMs,
                taskLimit: fields.taskLimit,
              }),
            })
            return response.ok
          } catch {
            return false
          }
        },
      }}
    />
  )
}

export function HabiticaSettings(props: HabiticaSettingsProps) {
  const { t, view, form } = props
  const id = useId()
  const [draft, setDraft] = useState<HabiticaConfigValue>(() => configValue(form?.state.value))
  const [saving, setSaving] = useState(false)
  const [saved, setSaved] = useState(false)
  const [error, setError] = useState(false)

  useEffect(() => {
    ensureStyles()
  }, [])

  useEffect(() => {
    setDraft(configValue(form?.state.value))
  }, [form?.state.value])

  if (view === 'summary') return <p>{t('settings.summary')}</p>
  if (form === undefined || form.state.status === 'unavailable') return <p role="alert">{t('settings.unavailable')}</p>
  if (form.state.status === 'loading') return <p role="status">{t('settings.loading')}</p>

  const disabled = saving || !form.state.writable
  const update = <K extends keyof HabiticaConfigValue>(field: K, value: HabiticaConfigValue[K]): void => {
    setDraft(current => ({ ...current, [field]: value }))
    setSaved(false)
    setError(false)
  }

  const submit = async (event: SubmitEvent<HTMLFormElement>): Promise<void> => {
    event.preventDefault()
    if (saving) return
    if (!validBaseUrl(draft.baseUrl)
      || !Number.isInteger(draft.requestTimeoutMs) || draft.requestTimeoutMs < 1_000 || draft.requestTimeoutMs > 60_000
      || !Number.isInteger(draft.taskLimit) || draft.taskLimit < 1 || draft.taskLimit > 500) {
      setError(true)
      setSaved(false)
      return
    }
    setSaving(true)
    setError(false)
    setSaved(false)
    try {
      const ops: ConfigOp[] = [
        { op: 'set', path: ['baseUrl'], value: draft.baseUrl },
        { op: 'set', path: ['userId'], value: draft.userId },
        ...(draft.apiToken === '' ? [] : [{ op: 'set' as const, path: ['apiToken'] as [string], value: draft.apiToken }]),
        { op: 'set', path: ['clientName'], value: draft.clientName },
        { op: 'set', path: ['requestTimeoutMs'], value: draft.requestTimeoutMs },
        { op: 'set', path: ['taskLimit'], value: draft.taskLimit },
      ]
      const ok = await form.mutate(ops)
      if (!ok) setError(true)
      else setSaved(true)
    } catch {
      setError(true)
    } finally {
      setSaving(false)
    }
  }

  const baseUrlId = `${id}-base-url`
  const userIdId = `${id}-user-id`
  const apiTokenId = `${id}-api-token`
  const clientNameId = `${id}-client-name`
  const timeoutId = `${id}-timeout`
  const taskLimitId = `${id}-task-limit`

  return (
    <form className="dsh-habitica-settings" onSubmit={(event) => { void submit(event) }} aria-busy={saving}>
      <header className="dsh-habitica-settings-header">
        <div>
          <h3>{t('settings.title')}</h3>
          <p>{t('settings.body')}</p>
        </div>
      </header>
      <div className="dsh-habitica-settings-grid">
        <label htmlFor={baseUrlId}>{t('settings.baseUrl')}</label>
        <input id={baseUrlId} name="baseUrl" type="url" value={draft.baseUrl} onChange={(event) => { update('baseUrl', event.target.value) }} disabled={disabled} required />

        <label htmlFor={userIdId}>{t('settings.userId')}</label>
        <input id={userIdId} name="userId" value={draft.userId} onChange={(event) => { update('userId', event.target.value) }} disabled={disabled} autoComplete="off" spellCheck={false} />

        <label htmlFor={apiTokenId}>{t('settings.apiToken')}</label>
        <input id={apiTokenId} name="apiToken" type="password" value={draft.apiToken} onChange={(event) => { update('apiToken', event.target.value) }} disabled={disabled} autoComplete="off" spellCheck={false} />

        <label htmlFor={clientNameId}>{t('settings.clientName')}</label>
        <input id={clientNameId} name="clientName" value={draft.clientName} onChange={(event) => { update('clientName', event.target.value) }} disabled={disabled} />

        <label htmlFor={timeoutId}>{t('settings.requestTimeoutMs')}</label>
        <input id={timeoutId} name="requestTimeoutMs" type="number" min={1000} max={60000} step={1} value={draft.requestTimeoutMs} onChange={(event) => { update('requestTimeoutMs', Number(event.target.value)) }} disabled={disabled} required />

        <label htmlFor={taskLimitId}>{t('settings.taskLimit')}</label>
        <input id={taskLimitId} name="taskLimit" type="number" min={1} max={500} step={1} value={draft.taskLimit} onChange={(event) => { update('taskLimit', Number(event.target.value)) }} disabled={disabled} required />
      </div>
      <p className="dsh-habitica-settings-hint">{t('settings.hint')}</p>
      {error ? <p className="dsh-habitica-error" role="alert">{t('settings.failed')}</p> : undefined}
      {saved ? <p className="dsh-habitica-settings-saved" role="status">{t('settings.saved')}</p> : undefined}
      <button type="submit" className="dsh-habitica-button dsh-habitica-settings-save" disabled={disabled}>
        {saving ? t('settings.saving') : t('settings.save')}
      </button>
    </form>
  )
}
