import test from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import path from 'node:path'
import { ROOT } from './helpers.js'

const require = createRequire(import.meta.url)
const { parseLrc, stripTranslationMarker } = require(path.join(ROOT, 'server/utils/lrcParser.js'))

test('parseLrc 解析 [译] / 【译】 行并对齐到原文', () => {
  const src = [
    '[00:12.34]Hello world',
    '[00:12.34][译]你好世界',
    '[00:16.00]Second line',
    '[00:16.00]【译】第二行',
  ].join('\n')
  assert.deepEqual(parseLrc(src), [
    { time: 12340, text: 'Hello world', translation: '你好世界' },
    { time: 16000, text: 'Second line', translation: '第二行' },
  ])
})

test('parseLrc 处理多时间戳行与无译文行', () => {
  const src = '[00:01.00][00:03.00]repeat\n[00:02.00]plain'
  const lines = parseLrc(src)
  assert.deepEqual(
    lines.map((l) => l.time),
    [1000, 2000, 3000]
  )
  assert.equal(lines[0].translation, undefined)
})

test('parseLrc 空输入返回空数组', () => {
  assert.deepEqual(parseLrc(''), [])
  assert.deepEqual(parseLrc(null), [])
})

test('只有译文时回退为普通行', () => {
  const lines = parseLrc('[00:05.00][译]只有译文')
  assert.deepEqual(lines, [{ time: 5000, text: '只有译文' }])
})

test('stripTranslationMarker 去掉常见译文标记', () => {
  assert.equal(stripTranslationMarker('[译]译文'), '译文')
  assert.equal(stripTranslationMarker('【翻译】译文'), '译文')
  assert.equal(stripTranslationMarker(' 译文 '), '译文')
})
