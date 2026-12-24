import test from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import path from 'node:path'
import { ROOT } from './helpers.js'

const require = createRequire(import.meta.url)
const { rankLyricsResults, scoreResult } = require(path.join(ROOT, 'server/utils/lyricsRanking.js'))

test('rankLyricsResults 标题完全匹配优先于其它结果', () => {
  const results = [
    { id: 1, title: '晴天 (Live)', artist: '周杰伦', duration: 270 },
    { id: 2, title: '晴天', artist: '周杰伦', duration: 269 },
    { id: 3, title: '晴天娃娃', artist: '某人', duration: 200 },
  ]
  const ranked = rankLyricsResults(results, { title: '晴天', artist: '周杰伦', duration: 269 })
  assert.equal(ranked[0].id, 2)
  assert.equal(ranked[1].id, 1)
})

test('rankLyricsResults 时长接近的同名歌曲排在前面', () => {
  const results = [
    { id: 1, title: '稻香', artist: '周杰伦', duration: 400 },
    { id: 2, title: '稻香', artist: '周杰伦', duration: 224 },
  ]
  const ranked = rankLyricsResults(results, { title: '稻香', artist: '周杰伦', duration: 223 })
  assert.equal(ranked[0].id, 2)
})

test('rankLyricsResults 带同步歌词与译文的结果获得加分', () => {
  const plain = {
    id: 1,
    title: '晴天',
    artist: '周杰伦',
    duration: 269,
    syncedLyrics: '',
    hasTranslation: false,
  }
  const synced = {
    id: 2,
    title: '晴天',
    artist: '周杰伦',
    duration: 269,
    syncedLyrics: '[00:01.00]x',
    hasTranslation: true,
  }
  const plainScore = scoreResult(plain, { title: '晴天', artist: '周杰伦', duration: 269 })
  const syncedScore = scoreResult(synced, { title: '晴天', artist: '周杰伦', duration: 269 })
  assert.ok(syncedScore > plainScore)
  const ranked = rankLyricsResults([plain, synced], {
    title: '晴天',
    artist: '周杰伦',
    duration: 269,
  })
  assert.equal(ranked[0].id, 2)
})

test('rankLyricsResults 不修改原数组、空输入安全、同分保持原顺序', () => {
  const input = [
    { id: 'a', title: '未知', artist: '', duration: 0 },
    { id: 'b', title: '未知', artist: '', duration: 0 },
  ]
  const ranked = rankLyricsResults(input, { title: '不同', artist: '', duration: 0 })
  assert.notEqual(ranked, input)
  assert.deepEqual(
    input.map((item) => item.id),
    ['a', 'b']
  )
  assert.deepEqual(
    ranked.map((item) => item.id),
    ['a', 'b']
  )
  assert.deepEqual(rankLyricsResults([], { title: 'x' }), [])
  assert.deepEqual(rankLyricsResults(null, { title: 'x' }), [])
})
