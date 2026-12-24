import test from 'node:test'
import assert from 'node:assert/strict'
import { loadSrcModule, createTempDir } from './helpers.js'

const cacheDir = createTempDir()
const trackSort = await loadSrcModule('src/utils/trackSort.js', cacheDir)

const sample = [
  { id: 1, title: 'b', artist: 'Zed', duration: 200 },
  { id: 2, title: 'A', artist: 'amy', duration: 50 },
  { id: 3, title: 'a', artist: 'Bob', duration: 120 },
]

test('TRACK_SORT_OPTIONS 覆盖默认/歌名/作者/时长', () => {
  assert.deepEqual(
    trackSort.TRACK_SORT_OPTIONS.map((o) => o.value),
    ['default', 'title', 'artist', 'duration']
  )
})

test('normalizeTrackSort 拒绝未知值并回退 default', () => {
  assert.equal(trackSort.normalizeTrackSort('title'), 'title')
  assert.equal(trackSort.normalizeTrackSort('bogus'), 'default')
  assert.equal(trackSort.normalizeTrackSort(undefined), 'default')
})

test('sortTracks 默认顺序不改顺序也不改原数组', () => {
  const result = trackSort.sortTracks(sample, 'default')
  assert.deepEqual(
    result.map((t) => t.id),
    [1, 2, 3]
  )
  assert.notEqual(result, sample)
})

test('sortTracks 按歌名/作者/时长排序', () => {
  assert.deepEqual(
    trackSort.sortTracks(sample, 'title').map((t) => t.id),
    [3, 2, 1]
  )
  assert.deepEqual(
    trackSort.sortTracks(sample, 'artist').map((t) => t.id),
    [2, 3, 1]
  )
  assert.deepEqual(
    trackSort.sortTracks(sample, 'duration').map((t) => t.id),
    [2, 3, 1]
  )
})

test('sortTracks 对缺失字段与非法输入容错', () => {
  assert.deepEqual(trackSort.sortTracks(null, 'title'), [])
  assert.deepEqual(
    trackSort
      .sortTracks([{ id: 1 }, { id: 2, title: 'x', duration: '10' }], 'duration')
      .map((t) => t.id),
    [1, 2]
  )
})

test('shuffleTracks 生成同元素排列且不改原数组', () => {
  const original = Array.from({ length: 10 }, (_, i) => i)
  const shuffled = trackSort.shuffleTracks(original)
  assert.notEqual(shuffled, original)
  assert.deepEqual(
    [...shuffled].sort((a, b) => a - b),
    original
  )
  assert.deepEqual(trackSort.shuffleTracks(null), [])
})

test('hasSameTrackIds 判断两批曲目是否同一批（忽略顺序）', () => {
  const a = [{ id: 1 }, { id: 2 }]
  const b = [{ id: '2' }, { id: '1' }]
  const c = [{ id: 1 }, { id: 3 }]
  assert.equal(trackSort.hasSameTrackIds(a, b), true)
  assert.equal(trackSort.hasSameTrackIds(a, c), false)
  assert.equal(trackSort.hasSameTrackIds([], a), false)
  assert.equal(trackSort.hasSameTrackIds(null, null), false)
})
