import test from 'node:test'
import assert from 'node:assert/strict'
import { loadSrcModule, createTempDir } from './helpers.js'

const cacheDir = createTempDir()
const theme = await loadSrcModule('src/utils/theme.js', cacheDir)

test('默认主题模式为浅色', () => {
  assert.equal(theme.DEFAULT_THEME_MODE, 'light')
  assert.equal(theme.normalizeThemeMode(undefined), 'light')
  assert.equal(theme.normalizeThemeMode(''), 'light')
  assert.equal(theme.normalizeThemeMode('light'), 'light')
  assert.equal(theme.normalizeThemeMode('dark'), 'dark')
})

test('THEME_MODES 里浅色排在深色前面', () => {
  assert.deepEqual(
    theme.THEME_MODES.map((mode) => mode.name),
    ['light', 'dark']
  )
})

test('未存储主题时 getThemeMode 回退到浅色，存储值优先', () => {
  const originalLocalStorage = globalThis.localStorage
  try {
    delete globalThis.localStorage
    assert.equal(theme.getThemeMode(), 'light')

    const store = new Map()
    globalThis.localStorage = {
      getItem: (key) => (store.has(key) ? store.get(key) : null),
      setItem: (key, value) => store.set(key, String(value)),
      removeItem: (key) => store.delete(key),
    }
    assert.equal(theme.getThemeMode(), 'light')

    store.set('theme-mode', 'dark')
    assert.equal(theme.getThemeMode(), 'dark')

    store.set('theme-mode', 'light')
    assert.equal(theme.getThemeMode(), 'light')

    theme.setThemeMode('dark')
    assert.equal(store.get('theme-mode'), 'dark')
  } finally {
    if (originalLocalStorage === undefined) {
      delete globalThis.localStorage
    } else {
      globalThis.localStorage = originalLocalStorage
    }
  }
})
