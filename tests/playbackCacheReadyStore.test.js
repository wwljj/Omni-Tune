import test from 'node:test'
import assert from 'node:assert/strict'
import { createTempDir, loadSrcModule } from './helpers.js'

const setup = async () => {
  const dir = createTempDir()
  const mod = await loadSrcModule('src/utils/playbackCacheReadyStore.js', dir)
  return mod
}

const createMemoryStorage = () => {
  const store = new Map()
  return {
    getItem: (key) => (store.has(key) ? store.get(key) : null),
    setItem: (key, value) => store.set(key, String(value)),
    removeItem: (key) => store.delete(key),
  }
}

test('prunePlaybackCacheReadyEntries 过滤过期与非法条目并限量', async () => {
  const mod = await setup()
  const now = 1_000_000
  const entries = new Map([
    ['fresh', { timestamp: now - 1000, record: { streamUrl: '/api/playback-cache/stream/a' } }],
    ['stale', { timestamp: now - 999_999, record: { streamUrl: '/api/playback-cache/stream/b' } }],
    ['broken', { timestamp: now, record: {} }],
    ['', { timestamp: now, record: { streamUrl: '/x' } }],
  ])
  const pruned = mod.prunePlaybackCacheReadyEntries(entries, { now, ttlMs: 1000 })
  assert.equal(pruned.length, 1)
  assert.equal(pruned[0][0], 'fresh')

  const many = new Map()
  for (let i = 0; i < 5; i += 1) {
    many.set(`k${i}`, {
      timestamp: now - i,
      record: { streamUrl: `/api/playback-cache/stream/${i}` },
    })
  }
  const limited = mod.prunePlaybackCacheReadyEntries(many, { now, ttlMs: 60_000, maxEntries: 2 })
  assert.deepEqual(
    limited.map(([key]) => key),
    ['k1', 'k0']
  )
})

test('savePlaybackCacheReadyEntries / loadPlaybackCacheReadyEntries 往返并支持 TTL', async () => {
  const mod = await setup()
  const storage = createMemoryStorage()
  const now = 2_000_000
  const entries = new Map([
    ['a', { timestamp: now, record: { streamUrl: '/api/playback-cache/stream/a' } }],
  ])
  mod.savePlaybackCacheReadyEntries(entries, { storage, now })
  const loaded = mod.loadPlaybackCacheReadyEntries({ storage, now: now + 5000, ttlMs: 60_000 })
  assert.equal(loaded.length, 1)
  assert.equal(loaded[0][0], 'a')
  assert.equal(loaded[0][1].record.streamUrl, '/api/playback-cache/stream/a')

  const expired = mod.loadPlaybackCacheReadyEntries({ storage, now: now + 120_000, ttlMs: 60_000 })
  assert.equal(expired.length, 0)
})

test('loadPlaybackCacheReadyEntries 对损坏数据与空存储容错', async () => {
  const mod = await setup()
  const storage = createMemoryStorage()
  assert.deepEqual(mod.loadPlaybackCacheReadyEntries({ storage }), [])
  storage.setItem(mod.PLAYBACK_CACHE_READY_STORAGE_KEY, '{not-json')
  assert.deepEqual(mod.loadPlaybackCacheReadyEntries({ storage }), [])
  storage.setItem(mod.PLAYBACK_CACHE_READY_STORAGE_KEY, JSON.stringify({ a: 1 }))
  assert.deepEqual(mod.loadPlaybackCacheReadyEntries({ storage }), [])
  mod.savePlaybackCacheReadyEntries(new Map(), { storage })
  assert.equal(storage.getItem(mod.PLAYBACK_CACHE_READY_STORAGE_KEY), null)
})

test('hydratePlaybackCacheReadyMap 恢复到目标 Map', async () => {
  const mod = await setup()
  const storage = createMemoryStorage()
  const now = Date.now()
  storage.setItem(
    mod.PLAYBACK_CACHE_READY_STORAGE_KEY,
    JSON.stringify([
      ['x', { timestamp: now, record: { streamUrl: '/api/playback-cache/stream/x' } }],
      [
        'old',
        { timestamp: now - mod.PLAYBACK_CACHE_READY_TTL_MS - 1, record: { streamUrl: '/y' } },
      ],
    ])
  )
  const map = new Map()
  const count = mod.hydratePlaybackCacheReadyMap(map, { storage })
  assert.equal(count, 1)
  assert.ok(map.has('x'))
  assert.ok(!map.has('old'))
})
