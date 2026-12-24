import test from 'node:test'
import assert from 'node:assert/strict'
import { loadSrcModule, createTempDir } from './helpers.js'

const cacheDir = createTempDir()
const { resolveDropIndex, computeReorderShifts, reorderByDrop } = await loadSrcModule(
  'src/utils/listReorder.js',
  cacheDir
)

const slots = [
  { top: 0, height: 60 },
  { top: 68, height: 60 },
  { top: 136, height: 60 },
]

test('resolveDropIndex：中心越过中线才后移', () => {
  assert.equal(resolveDropIndex(29, slots), 0)
  assert.equal(resolveDropIndex(31, slots), 1)
  assert.equal(resolveDropIndex(99, slots), 2)
  assert.equal(resolveDropIndex(999, slots), 2)
  assert.equal(resolveDropIndex(0, []), -1)
})

test('computeReorderShifts：被拖项为 0，其余项让出空位', () => {
  const down = computeReorderShifts(slots, 0, 2)
  assert.deepEqual(down, [0, -68, -68])
  const up = computeReorderShifts(slots, 2, 0)
  assert.deepEqual(up, [68, 68, 0])
  const same = computeReorderShifts(slots, 1, 1)
  assert.deepEqual(same, [0, 0, 0])
})

test('computeReorderShifts：空列表与越界索引安全', () => {
  assert.deepEqual(computeReorderShifts([], 0, 1), [])
  assert.deepEqual(computeReorderShifts(slots, -1, 2), [0, 0, 0])
})

test('reorderByDrop：返回新数组且不修改原数组', () => {
  const items = ['a', 'b', 'c']
  assert.deepEqual(reorderByDrop(items, 0, 2), ['b', 'c', 'a'])
  assert.deepEqual(reorderByDrop(items, 2, 0), ['c', 'a', 'b'])
  assert.deepEqual(reorderByDrop(items, 1, 1), ['a', 'b', 'c'])
  assert.deepEqual(items, ['a', 'b', 'c'])
  assert.deepEqual(reorderByDrop(null, 0, 1), [])
})
