import { ref } from 'vue'

const COARSE_POINTER_MEDIA_QUERY = '(pointer: coarse)'

const isCoarsePointer = () =>
  typeof window !== 'undefined' &&
  typeof window.matchMedia === 'function' &&
  window.matchMedia(COARSE_POINTER_MEDIA_QUERY).matches

/**
 * 长按拖拽排序（鼠标 + 触摸）。各列表共用同一套阈值 / 长按计时 / 命中检测。
 *
 * @param {object} options
 * @param {import('vue').Ref} options.containerRef   列表容器 ref（用于 querySelectorAll 命中检测）
 * @param {string} options.itemSelector              列表项选择器，如 '.favorite-item'
 * @param {string} [options.interactiveSelector]     在这些元素上按下不启动拖拽
 * @param {() => boolean} [options.canStart]         返回 false 时不启动（如非默认排序）
 * @param {boolean} [options.live=false]             true=拖动过程中实时重排；false=松手时调用 onDrop
 * @param {(from:number, to:number) => void} [options.onDrop]
 * @param {(from:number, to:number) => void} [options.onLiveReorder]
 * @param {() => void} [options.onDragEnd]          结束后回调（取消定时器、持久化等）
 * @param {boolean} [options.ignoreTouchStartOnCoarse=false] 触屏设备忽略 touchstart
 * @param {boolean} [options.setCursor=false]        拖拽中把 body 光标设为 grabbing
 * @param {boolean} [options.triggerOnLongPress=false] 长按一触发就算 hasTriggeredDrag（防误触播放）
 */
export const useDragSort = (options = {}) => {
  const {
    containerRef,
    itemSelector,
    interactiveSelector = 'button, a, input, textarea, select, label, [data-no-drag-sort]',
    canStart = () => true,
    live = false,
    onDrop = () => {},
    onLiveReorder = () => {},
    onDragEnd = () => {},
    ignoreTouchStartOnCoarse = false,
    setCursor = false,
    triggerOnLongPress = false,
  } = options

  const coarse = isCoarsePointer()
  const DRAG_THRESHOLD = coarse ? 18 : 10
  const LONG_PRESS_DELAY_MS = coarse ? 650 : 500

  const isDragSortMode = ref(false)
  const dragSortIndex = ref(null)
  const overSortIndex = ref(null)
  const hasTriggeredDrag = ref(false)
  const isDragging = ref(false)
  const startY = ref(0)
  const startX = ref(0)
  const longPressTimer = ref(null)

  const getPoint = (event) => {
    if (event?.touches && event.touches.length > 0) {
      return event.touches[0]
    }
    if (event?.changedTouches && event.changedTouches.length > 0) {
      return event.changedTouches[0]
    }
    return event
  }

  const isInteractiveDragTarget = (event) => {
    const target = event?.target
    return (
      typeof Element !== 'undefined' &&
      target instanceof Element &&
      Boolean(target.closest(interactiveSelector))
    )
  }

  const clearLongPressTimer = () => {
    if (longPressTimer.value) {
      clearTimeout(longPressTimer.value)
      longPressTimer.value = null
    }
  }

  const startLongPressTimer = (index) => {
    isDragSortMode.value = false
    longPressTimer.value = setTimeout(() => {
      isDragSortMode.value = true
      dragSortIndex.value = index
      if (triggerOnLongPress) {
        hasTriggeredDrag.value = true
      }
      if (setCursor) {
        document.body.style.cursor = 'grabbing'
      }
    }, LONG_PRESS_DELAY_MS)
  }

  const handleDragSortMouseDown = (index, event) => {
    if (!canStart()) {
      return
    }
    if (ignoreTouchStartOnCoarse && event?.type === 'touchstart' && coarse) {
      return
    }
    if (isDragSortMode.value || isInteractiveDragTarget(event)) {
      return
    }
    hasTriggeredDrag.value = false
    const point = getPoint(event)
    startY.value = point?.clientY ?? 0
    startX.value = point?.clientX ?? 0
    isDragging.value = true
    startLongPressTimer(index)
  }

  const getIndexAtClientY = (clientY) => {
    const container = containerRef?.value
    if (!container) {
      return -1
    }
    const items = container.querySelectorAll(itemSelector)
    for (let i = 0; i < items.length; i += 1) {
      const rect = items[i].getBoundingClientRect()
      if (clientY >= rect.top && clientY <= rect.bottom) {
        return i
      }
    }
    return -1
  }

  const handleDragMove = (event) => {
    if (!isDragging.value && !isDragSortMode.value) {
      return
    }
    const point = getPoint(event)
    const clientY = point?.clientY ?? 0
    const clientX = point?.clientX ?? 0
    const deltaY = Math.abs(clientY - startY.value)
    const deltaX = Math.abs(clientX - startX.value)

    if (!isDragSortMode.value) {
      if (deltaY > DRAG_THRESHOLD && deltaY > deltaX) {
        clearLongPressTimer()
        hasTriggeredDrag.value = true
      }
      return
    }

    event.preventDefault()
    event.stopPropagation()
    clearLongPressTimer()

    const index = getIndexAtClientY(clientY)
    if (index < 0) {
      if (!live) {
        overSortIndex.value = null
      }
      return
    }
    if (index === dragSortIndex.value) {
      return
    }

    if (live) {
      onLiveReorder(dragSortIndex.value, index)
      dragSortIndex.value = index
      overSortIndex.value = index
    } else {
      overSortIndex.value = index
    }
  }

  const handleContainerMouseMove = (event) => handleDragMove(event)
  const handleContainerTouchMove = (event) => handleDragMove(event)

  const resetDragState = () => {
    clearLongPressTimer()
    isDragging.value = false
    const wasDragSortMode = isDragSortMode.value || dragSortIndex.value !== null
    if (wasDragSortMode) {
      isDragSortMode.value = false
      dragSortIndex.value = null
      overSortIndex.value = null
      if (setCursor) {
        document.body.style.cursor = ''
      }
      onDragEnd()
    }
  }

  const handleContainerMouseUp = () => {
    clearLongPressTimer()
    const wasDragSortMode = isDragSortMode.value
    const fromIndex = dragSortIndex.value
    const toIndex = overSortIndex.value
    isDragging.value = false

    if (
      !live &&
      wasDragSortMode &&
      fromIndex !== null &&
      toIndex !== null &&
      fromIndex !== toIndex
    ) {
      onDrop(fromIndex, toIndex)
    }

    if (wasDragSortMode || fromIndex !== null || toIndex !== null) {
      isDragSortMode.value = false
      dragSortIndex.value = null
      overSortIndex.value = null
      if (setCursor) {
        document.body.style.cursor = ''
      }
      if (wasDragSortMode) {
        onDragEnd()
      }
    }
  }

  return {
    isDragSortMode,
    dragSortIndex,
    overSortIndex,
    hasTriggeredDrag,
    isDragging,
    longPressTimer,
    handleDragSortMouseDown,
    handleContainerMouseMove,
    handleContainerTouchMove,
    handleContainerMouseUp,
    resetDragState,
    clearLongPressTimer,
  }
}
