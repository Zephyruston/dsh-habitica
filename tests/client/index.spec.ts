import assert from 'node:assert/strict'
import { test, vi } from 'vitest'
import { PLUGIN_ID } from '../../src/shared/greeting'
import { apply } from '../../src/client/index'
import { click, mount, query, testTranslator, TestClientCtx, createElement, typeText } from './harness'
import { GreetingPanel } from '../../src/client/panel'

test('apply registers the dictionaries and both slots', () => {
  const harness = new TestClientCtx()
  apply(harness.toCtx())
  assert.ok(harness.locale.dicts.has(PLUGIN_ID))
  assert.deepEqual([...harness.slots.injected.keys()].sort(), ['main', 'sidebar.panellist'])
  assert.equal(harness.slots.registered.length, 2)
})

test('the sidebar entry localizes its label and renders an icon', () => {
  const harness = new TestClientCtx()
  apply(harness.toCtx())
  const entry = harness.slots.registered.find(candidate => candidate.spec.name === 'sidebar.panellist')
  assert.ok(entry !== undefined)
  assert.equal(entry.spec.id, PLUGIN_ID)
  assert.equal((entry.spec.label as () => string)(), 'Greeting')
  assert.ok(entry.component({}) !== null)
})

test('the main entry renders the greeting panel', () => {
  const harness = new TestClientCtx()
  apply(harness.toCtx())
  const entry = harness.slots.registered.find(candidate => candidate.spec.name === 'main')
  assert.ok(entry !== undefined)
  assert.equal(entry.spec.key, PLUGIN_ID)
  assert.ok(entry.component({ sessionId: 's1' }) !== null)
})

test('the panel shows the empty state and injects its styles once', async () => {
  const m = await mount(createElement(GreetingPanel, { t: testTranslator() }))
  assert.notEqual(query(m.container, '.dsh-plugin-template-empty'), null)
  assert.equal(document.querySelectorAll('style[data-plugin-css="dsh-plugin-template"]').length, 1)
  await m.unmount()
})

test('the panel greets through the host route with the typed subject', async () => {
  const calls: string[] = []
  vi.stubGlobal(
    'fetch',
    async (input: string | URL | Request) => {
      calls.push(String(input))
      return new Response(JSON.stringify({ text: 'Hello, Ada!' }), { status: 200 })
    },
  )
  const m = await mount(createElement(GreetingPanel, { t: testTranslator() }))
  const input = query(m.container, 'input')
  assert.ok(input !== null)
  await typeText(input, 'Ada')
  const button = query(m.container, 'button')
  assert.ok(button !== null)
  await click(button)
  const result = query(m.container, '.dsh-plugin-template-result')
  assert.ok(result !== null)
  assert.equal(result.textContent, 'Hello, Ada!')
  assert.equal(calls[0], '/dsh-plugin-template/api/greeting?name=Ada')
  vi.unstubAllGlobals()
  await m.unmount()
})

test('the panel falls back to the failure note for every host error', async () => {
  const outcomes: Array<() => Promise<Response>> = [
    async () => {
      throw new Error('offline')
    },
    async () => new Response('nope', { status: 403 }),
    async () => new Response(JSON.stringify({}), { status: 200 }),
  ]
  for (const respond of outcomes) {
    vi.stubGlobal('fetch', respond)
    const m = await mount(createElement(GreetingPanel, { t: testTranslator() }))
    const button = query(m.container, 'button')
    assert.ok(button !== null)
    await click(button)
    assert.notEqual(query(m.container, '.dsh-plugin-template-failed'), null)
    await m.unmount()
  }
  vi.unstubAllGlobals()
})
