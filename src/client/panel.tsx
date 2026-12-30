import { useCallback, useEffect, useId, useRef, useState, type SubmitEvent, type ReactNode } from 'react'
import {
  API_ROUTE,
  asRecord,
  asString,
  nextDailyResetDelay,
  parsePanelResponse,
  replacePanelTask,
  type HabiticaTask,
  type PanelResponse,
  type ScoreDirection,
  type TaskType,
} from '../shared/habitica'
import { ensureStyles } from './styles'

export type Translator = (key: string, params?: Record<string, string | number>) => string

export interface PanelProps {
  t: Translator
}

const RESET_REFRESH_MARGIN_MS = 5_000

type TaskFilter = 'all' | 'open' | 'completed' | 'dated'
type ColumnType = 'habit' | 'daily' | 'todo'

interface FilterOption {
  value: TaskFilter
  labelKey: string
}

interface ColumnConfig {
  type: ColumnType
  titleKey: string
  addKey: string
  emptyTitleKey: string
  emptyBodyKey: string
  filters: FilterOption[]
}

const COLUMNS: ColumnConfig[] = [
  {
    type: 'habit',
    titleKey: 'column.habit',
    addKey: 'column.addHabit',
    emptyTitleKey: 'empty.habit.title',
    emptyBodyKey: 'empty.habit.body',
    filters: [
      { value: 'all', labelKey: 'filter.all' },
      { value: 'open', labelKey: 'filter.open' },
      { value: 'completed', labelKey: 'filter.completed' },
    ],
  },
  {
    type: 'daily',
    titleKey: 'column.daily',
    addKey: 'column.addDaily',
    emptyTitleKey: 'empty.daily.title',
    emptyBodyKey: 'empty.daily.body',
    filters: [
      { value: 'all', labelKey: 'filter.all' },
      { value: 'open', labelKey: 'filter.open' },
      { value: 'completed', labelKey: 'filter.completed' },
    ],
  },
  {
    type: 'todo',
    titleKey: 'column.todo',
    addKey: 'column.addTodo',
    emptyTitleKey: 'empty.todo.title',
    emptyBodyKey: 'empty.todo.body',
    filters: [
      { value: 'all', labelKey: 'filter.all' },
      { value: 'dated', labelKey: 'filter.dated' },
      { value: 'completed', labelKey: 'filter.completed' },
    ],
  },
]

interface PanelError {
  code: string | undefined
  message: string | undefined
}

class PanelRequestError extends Error {
  constructor(
    readonly code: string | undefined,
    message: string,
  ) {
    super(message)
  }
}

async function readError(response: Response): Promise<PanelError> {
  try {
    const payload: unknown = await response.json()
    const body = asRecord(payload)
    const detail = asRecord(body?.error)
    return { code: asString(detail?.code), message: asString(detail?.message) }
  } catch {
    return { code: undefined, message: undefined }
  }
}

async function ensureOk(response: Response): Promise<void> {
  if (response.ok) return
  const detail = await readError(response)
  throw new PanelRequestError(detail.code, detail.message ?? `Request failed with status ${response.status}.`)
}

function panelErrorOf(error: unknown): PanelError {
  return error instanceof PanelRequestError
    ? { code: error.code, message: error.message }
    : { code: undefined, message: undefined }
}

function matchesFilter(task: HabiticaTask, filter: TaskFilter): boolean {
  switch (filter) {
    case 'all':
      return true
    case 'open':
      return !task.completed
    case 'completed':
      return task.completed
    case 'dated':
      return task.dueDate !== undefined && task.dueDate !== ''
  }
}

function Icon({ children }: { children: ReactNode }) {
  return (
    <svg className="dsh-habitica-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
      {children}
    </svg>
  )
}

function PlusIcon() {
  return <Icon><path d="M12 5v14M5 12h14" /></Icon>
}

function MinusIcon() {
  return <Icon><path d="M5 12h14" /></Icon>
}

function CheckIcon() {
  return <Icon><path d="m5 12 4 4L19 6" /></Icon>
}

function ChevronRightIcon() {
  return <Icon><path d="m9 6 6 6-6 6" /></Icon>
}

function EmptyIcon({ type }: { type: ColumnType | 'reward' }) {
  switch (type) {
    case 'habit':
      return <Icon><path d="M4 12h6M7 9v6M14 12h6" /></Icon>
    case 'daily':
      return <Icon><path d="m5 12 4 4L19 6" /></Icon>
    case 'todo':
      return <Icon><rect x="4" y="4" width="16" height="16" rx="3" /><path d="m8 12 3 3 5-6" /></Icon>
    case 'reward':
      return <Icon><path d="m12 3 2.8 5.7 6.2.9-4.5 4.4 1.1 6.2-5.6-3-5.6 3 1.1-6.2L3 9.6l6.2-.9L12 3Z" /></Icon>
  }
}

function TaskDetails({ task }: { task: HabiticaTask }) {
  return (
    <div className="dsh-habitica-task-main">
      <span className="dsh-habitica-task-text">{task.text}</span>
      {task.notes === '' ? undefined : <p className="dsh-habitica-task-notes">{task.notes}</p>}
      {task.dueDate === undefined ? undefined : <span className="dsh-habitica-task-date">{task.dueDate}</span>}
    </div>
  )
}

const TASK_VALUE_FORMATTER = new Intl.NumberFormat(undefined, { maximumFractionDigits: 0 })

function TaskValue({ value }: { value: number }) {
  const formatted = TASK_VALUE_FORMATTER.format(value)
  return <span className="dsh-habitica-task-value"><ChevronRightIcon />{formatted === '-0' ? '0' : formatted}</span>
}

interface TaskRowProps {
  task: HabiticaTask
  t: Translator
  disabled: boolean
  onScore: (task: HabiticaTask, direction: ScoreDirection) => Promise<void>
}

function TaskRow({ task, t, disabled, onScore }: TaskRowProps) {
  if (task.type === 'reward') {
    return (
      <li className="dsh-habitica-task dsh-habitica-reward-task">
        <TaskDetails task={task} />
        <TaskValue value={task.value} />
      </li>
    )
  }

  if (task.type === 'habit') {
    return (
      <li className="dsh-habitica-task dsh-habitica-habit-task">
        <button
          type="button"
          className="dsh-habitica-habit-score dsh-habitica-score-down"
          aria-label={t('panel.scoreDown', { task: task.text })}
          aria-disabled={disabled}
          onClick={() => { void onScore(task, 'down') }}
        >
          <MinusIcon />
        </button>
        <TaskDetails task={task} />
        <button
          type="button"
          className="dsh-habitica-habit-score dsh-habitica-score-up"
          aria-label={t('panel.scoreUp', { task: task.text })}
          aria-disabled={disabled}
          onClick={() => { void onScore(task, 'up') }}
        >
          <PlusIcon />
        </button>
        <TaskValue value={task.value} />
      </li>
    )
  }

  return (
    <li className={`dsh-habitica-task${task.completed ? ' is-complete' : ''}`}>
      <button
        type="button"
        className="dsh-habitica-task-check"
        aria-label={task.completed ? t('panel.scoreDown', { task: task.text }) : t('panel.scoreUp', { task: task.text })}
        aria-pressed={task.completed}
        aria-disabled={disabled}
        onClick={() => { void onScore(task, task.completed ? 'down' : 'up') }}
      >
        {task.completed ? <CheckIcon /> : undefined}
      </button>
      <div className="dsh-habitica-task-main">
        <span className="dsh-habitica-task-text">{task.text}</span>
        {task.notes === '' ? undefined : <p className="dsh-habitica-task-notes">{task.notes}</p>}
        {task.dueDate === undefined ? undefined : <span className="dsh-habitica-task-date">{task.dueDate}</span>}
      </div>
      <TaskValue value={task.value} />
    </li>
  )
}

function SetupPanel({ t }: { t: Translator }) {
  const titleId = useId()
  return (
    <article className="dsh-habitica-setup" aria-labelledby={titleId}>
      <h3 id={titleId}>{t('setup.title')}</h3>
      <p>{t('setup.body')}</p>
      <ol>
        <li>{t('setup.step1')}</li>
        <li>{t('setup.step2')}</li>
        <li>{t('setup.step3')}</li>
      </ol>
      <p className="dsh-habitica-setup-note">{t('setup.note')}</p>
    </article>
  )
}

export function HabiticaPanel(props: PanelProps) {
  const { t } = props
  const id = useId()
  const active = useRef(true)
  const loadId = useRef(0)
  const [state, setState] = useState<PanelResponse | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<PanelError | null>(null)
  const [drafts, setDrafts] = useState<Record<TaskType, string>>({ habit: '', daily: '', todo: '', reward: '' })
  const [filters, setFilters] = useState<Record<ColumnType, TaskFilter>>({ habit: 'all', daily: 'all', todo: 'all' })
  const [creatingType, setCreatingType] = useState<TaskType | null>(null)
  const [pendingId, setPendingId] = useState<string | null>(null)

  const loadState = useCallback(async (signal?: AbortSignal, keepError = false) => {
    const currentLoad = ++loadId.current
    setLoading(true)
    if (!keepError) setError(null)
    try {
      const response = await fetch(`${API_ROUTE}/state`, signal === undefined ? {} : { signal })
      await ensureOk(response)
      const payload: unknown = await response.json()
      const parsed = parsePanelResponse(payload)
      if (parsed === undefined) throw new Error('malformed state')
      if (active.current && signal?.aborted !== true && currentLoad === loadId.current) setState(parsed)
    } catch (error) {
      if (active.current && signal?.aborted !== true && currentLoad === loadId.current) setError(panelErrorOf(error))
    } finally {
      if (active.current && signal?.aborted !== true && currentLoad === loadId.current) setLoading(false)
    }
  }, [])

  useEffect(() => {
    active.current = true
    ensureStyles()
    const controller = new AbortController()
    void loadState(controller.signal)
    return () => {
      active.current = false
      controller.abort()
    }
  }, [loadState])

  useEffect(() => {
    if (state?.configured !== true) return
    const dayStart = state.user.dayStart ?? 0
    const timezoneOffset = state.user.timezoneOffset ?? new Date().getTimezoneOffset()
    let timer: ReturnType<typeof setTimeout> | undefined
    let cancelled = false
    const schedule = (): void => {
      timer = setTimeout(() => {
        void loadState().then(() => {
          if (!cancelled) schedule()
        })
      }, nextDailyResetDelay(Date.now(), dayStart, timezoneOffset) + RESET_REFRESH_MARGIN_MS)
    }
    schedule()
    return () => {
      cancelled = true
      clearTimeout(timer)
    }
  }, [loadState, state])

  useEffect(() => {
    const refresh = (): void => {
      if (document.visibilityState === 'visible') void loadState()
    }
    document.addEventListener('visibilitychange', refresh)
    window.addEventListener('focus', refresh)
    return () => {
      document.removeEventListener('visibilitychange', refresh)
      window.removeEventListener('focus', refresh)
    }
  }, [loadState])

  const createTask = useCallback(async (type: TaskType, event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault()
    const taskText = drafts[type].trim()
    if (taskText === '' || creatingType !== null) return
    setCreatingType(type)
    setError(null)
    try {
      const response = await fetch(`${API_ROUTE}/tasks`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ text: taskText, type }),
      })
      await ensureOk(response)
      if (!active.current) return
      setDrafts(current => ({ ...current, [type]: '' }))
      await loadState()
    } catch (error) {
      if (active.current) setError(panelErrorOf(error))
    } finally {
      if (active.current) setCreatingType(null)
    }
  }, [creatingType, drafts, loadState])

  const scoreTask = useCallback(async (task: HabiticaTask, direction: ScoreDirection) => {
    if (pendingId !== null || loading) return
    setPendingId(task.id)
    setError(null)
    if (task.type === 'daily' || task.type === 'todo') {
      setState(current => replacePanelTask(current, { ...task, completed: direction === 'up' }))
    }
    try {
      const response = await fetch(`${API_ROUTE}/tasks/${encodeURIComponent(task.id)}/score`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ direction }),
      })
      await ensureOk(response)
      if (!active.current) return
      await loadState()
    } catch (error) {
      if (active.current) {
        setError(panelErrorOf(error))
        await loadState(undefined, true)
      }
    } finally {
      if (active.current) setPendingId(null)
    }
  }, [loading, loadState, pendingId])

  const rewardsTitleId = `${id}-rewards`
  const rewardInputId = `${id}-reward-input`
  const rewardTasks = state?.configured === true ? state.tasks.filter(task => task.type === 'reward') : []

  return (
    <section className="dsh-habitica-panel" aria-busy={loading}>
      <header className="dsh-habitica-header">
        <div>
          <h2>{t('panel.title')}</h2>
          {state?.configured === true ? <p className="dsh-habitica-user">{state.user.name}</p> : undefined}
        </div>
        <button type="button" className="dsh-habitica-button" onClick={() => { void loadState() }} disabled={loading}>
          {t('panel.refresh')}
        </button>
      </header>

      {error === null ? undefined : (
        <p className="dsh-habitica-error" role="alert">
          {error.code === undefined ? undefined : <span className="dsh-habitica-error-code">{error.code}</span>}
          {error.message ?? t('panel.error')}
        </p>
      )}
      {loading && state === null ? <p className="dsh-habitica-status" role="status">{t('panel.loading')}</p> : undefined}
      {state?.configured === false ? <SetupPanel t={t} /> : undefined}

      {state === null || !state.configured ? undefined : (
        <>
          <dl className="dsh-habitica-stats">
            <div><dt>{t('panel.level')}</dt><dd>{state.user.level}</dd></div>
            <div><dt>{t('panel.hp')}</dt><dd>{Math.round(state.user.hp)} / {Math.round(state.user.maxHp)}</dd></div>
            <div><dt>{t('panel.mp')}</dt><dd>{Math.round(state.user.mp)} / {Math.round(state.user.maxMp)}</dd></div>
            <div><dt>{t('panel.xp')}</dt><dd>{Math.round(state.user.xp)}</dd></div>
            <div><dt>{t('panel.gold')}</dt><dd>{Math.floor(state.user.gp)}</dd></div>
            <div><dt>{t('panel.class')}</dt><dd>{state.user.characterClass === '' ? '—' : state.user.characterClass}</dd></div>
          </dl>

          <div className="dsh-habitica-columns">
            {COLUMNS.map((column) => {
              const titleId = `${id}-${column.type}-title`
              const inputId = `${id}-${column.type}-input`
              const tasks = state.tasks.filter(task => task.type === column.type && matchesFilter(task, filters[column.type]))
              return (
                <section key={column.type} className="dsh-habitica-column" data-task-type={column.type} aria-labelledby={titleId}>
                  <header className="dsh-habitica-column-header">
                    <h3 id={titleId}>{t(column.titleKey)}</h3>
                    <div className="dsh-habitica-column-filters" role="group" aria-label={t(column.titleKey)}>
                      {column.filters.map(filter => (
                        <button
                          key={filter.value}
                          type="button"
                          aria-pressed={filters[column.type] === filter.value}
                          onClick={() => { setFilters(current => ({ ...current, [column.type]: filter.value })) }}
                        >
                          {t(filter.labelKey)}
                        </button>
                      ))}
                    </div>
                  </header>

                  <form
                    className="dsh-habitica-add-task"
                    action={`${API_ROUTE}/tasks`}
                    method="post"
                    onSubmit={(event) => { void createTask(column.type, event) }}
                  >
                    <span className="dsh-habitica-add-icon" aria-hidden="true"><PlusIcon /></span>
                    <label className="dsh-habitica-visually-hidden" htmlFor={inputId}>{t(column.addKey)}</label>
                    <input
                      id={inputId}
                      name="text"
                      value={drafts[column.type]}
                      onChange={(event) => { setDrafts(current => ({ ...current, [column.type]: event.target.value })) }}
                      placeholder={creatingType === column.type ? t('panel.creating') : t(column.addKey)}
                      disabled={creatingType !== null}
                      required
                    />
                  </form>

                  {tasks.length === 0 ? (
                    <div className="dsh-habitica-empty">
                      <span className="dsh-habitica-empty-icon" aria-hidden="true"><EmptyIcon type={column.type} /></span>
                      <p>{t(column.emptyTitleKey)}</p>
                      <span>{t(column.emptyBodyKey)}</span>
                    </div>
                  ) : (
                    <ul className="dsh-habitica-task-list" role="list">
                      {tasks.map(task => (
                        <TaskRow
                          key={task.id}
                          task={task}
                          t={t}
                          disabled={pendingId !== null || loading}
                          onScore={scoreTask}
                        />
                      ))}
                    </ul>
                  )}
                </section>
              )
            })}

            <section className="dsh-habitica-column" data-task-type="reward" aria-labelledby={rewardsTitleId}>
              <header className="dsh-habitica-column-header">
                <h3 id={rewardsTitleId}>{t('column.reward')}</h3>
              </header>
              <form
                className="dsh-habitica-add-task"
                action={`${API_ROUTE}/tasks`}
                method="post"
                onSubmit={(event) => { void createTask('reward', event) }}
              >
                <span className="dsh-habitica-add-icon" aria-hidden="true"><PlusIcon /></span>
                <label className="dsh-habitica-visually-hidden" htmlFor={rewardInputId}>{t('column.addReward')}</label>
                <input
                  id={rewardInputId}
                  name="text"
                  value={drafts.reward}
                  onChange={(event) => { setDrafts(current => ({ ...current, reward: event.target.value })) }}
                  placeholder={creatingType === 'reward' ? t('panel.creating') : t('column.addReward')}
                  disabled={creatingType !== null}
                  required
                />
              </form>
              {rewardTasks.length === 0 ? (
                <div className="dsh-habitica-empty">
                  <span className="dsh-habitica-empty-icon" aria-hidden="true"><EmptyIcon type="reward" /></span>
                  <p>{t('empty.reward.title')}</p>
                  <span>{t('empty.reward.body')}</span>
                </div>
              ) : (
                <ul className="dsh-habitica-task-list" role="list">
                  {rewardTasks.map(task => (
                    <TaskRow key={task.id} task={task} t={t} disabled={pendingId !== null || loading} onScore={scoreTask} />
                  ))}
                </ul>
              )}
            </section>
          </div>
        </>
      )}
    </section>
  )
}
