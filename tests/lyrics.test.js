import test from 'node:test'
import assert from 'node:assert/strict'
import { loadSrcModule, createTempDir } from './helpers.js'

const cacheDir = createTempDir()
const lyrics = await loadSrcModule('src/utils/lyrics.js', cacheDir)

test('parseLrcWithTranslation 解析 [译] 双语行并保留时间戳', () => {
  const src = [
    '[00:12.34]Hello world',
    '[00:12.34][译]你好世界',
    '[00:16.00]Second line',
    '[00:16.00]【译】第二行',
  ].join('\n')
  const { lines } = lyrics.parseLrcWithTranslation(src)
  assert.equal(lines.length, 2)
  assert.deepEqual(lines[0], { time: 12340, text: 'Hello world', translation: '你好世界' })
  assert.deepEqual(lines[1], { time: 16000, text: 'Second line', translation: '第二行' })
})

test('parseSyncedLyricsContent 走双语解析', () => {
  const src = '[00:01.00]A\n[00:01.00][translation]甲\n[00:02.00]B'
  const lines = lyrics.parseSyncedLyricsContent(src)
  assert.equal(lines[0].translation, '甲')
  assert.equal(lines[1].translation, undefined)
})

test('译文时间相差 300ms 内可最近邻对齐', () => {
  const src = '[00:10.00]line\n[00:10.20][译]译文'
  const { lines } = lyrics.parseLrcWithTranslation(src)
  assert.equal(lines[0].translation, '译文')
})

test('全是译文标记行时回退为普通歌词', () => {
  const src = '[00:05.00][译]只有译文'
  const { lines } = lyrics.parseLrcWithTranslation(src)
  assert.equal(lines.length, 1)
  assert.equal(lines[0].text, '只有译文')
})

test('buildSyncedLyricsContent 输出含 [译] 行的双语 LRC', () => {
  const text = lyrics.buildSyncedLyricsContent([
    { time: 12340, text: 'Hello world', translation: '你好世界' },
    { time: 16000, text: 'Second line' },
  ])
  assert.equal(
    text,
    ['[00:12.34]Hello world', '[00:12.34][译]你好世界', '[00:16.00]Second line'].join('\n')
  )
  assert.equal(
    lyrics.buildSyncedLyricsContent([{ time: 12340, text: 'x', translation: 'y' }], {
      includeTranslation: false,
    }),
    '[00:12.34]x'
  )
})

test('organizeImportedLrcText 整理后保留译文并可再次解析', () => {
  const src = [
    '[00:12.34]Hello world',
    '[00:12.34][译]你好世界',
    '[00:16.00]Second line',
    '[00:16.00]【译】第二行',
  ].join('\n')
  const result = lyrics.organizeImportedLrcText(src)
  assert.equal(result.lines[0].translation, '你好世界')
  assert.match(result.text, /\[00:12\.34\]\[译\]你好世界/)
  const reparsed = lyrics.parseSyncedLyricsContent(result.text)
  assert.equal(reparsed[0].translation, '你好世界')
  assert.equal(reparsed[1].translation, '第二行')
})

test('normalizeLyricsLines 透传 translation', () => {
  const lines = lyrics.normalizeLyricsLines([
    { time: 1000, text: 'a', translation: '甲' },
    { time: 2000, text: 'b' },
  ])
  assert.equal(lines[0].translation, '甲')
})
