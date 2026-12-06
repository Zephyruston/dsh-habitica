import assert from 'node:assert/strict'
import { test } from 'vitest'
import { PLUGIN_ID } from '../../src/shared/habitica'
import { apply } from '../../src/client/index'
import { TestClientCtx } from './harness'

test('apply registers the dictionaries and all plugin slots', () => {
  const harness = new TestClientCtx()
  apply(harness.toCtx())
  assert.ok(harness.locale.dicts.has(PLUGIN_ID))
  assert.deepEqual([...harness.slots.injected.keys()].sort(), ['main', 'plugins.bundle.config', 'sidebar.panellist'])
  assert.equal(harness.slots.registered.length, 3)
})

test('the sidebar entry localizes its label and renders an icon', () => {
  const harness = new TestClientCtx()
  apply(harness.toCtx())
  const entry = harness.slots.registered.find(candidate => candidate.spec.name === 'sidebar.panellist')
  assert.ok(entry !== undefined)
  assert.equal(entry.spec.id, PLUGIN_ID)
  assert.equal((entry.spec.label as () => string)(), 'Habitica')
  assert.ok(entry.component({}) !== null)
})

test('the main entry renders the Habitica panel', () => {
  const harness = new TestClientCtx()
  apply(harness.toCtx())
  const entry = harness.slots.registered.find(candidate => candidate.spec.name === 'main')
  assert.ok(entry !== undefined)
  assert.equal(entry.spec.key, PLUGIN_ID)
  assert.ok(entry.component({ sessionId: 's1' }) !== null)
})

test('the bundle configuration entry renders the Habitica settings form', () => {
  const harness = new TestClientCtx()
  apply(harness.toCtx())
  const entry = harness.slots.registered.find(candidate => candidate.spec.name === 'plugins.bundle.config')
  assert.ok(entry !== undefined)
  assert.equal(entry.spec.key, PLUGIN_ID)
  assert.ok(entry.component({ view: 'page' }) !== null)
})
