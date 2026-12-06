import { useCallback, useEffect, useState, type ChangeEvent } from 'react'
import { GREETING_ROUTE } from '../shared/greeting'
import { ensureStyles } from './styles'

export type Translator = (key: string, params?: Record<string, string | number>) => string

export interface PanelProps {
  t: Translator
}

interface GreetingPayload {
  text?: unknown
}

export function GreetingPanel(props: PanelProps) {
  const { t } = props
  const [subject, setSubject] = useState('')
  const [result, setResult] = useState('')
  const [failed, setFailed] = useState(false)
  useEffect(() => {
    ensureStyles()
  }, [])
  const greet = useCallback(async () => {
    try {
      const response = await fetch(`${GREETING_ROUTE}?name=${encodeURIComponent(subject)}`)
      if (!response.ok) throw new Error(`status ${response.status}`)
      const payload = (await response.json()) as GreetingPayload
      if (typeof payload.text !== 'string') throw new Error('malformed payload')
      setResult(payload.text)
      setFailed(false)
    } catch {
      setResult('')
      setFailed(true)
    }
  }, [subject])
  const onInput = useCallback((event: ChangeEvent<HTMLInputElement>) => {
    setSubject(event.target.value)
  }, [])
  return (
    <div className="dsh-plugin-template-panel">
      <h2>{t('panel.title')}</h2>
      <label>
        {t('panel.subject')}
        <input value={subject} onChange={onInput} placeholder={t('panel.subject')} />
      </label>
      <button type="button" onClick={() => void greet()}>
        {t('panel.action')}
      </button>
      {failed ? <p className="dsh-plugin-template-failed">{t('panel.failed')}</p> : undefined}
      {!failed && result === '' ? <p className="dsh-plugin-template-empty">{t('panel.empty')}</p> : undefined}
      {!failed && result !== '' ? <p className="dsh-plugin-template-result">{result}</p> : undefined}
    </div>
  )
}
