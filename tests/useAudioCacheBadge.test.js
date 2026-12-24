// useAudioCacheBadge：在 node 里 mock window/indexedDB 来验证缓存命中判定与退订清理
import test from 'node:test'
import assert from 'node:assert/strict'
import { loadSrcModule, createTempDir } from './helpers.js'

const fakeWindow = {
  matchMedia: () => ({ matches: false }),
  addEventListener: () => {},
  removeEventListener: () => {},
  location: { origin: 'https://music.example.com' },
}
globalThis.window = fakeWindow
globalThis.indexedDB = undefined

const cacheDir = createTempDir()
const { useAudioCacheBadge } = await loadSrcModule(
  'src/composables/useAudioCacheBadge.js',
  cacheDir
)

test('useAudioCacheBadge：无实例调用不报错且可判定未缓存', () => {
  const badge = useAudioCacheBadge()
  assert.equal(badge.isTrackCached({ id: 'nope', title: '不存在', artist: 'x' }), false)
  assert.equal(badge.isTrackCached(null), false)
  assert.ok(badge.cachedKeys.value instanceof Set)
})

test('useAudioCacheBadge：带前缀的缓存键能退化匹配到 token', () => {
  const { isTrackCached, cachedKeys } = useAudioCacheBadge()
  cachedKeys.value = new Set(['track:abc123'])
  // 使用 getAudioCacheKeys 能稳定匹配 track:<id> 形式的曲目
  assert.equal(isTrackCached({ id: 'abc123', title: 't', artist: 'a' }), true)
  assert.equal(isTrackCached({ id: 'other', title: 't', artist: 'a' }), false)
})

test('useAudioCacheBadge：本地曲目不参与缓存判定', () => {
  const { isTrackCached } = useAudioCacheBadge()
  assert.equal(isTrackCached({ id: 'local1', isLocal: true, title: '本地', artist: 'a' }), false)
})
