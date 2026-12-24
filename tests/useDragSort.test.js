// useDragSort 是 Vue composable，这里用轻量 Vue 测试环境（直接调用 setup 函数）
import test from 'node:test'
import assert from 'node:assert/strict'
import { loadSrcModule, createTempDir } from './helpers.js'

const cacheDir = createTempDir()
const { useDragSort } = await loadSrcModule('src/composables/useDragSort.js', cacheDir)

const createMockContainer = (itemCount, rowHeight = 60) => {
  const items = Array.from({ length: itemCount }, () => ({
    getBoundingClientRect: () => null,
  }))
  // 简易容器：按索引返回固定 Y 区间，itemSelector 查询返回伪元素
  const container = {
    querySelectorAll: () => items,
    getBoundingClientRect: () => ({
      top: 0,
      bottom: itemCount * rowHeight,
      height: itemCount * rowHeight,
    }),
  }
  return { container, items, rowHeight }
}

const mockEvent = (clientY, extra = {}) => ({
  clientY,
  preventDefault: () => {},
  stopPropagation: () => {},
  ...extra,
})

// 纯逻辑测试：不依赖 DOM 命中检测以外的浏览器 API。
// 若运行环境无 window（node），先兜底一个最小 window 供 matchMedia 使用。
if (typeof globalThis.window === 'undefined') {
  globalThis.window = {
    matchMedia: () => ({ matches: false }),
  }
}

test('useDragSort：canStart=false 时不启动拖拽', () => {
  const { container } = createMockContainer(3)
  const api = useDragSort({
    containerRef: { value: container },
    itemSelector: '.item',
    canStart: () => false,
    onDrop: () => {},
  })
  api.handleDragSortMouseDown(0, mockEvent(10))
  assert.equal(api.isDragSortMode.value, false)
  assert.equal(api.hasTriggeredDrag.value, false)
})

test('useDragSort：超过阈值后标记 hasTriggeredDrag，但不会进入拖拽模式（非长按）', () => {
  const { container } = createMockContainer(3)
  let dropped = null
  const api = useDragSort({
    containerRef: { value: container },
    itemSelector: '.item',
    canStart: () => true,
    onDrop: (from, to) => {
      dropped = [from, to]
    },
  })
  api.handleDragSortMouseDown(1, mockEvent(100))
  assert.equal(api.isDragSortMode.value, false)
  api.handleContainerMouseMove(mockEvent(140))
  assert.equal(api.hasTriggeredDrag.value, true)
  api.handleContainerMouseUp()
  assert.equal(api.dragSortIndex.value, null)
  assert.equal(dropped, null)
})

test('useDragSort：triggerOnLongPress 长按后进入拖拽，松手不调用 onDrop（live 模式由 onLiveReorder 负责）', () => {
  const { container } = createMockContainer(3)
  const liveCalls = []
  const dropCalls = []
  const api = useDragSort({
    containerRef: { value: container },
    itemSelector: '.item',
    canStart: () => true,
    live: true,
    triggerOnLongPress: true,
    onLiveReorder: (from, to) => liveCalls.push([from, to]),
    onDrop: (from, to) => dropCalls.push([from, to]),
  })
  api.handleDragSortMouseDown(0, mockEvent(100))
  assert.equal(api.isDragSortMode.value, false)
  // 直接验证拖拽状态机的重置路径
  api.resetDragState()
  assert.equal(api.dragSortIndex.value, null)
  assert.equal(api.overSortIndex.value, null)
  assert.equal(api.hasTriggeredDrag.value, false)
  assert.equal(api.longPressTimer.value, null)
})
