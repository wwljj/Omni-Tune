import test from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import path from 'node:path'
import { ROOT } from './helpers.js'

const require = createRequire(import.meta.url)
const {
  markTranslationLrc,
  mergeTranslationIntoLrc,
  lrcToPlainText,
  normalizeNeteaseSearchResponse,
  normalizeNeteaseLyricResponse,
  normalizeLrclibSearchResponse,
} = require(path.join(ROOT, 'server/utils/lyricsSources.js'))

test('markTranslationLrc 给译文行加上 [译] 标记并保留原时间标签', () => {
  const marked = markTranslationLrc('[00:12.34]你好\n[00:16.00]第二行\n\n')
  assert.equal(marked, '[00:12.34][译]你好\n[00:16.00][译]第二行')
})

test('mergeTranslationIntoLrc 原文 + 译文合并，无译文时返回原文', () => {
  const merged = mergeTranslationIntoLrc('[00:12.34]Hello', '[00:12.34]你好')
  assert.equal(merged, '[00:12.34]Hello\n[00:12.34][译]你好')
  assert.equal(mergeTranslationIntoLrc('[00:12.34]Hello', ''), '[00:12.34]Hello')
  assert.equal(mergeTranslationIntoLrc('', '[00:12.34]你好'), '[00:12.34][译]你好')
})

test('lrcToPlainText 去掉时间标签保留纯文本', () => {
  assert.equal(lrcToPlainText('[00:01.00]第一句\n[00:02.50]第二句'), '第一句\n第二句')
})

test('normalizeNeteaseSearchResponse 归一化网易云搜索结果', () => {
  const payload = {
    result: {
      songs: [
        {
          id: 123,
          name: '晴天',
          artists: [{ name: '周杰伦' }, { name: '某人' }],
          album: { name: '叶惠美' },
          duration: 269000,
        },
      ],
    },
  }
  const list = normalizeNeteaseSearchResponse(payload, { title: 'fallback', artist: 'a' })
  assert.equal(list.length, 1)
  assert.equal(list[0].id, 123)
  assert.equal(list[0].source, 'netease')
  assert.equal(list[0].title, '晴天')
  assert.equal(list[0].artist, '周杰伦 / 某人')
  assert.equal(list[0].album, '叶惠美')
  assert.equal(list[0].duration, 269)
  assert.equal(list[0].hasTranslation, false)
  assert.deepEqual(normalizeNeteaseSearchResponse({}), [])
})

test('normalizeNeteaseLyricResponse 合并译文并标记 hasTranslation', () => {
  const result = normalizeNeteaseLyricResponse({
    lrc: { lyric: '[00:01.00]Hello\n[00:02.00]World' },
    tlyric: { lyric: '[00:01.00]你好\n[00:02.00]世界' },
  })
  assert.equal(result.hasTranslation, true)
  assert.match(result.syncedLyrics, /\[00:01\.00\]\[译\]你好/)
  assert.equal(result.plainLyrics, 'Hello\nWorld')

  const empty = normalizeNeteaseLyricResponse({ lrc: { lyric: '' } })
  assert.deepEqual(empty, { syncedLyrics: '', plainLyrics: '', hasTranslation: false })

  const noTranslation = normalizeNeteaseLyricResponse({ lrc: { lyric: '[00:01.00]Hello' } })
  assert.equal(noTranslation.hasTranslation, false)
  assert.equal(noTranslation.syncedLyrics, '[00:01.00]Hello')
})

test('normalizeLrclibSearchResponse 归一化 LRCLIB 搜索结果且统一带 source', () => {
  const list = normalizeLrclibSearchResponse(
    [
      {
        id: 9,
        trackName: '晴天',
        artistName: '周杰伦',
        albumName: '叶惠美',
        duration: 269,
        plainLyrics: 'p',
        syncedLyrics: 's',
      },
    ],
    { title: 'fallback', artist: 'a' }
  )
  assert.equal(list.length, 1)
  assert.equal(list[0].source, 'lrclib')
  assert.equal(list[0].title, '晴天')
  assert.equal(list[0].duration, 269)
  assert.deepEqual(normalizeLrclibSearchResponse(null), [])
})
