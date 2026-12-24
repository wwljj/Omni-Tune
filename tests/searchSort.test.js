import test from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import path from 'node:path'
import { ROOT, loadSrcModule, createTempDir } from './helpers.js'

const require = createRequire(import.meta.url)
const { normalizeSearchSort, sortSearchResults } = require(
  path.join(ROOT, 'server/utils/searchSort.js')
)

const cacheDir = createTempDir()
const coverColor = await loadSrcModule('src/utils/coverColor.js', cacheDir)

test('normalizeSearchSort 只接受已知排序', () => {
  assert.equal(normalizeSearchSort('title'), 'title')
  assert.equal(normalizeSearchSort('artist'), 'artist')
  assert.equal(normalizeSearchSort('duration'), 'duration')
  assert.equal(normalizeSearchSort('bogus'), 'default')
  assert.equal(normalizeSearchSort(undefined), 'default')
})

test('sortSearchResults 按歌名/作者/时长排序且不改原数组', () => {
  const input = [
    { title: 'C', artist: 'b', duration: 300 },
    { title: 'A', artist: 'c', duration: 100 },
    { title: 'B', artist: 'a', duration: 200 },
  ]
  const original = input.map((item) => ({ ...item }))
  assert.deepEqual(
    sortSearchResults(input, 'title').map((i) => i.title),
    ['A', 'B', 'C']
  )
  assert.deepEqual(
    sortSearchResults(input, 'artist').map((i) => i.artist),
    ['a', 'b', 'c']
  )
  assert.deepEqual(
    sortSearchResults(input, 'duration').map((i) => i.duration),
    [100, 200, 300]
  )
  assert.deepEqual(
    sortSearchResults(input, 'default').map((i) => i.title),
    ['C', 'A', 'B']
  )
  assert.deepEqual(input, original)
})

test('rgbToHsl / hslToRgb 往返基本一致', () => {
  const red = { r: 255, g: 0, b: 0 }
  const hsl = coverColor.rgbToHsl(red.r, red.g, red.b)
  assert.equal(hsl.h, 0)
  assert.equal(hsl.s, 1)
  const back = coverColor.hslToRgb(hsl.h, hsl.s, hsl.l)
  assert.deepEqual(back, red)
})

test('deriveAccentPalette 产出色值并限制亮度/饱和度', () => {
  const palette = coverColor.deriveAccentPalette({ r: 30, g: 120, b: 200 })
  assert.match(palette.primary, /^#[0-9a-f]{6}$/)
  assert.match(palette.primaryLight, /^#[0-9a-f]{6}$/)
  assert.match(palette.primaryDark, /^#[0-9a-f]{6}$/)
  assert.ok(palette.saturation >= 0.45 && palette.saturation <= 0.85)
  // 灰色输入会被提升到可用饱和度
  const gray = coverColor.deriveAccentPalette({ r: 128, g: 128, b: 128 })
  assert.ok(gray.saturation >= 0.45)
})

test('pickDominantColor 忽略黑白灰并选主色', () => {
  // 两像素：黑色 + 红色
  const pixels = new Uint8ClampedArray([0, 0, 0, 255, 200, 30, 30, 255])
  const dominant = coverColor.pickDominantColor(pixels)
  assert.ok(dominant)
  assert.ok(dominant.r > 150 && dominant.g < 80 && dominant.b < 80)
  // 全灰/全透明时返回 null
  assert.equal(coverColor.pickDominantColor(new Uint8ClampedArray([128, 128, 128, 255])), null)
  assert.equal(coverColor.pickDominantColor(new Uint8ClampedArray([200, 30, 30, 0])), null)
})
