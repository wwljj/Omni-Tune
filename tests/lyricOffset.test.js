import test from 'node:test'
import assert from 'node:assert/strict'
import { loadSrcModule, createTempDir } from './helpers.js'

const cacheDir = createTempDir()
const lyricOffset = await loadSrcModule('src/utils/lyricOffset.js', cacheDir)

const createMemoryStorage = () => {
  const map = new Map()
  return {
    getItem: (key) => (map.has(key) ? map.get(key) : null),
    setItem: (key, value) => map.set(key, String(value)),
    map,
  }
}

test('clampLyricOffset 限制在 ±5000ms 并处理非法值', () => {
  assert.equal(lyricOffset.clampLyricOffset(99999), 5000)
  assert.equal(lyricOffset.clampLyricOffset(-99999), -5000)
  assert.equal(lyricOffset.clampLyricOffset('250'), 250)
  assert.equal(lyricOffset.clampLyricOffset('abc'), 0)
  assert.equal(lyricOffset.clampLyricOffset(NaN), 0)
})

test('loadLyricOffsetMs / saveLyricOffsetMs 读写并夹紧', () => {
  const storage = createMemoryStorage()
  assert.equal(lyricOffset.loadLyricOffsetMs(storage), 0)
  assert.equal(lyricOffset.saveLyricOffsetMs(-700, storage), -700)
  assert.equal(storage.getItem('lyrics-offset-ms'), '-700')
  assert.equal(lyricOffset.loadLyricOffsetMs(storage), -700)
  assert.equal(lyricOffset.saveLyricOffsetMs(12345, storage), 5000)
  assert.equal(lyricOffset.loadLyricOffsetMs(storage), 5000)
})

test('loadLyricOffsetMs 对损坏的存储容错', () => {
  const broken = {
    getItem: () => {
      throw new Error('denied')
    },
  }
  assert.equal(lyricOffset.loadLyricOffsetMs(broken), 0)
})

test('formatLyricOffset 输出带符号秒数', () => {
  assert.equal(lyricOffset.formatLyricOffset(0), '0.0s')
  assert.equal(lyricOffset.formatLyricOffset(500), '+0.5s')
  assert.equal(lyricOffset.formatLyricOffset(-1200), '-1.2s')
})
