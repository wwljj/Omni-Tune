import test from 'node:test'
import assert from 'node:assert/strict'
import { ref } from 'vue'
import { loadSrcModule, createTempDir } from './helpers.js'

if (typeof globalThis.window === 'undefined') {
  globalThis.window = { matchMedia: () => ({ matches: false }) }
}

const cacheDir = createTempDir()
const { useVirtualList } = await loadSrcModule('src/composables/useVirtualList.js', cacheDir)

test('useVirtualList：列表较短时全量渲染且无占位', () => {
  const items = ref(Array.from({ length: 5 }, (_, i) => ({ id: i })))
  const { visibleItems, topSpacerHeight, bottomSpacerHeight, range } = useVirtualList({
    items,
    rowHeight: 50,
    defaultViewportHeight: 400,
  })
  assert.equal(visibleItems.value.length, 5)
  assert.deepEqual(range.value, { start: 0, end: 5 })
  assert.equal(topSpacerHeight.value, 0)
  assert.equal(bottomSpacerHeight.value, 0)
})

test('useVirtualList：长列表只渲染视口附近并计算上下占位高度', () => {
  const items = ref(Array.from({ length: 100 }, (_, i) => ({ id: i })))
  const { visibleItems, topSpacerHeight, bottomSpacerHeight, handleScroll, range } = useVirtualList(
    {
      items,
      rowHeight: 50,
      defaultViewportHeight: 200,
      overscan: 2,
    }
  )

  // 视口 200px / 行高 50px = 4 行，overscan 2 → 渲染 8 行
  assert.ok(visibleItems.value.length < 20)
  assert.equal(range.value.start, 0)
  assert.equal(range.value.end, 8)
  assert.equal(bottomSpacerHeight.value, (100 - 8) * 50)

  handleScroll({ target: { scrollTop: 2500, clientHeight: 200 } })
  assert.equal(range.value.start, 48)
  assert.equal(range.value.end, 56)
  assert.equal(topSpacerHeight.value, 48 * 50)
  assert.equal(bottomSpacerHeight.value, (100 - 56) * 50)
  assert.equal(visibleItems.value[0].id, 48)
})

test('useVirtualList：enabled=false 时不裁剪列表', () => {
  const items = ref(Array.from({ length: 100 }, (_, i) => ({ id: i })))
  const enabled = ref(false)
  const { visibleItems, topSpacerHeight, bottomSpacerHeight, range } = useVirtualList({
    items,
    rowHeight: 50,
    enabled,
    defaultViewportHeight: 200,
  })
  assert.equal(visibleItems.value.length, 100)
  assert.equal(topSpacerHeight.value, 0)
  assert.equal(bottomSpacerHeight.value, 0)
  assert.deepEqual(range.value, { start: 0, end: 100 })
})

test('useVirtualList：空列表安全返回空数组', () => {
  const items = ref([])
  const { visibleItems, range, topSpacerHeight, bottomSpacerHeight } = useVirtualList({
    items,
    rowHeight: 50,
  })
  assert.deepEqual(visibleItems.value, [])
  assert.deepEqual(range.value, { start: 0, end: 0 })
  assert.equal(topSpacerHeight.value, 0)
  assert.equal(bottomSpacerHeight.value, 0)
})
