import assert from 'node:assert/strict'
import { test } from 'vitest'
import { formatGreeting } from '../../src/shared/greeting'

test('greets a trimmed subject with the configured style', () => {
  assert.equal(formatGreeting('  Ada  ', { greeting: 'Hi', uppercase: false, suffix: '!' }), 'Hi, Ada! !')
})

test('falls back to a generic subject when the name is blank', () => {
  assert.equal(formatGreeting('   ', { greeting: 'Hello', uppercase: false, suffix: '' }), 'Hello, world!')
})

test('appends a spaced suffix only when one is configured', () => {
  assert.equal(formatGreeting('Ada', { greeting: 'Hey', uppercase: false, suffix: '' }), 'Hey, Ada!')
})

test('uppercases the whole line when asked', () => {
  assert.equal(formatGreeting('Ada', { greeting: 'Hi', uppercase: true, suffix: 'welcome' }), 'HI, ADA! WELCOME')
})
