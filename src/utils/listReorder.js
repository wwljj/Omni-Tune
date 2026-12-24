/**
 * 列表拖拽排序的位置计算（纯函数，便于单测）。
 *
 * slots: [{ top, height }] — 每一项在列表坐标系中的位置与高度（offsetTop / offsetHeight，不受 transform 影响）。
 */

/**
 * 根据被拖拽项的视觉中心位置计算落点索引。
 * 规则：中心越过某项的中线，落点就移到该项之后（与 iOS 列表拖拽手感一致）。
 * @param {number} centerY 被拖拽项的当前中心 Y（与 slots 同一坐标系）
 * @param {Array<{top:number,height:number}>} slots
 * @returns {number} 目标索引，空列表返回 -1
 */
export const resolveDropIndex = (centerY, slots) => {
  if (!Array.isArray(slots) || slots.length === 0) {
    return -1
  }
  let index = 0
  for (let i = 0; i < slots.length; i += 1) {
    const slot = slots[i]
    const middle = slot.top + slot.height / 2
    if (centerY > middle) {
      index = i + 1
    }
  }
  return Math.min(index, slots.length - 1)
}

/**
 * 计算拖拽过程中每个（非拖拽项）需要平移的像素，用于让出落点空位。
 * 返回值与 slots 同序；被拖拽项自身为 0（它单独跟着指针移动）。
 * @param {Array<{top:number,height:number}>} slots
 * @param {number} from 拖拽项的原始索引
 * @param {number} to 当前落点索引
 * @returns {number[]}
 */
export const computeReorderShifts = (slots, from, to) => {
  const count = Array.isArray(slots) ? slots.length : 0
  if (count === 0) {
    return []
  }
  const shifts = new Array(count).fill(0)
  if (from < 0 || to < 0 || from >= count || to >= count || from === to) {
    return shifts
  }

  const order = []
  for (let i = 0; i < count; i += 1) {
    if (i !== from) {
      order.push(i)
    }
  }
  order.splice(to, 0, from)

  const gap = count > 1 ? Math.max(0, slots[1].top - (slots[0].top + slots[0].height)) : 0
  let cursor = slots[0].top
  const nextTops = new Array(count).fill(0)
  order.forEach((originalIndex) => {
    nextTops[originalIndex] = cursor
    cursor += slots[originalIndex].height + gap
  })

  for (let i = 0; i < count; i += 1) {
    if (i === from) {
      continue
    }
    shifts[i] = Math.round(nextTops[i] - slots[i].top)
  }
  return shifts
}

/**
 * 按落点重排数组（不修改原数组）。
 * @param {Array} items
 * @param {number} from
 * @param {number} to
 * @returns {Array} 新数组
 */
export const reorderByDrop = (items, from, to) => {
  if (!Array.isArray(items)) {
    return []
  }
  const next = items.slice()
  if (from < 0 || to < 0 || from >= next.length || to >= next.length || from === to) {
    return next
  }
  const [moved] = next.splice(from, 1)
  next.splice(to, 0, moved)
  return next
}
