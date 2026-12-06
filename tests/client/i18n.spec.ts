import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'vitest'
import { DICTS } from '../../src/client/i18n'

const sources = readdirSync('src/client', { recursive: true, encoding: 'utf8' })
  .filter(name => /\.tsx?$/.test(name))
  .map(name => readFileSync(join('src/client', name), 'utf8'))
  .join('\n')

const placeholders = (text: string): string[] => [...text.matchAll(/\{(\w+)\}/g)].map(match => match[1] ?? '').sort()

test('every locale shares the same key set and has no empty values', () => {
  const languages = Object.keys(DICTS)
  assert.ok(languages.length >= 2)
  const en = DICTS.en
  assert.ok(en !== undefined)
  const expected = Object.keys(en).sort()
  for (const language of languages) {
    const dict = DICTS[language]
    assert.ok(dict !== undefined)
    assert.deepEqual(Object.keys(dict).sort(), expected)
    for (const [key, value] of Object.entries(dict)) {
      assert.equal(value.trim(), value, `${language}/${key} has stray whitespace`)
      assert.notEqual(value, '', `${language}/${key} is empty`)
    }
  }
})

test('no dead keys: every dictionary key is referenced from a source string literal', () => {
  const en = DICTS.en
  assert.ok(en !== undefined)
  for (const key of Object.keys(en)) {
    assert.ok(sources.includes(key), `dead key ${key}: not referenced anywhere in src/client`)
  }
})

test('no typo keys: every t("...") literal resolves to a dictionary key', () => {
  const en = DICTS.en
  assert.ok(en !== undefined)
  for (const match of sources.matchAll(/\bt\('([\w.]+)'\)/g)) {
    const key = match[1]
    assert.ok(key !== undefined && key in en, `typo key ${String(key)}: used with t() but missing from the dictionary`)
  }
})

test('interpolation placeholders agree between every locale and English', () => {
  const en = DICTS.en
  assert.ok(en !== undefined)
  for (const key of Object.keys(en)) {
    const enText: string | undefined = en[key]
    assert.ok(enText !== undefined)
    for (const [language, dict] of Object.entries(DICTS)) {
      assert.ok(dict !== undefined)
      const text = dict[key]
      assert.ok(text !== undefined, `${language} misses ${key}`)
      assert.deepEqual(placeholders(text), placeholders(enText), `${language}:${key}`)
    }
  }
})
