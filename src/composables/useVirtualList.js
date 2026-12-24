import { computed, getCurrentInstance, onMounted, onUnmounted, ref, watch } from 'vue'

/**
 * 轻量列表虚拟化：只渲染视口附近的行，并用上下占位元素撑住滚动高度。
 * 适用于固定行高的长列表（播放历史、下载列表、云端曲库等）。
 *
 * @param {object} options
 * @param {import('vue').Ref<Array>} options.items 排序后的完整列表
 * @param {number} [options.rowHeight] 单行高度（px）
 * @param {import('vue').Ref<HTMLElement|null>} [options.containerRef] 滚动容器
 * @param {boolean|import('vue').Ref<boolean>} [options.enabled=true] 是否启用虚拟化
 * @param {number} [options.overscan=6] 视口上下额外渲染的行数
 * @param {number} [options.defaultViewportHeight=360] 首次测量前的兜底视口高度
 */
export const useVirtualList = (options = {}) => {
  const {
    items,
    rowHeight = 56,
    containerRef = null,
    enabled = true,
    overscan = 6,
    defaultViewportHeight = 360,
  } = options

  const scrollTop = ref(0)
  const viewportHeight = ref(defaultViewportHeight)
  let resizeObserver = null

  const isEnabled = computed(() => {
    const flag = enabled
    if (flag && typeof flag === 'object' && 'value' in flag) {
      return Boolean(flag.value)
    }
    return Boolean(flag)
  })

  const range = computed(() => {
    const total = Array.isArray(items?.value) ? items.value.length : 0
    if (!isEnabled.value || total === 0) {
      return { start: 0, end: total }
    }
    const visibleCount = Math.max(Math.ceil(viewportHeight.value / rowHeight), 1)
    const start = Math.max(Math.floor(scrollTop.value / rowHeight) - overscan, 0)
    const end = Math.min(start + visibleCount + overscan * 2, total)
    return { start, end }
  })

  const visibleItems = computed(() => {
    const list = Array.isArray(items?.value) ? items.value : []
    return list.slice(range.value.start, range.value.end)
  })

  const topSpacerHeight = computed(() => (isEnabled.value ? range.value.start * rowHeight : 0))

  const bottomSpacerHeight = computed(() => {
    if (!isEnabled.value) {
      return 0
    }
    const total = Array.isArray(items?.value) ? items.value.length : 0
    return Math.max((total - range.value.end) * rowHeight, 0)
  })

  const handleScroll = (event) => {
    const target = event?.target || containerRef?.value
    if (!target) {
      return
    }
    scrollTop.value = target.scrollTop || 0
    if (target.clientHeight && target.clientHeight !== viewportHeight.value) {
      viewportHeight.value = target.clientHeight
    }
  }

  const measureViewport = () => {
    const height = containerRef?.value?.clientHeight
    if (height) {
      viewportHeight.value = height
    }
  }

  const resetScroll = () => {
    scrollTop.value = 0
  }

  watch(
    () => items?.value?.length || 0,
    () => {
      measureViewport()
    }
  )

  const hasInstance = Boolean(getCurrentInstance())

  if (hasInstance) {
    onMounted(() => {
      measureViewport()
      if (typeof ResizeObserver !== 'undefined' && containerRef?.value) {
        resizeObserver = new ResizeObserver(() => {
          measureViewport()
        })
        resizeObserver.observe(containerRef.value)
      }
    })

    onUnmounted(() => {
      if (resizeObserver) {
        resizeObserver.disconnect()
        resizeObserver = null
      }
    })
  }

  return {
    scrollTop,
    viewportHeight,
    range,
    visibleItems,
    topSpacerHeight,
    bottomSpacerHeight,
    handleScroll,
    resetScroll,
    measureViewport,
  }
}
