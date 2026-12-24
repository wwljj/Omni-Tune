import test from 'node:test'
import assert from 'node:assert/strict'
import { loadSrcModule, createTempDir } from './helpers.js'

const cacheDir = createTempDir()
const progress = await loadSrcModule('src/utils/playbackProgress.js', cacheDir)

test('sanitizeProgressMap 丢弃非法项并规范化字段', () => {
  const result = progress.sanitizeProgressMap({
    a: { t: 30, d: 200, at: 1 },
    b: { t: -5, d: 100 },
    c: { t: 'not-a-number' },
    d: null,
    e: { t: 12, d: 0, at: 0 },
  })
  assert.deepEqual(Object.keys(result).sort(), ['a', 'e'])
  assert.deepEqual(result.a, { t: 30, d: 200, at: 1 })
  assert.deepEqual(result.e, { t: 12, d: 0, at: 0 })
  assert.deepEqual(progress.sanitizeProgressMap('bad'), {})
})

test('shouldResumeProgress 对首尾阈值生效', () => {
  assert.equal(progress.shouldResumeProgress({ t: 3, d: 100 }), false)
  assert.equal(progress.shouldResumeProgress({ t: 5, d: 100 }), true)
  // 距结尾 5 秒内不再续播
  assert.equal(progress.shouldResumeProgress({ t: 96, d: 100 }), false)
  assert.equal(progress.shouldResumeProgress({ t: 20, d: 0 }, 100), true)
  assert.equal(progress.shouldResumeProgress(null), false)
})

test('setPlaybackProgress 写入/删除/上限淘汰', () => {
  let map = {}
  map = progress.setPlaybackProgress(map, 'song-1', 42, 180, 1000)
  assert.equal(progress.getResumeTime(map, 'song-1'), 42)

  // 太早（<5s）会删除已有条目
  map = progress.setPlaybackProgress(map, 'song-1', 2, 180, 2000)
  assert.equal(map['song-1'], undefined)

  // 接近结尾也会删除
  map = progress.setPlaybackProgress(map, 'song-2', 179, 180, 3000)
  assert.equal(map['song-2'], undefined)

  // 超过上限时淘汰最旧的条目
  let big = {}
  for (let i = 0; i < progress.MAX_PROGRESS_ENTRIES + 5; i += 1) {
    big = progress.setPlaybackProgress(big, `t${i}`, 30, 100, 1000 + i)
  }
  assert.equal(Object.keys(big).length, progress.MAX_PROGRESS_ENTRIES)
  assert.equal(big['t0'], undefined)
  assert.ok(big[`t${progress.MAX_PROGRESS_ENTRIES + 4}`])
})

test('clearPlaybackProgress 删除指定曲目且不影响其它曲目', () => {
  let map = {}
  map = progress.setPlaybackProgress(map, 'a', 30, 100, 1)
  map = progress.setPlaybackProgress(map, 'b', 40, 100, 2)
  map = progress.clearPlaybackProgress(map, 'a')
  assert.equal(map.a, undefined)
  assert.equal(map.b.t, 40)
})

test('formatResumeTime 输出 m:ss', () => {
  assert.equal(progress.formatResumeTime(0), '0:00')
  assert.equal(progress.formatResumeTime(65.7), '1:05')
  assert.equal(progress.formatResumeTime(-3), '0:00')
})
