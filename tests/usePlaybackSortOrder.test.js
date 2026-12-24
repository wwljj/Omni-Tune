// usePlaybackSortOrder：排序切换时同步播放上下文顺序（用假 store 注入，避免加载 Pinia store 依赖）
import test from 'node:test'
import assert from 'node:assert/strict'
import { ref } from 'vue'
import { loadSrcModule, createTempDir } from './helpers.js'

if (typeof globalThis.window === 'undefined') {
  globalThis.window = { matchMedia: () => ({ matches: false }) }
}

const cacheDir = createTempDir()
const { usePlaybackSortOrder } = await loadSrcModule(
  'src/composables/usePlaybackSortOrder.js',
  cacheDir
)

test('usePlaybackSortOrder：切换排序写入 sortMode 并调用 syncPlaybackContextOrder', () => {
  const sortMode = ref('default')
  const calls = []
  const fakeStore = {
    syncPlaybackContextOrder: (tracks) => {
      calls.push(tracks)
      return true
    },
  }
  const tracks = [{ id: 'b' }, { id: 'a' }]
  const { handleSortModeChange } = usePlaybackSortOrder(
    sortMode,
    (mode) => (mode === 'title' ? tracks : []),
    fakeStore
  )

  handleSortModeChange('title')
  assert.equal(sortMode.value, 'title')
  assert.equal(calls.length, 1)
  assert.deepEqual(calls[0], tracks)
})

test('usePlaybackSortOrder：未知排序回落 default 且空列表不触发同步', () => {
  const sortMode = ref('title')
  const calls = []
  const fakeStore = {
    syncPlaybackContextOrder: (tracks) => {
      calls.push(tracks)
      return true
    },
  }
  const { handleSortModeChange } = usePlaybackSortOrder(sortMode, () => [], fakeStore)

  handleSortModeChange('nonsense-sort')
  assert.equal(sortMode.value, 'default')
  assert.equal(calls.length, 0)
})

test('usePlaybackSortOrder：store 缺少 syncPlaybackContextOrder 时安全降级', () => {
  const sortMode = ref('default')
  const { handleSortModeChange } = usePlaybackSortOrder(sortMode, () => [{ id: 'a' }], {})
  handleSortModeChange('duration')
  assert.equal(sortMode.value, 'duration')
})
