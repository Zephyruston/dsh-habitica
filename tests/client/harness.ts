import { act } from 'react'
import { createElement, type ReactElement } from 'react'
import { createRoot } from 'react-dom/client'
import type { Translator } from '../../src/client/panel'
import type { ClientCtx } from '../../src/client/index'
import { DICTS } from '../../src/client/i18n'

export class TestLocale {
  readonly dicts = new Map<string, Record<string, Record<string, string>>>()
  active = 'en'

  register(ns: string, dicts: Record<string, Record<string, string>>): () => void {
    this.dicts.set(ns, dicts)
    return () => {
      this.dicts.delete(ns)
    }
  }

  bind(ns: string): Translator {
    return (key, params) => {
      const text = this.dicts.get(ns)?.[this.active]?.[key] ?? key
      if (params === undefined) return text
      return text.replace(/\{(\w+)\}/g, (match, name: string) => String(params[name] ?? match))
    }
  }
}

export interface SlotEntry {
  spec: Record<string, unknown>
  component: (props: Record<string, unknown>) => unknown
}

export class TestSlots {
  readonly injected = new Map<string, Array<() => unknown>>()
  readonly registered: SlotEntry[] = []

  inject(name: string, callback: () => unknown): () => void {
    const list = this.injected.get(name) ?? []
    list.push(callback)
    this.injected.set(name, list)
    callback()
    return () => {}
  }

  register(spec: Record<string, unknown>, component: (props: Record<string, unknown>) => unknown): () => void {
    this.registered.push({ spec, component })
    return () => {}
  }
}

export class TestClientCtx {
  readonly slots = new TestSlots()
  readonly locale = new TestLocale()
  readonly configForms = {
    get: (_entryId: string) => ({
      getSnapshot: () => ({ status: 'unavailable' as const, writable: false }),
      subscribe: (_listener: () => void) => () => {},
      mutate: async () => false,
    }),
  }
  readonly effects: Array<() => unknown> = []

  effect(execute: () => unknown, _label?: string): () => void {
    this.effects.push(execute)
    execute()
    return () => {}
  }

  toCtx(): ClientCtx {
    return {
      slots: this.slots,
      locale: this.locale,
      configForms: this.configForms,
      effect: (execute: () => unknown, label?: string) => this.effect(execute, label),
    } as unknown as ClientCtx
  }
}

export function testTranslator(): Translator {
  const en = DICTS.en ?? {}
  return (key, params) => {
    const text = en[key] ?? key
    if (params === undefined) return text
    return text.replace(/\{(\w+)\}/g, (match, name: string) => String(params[name] ?? match))
  }
}

export interface Mounted {
  container: HTMLElement
  unmount: () => Promise<void>
}

export async function mount(element: ReactElement): Promise<Mounted> {
  const container = document.createElement('div')
  document.body.appendChild(container)
  const root = createRoot(container)
  await act(async () => {
    root.render(element)
  })
  return {
    container,
    unmount: async () => {
      await act(async () => {
        root.unmount()
      })
      container.remove()
    },
  }
}

export function query(container: HTMLElement, selector: string): Element | null {
  return container.querySelector(selector)
}

export async function click(element: Element): Promise<void> {
  await act(async () => {
    element.dispatchEvent(new MouseEvent('click', { bubbles: true }))
  })
}

export async function typeText(input: Element, value: string): Promise<void> {
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set
  assert(setter !== undefined)
  await act(async () => {
    setter.call(input, value)
    input.dispatchEvent(new Event('input', { bubbles: true }))
  })
}

export async function selectOption(select: Element, value: string): Promise<void> {
  assert(select instanceof HTMLSelectElement)
  await act(async () => {
    select.value = value
    select.dispatchEvent(new Event('change', { bubbles: true }))
  })
}

export async function submit(form: Element): Promise<void> {
  await act(async () => {
    form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))
  })
}

function assert(condition: unknown): asserts condition {
  if (!condition) throw new Error('assertion failed')
}

export { createElement }
