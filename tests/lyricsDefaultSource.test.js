import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import test from 'node:test'
import { ROOT } from './helpers.js'

const read = (relativePath) => fs.readFileSync(path.join(ROOT, relativePath), 'utf8')

test('歌词搜索默认来源为网易云（前端 API 与弹窗）', () => {
  const api = read('src/api/lyrics.js')
  assert.match(api, /DEFAULT_LYRICS_SOURCE\s*=\s*'netease'/, 'API 默认来源应为 netease')
  assert.match(
    api,
    /searchLyrics\([^)]*source\s*=\s*DEFAULT_LYRICS_SOURCE/,
    '搜索默认参数应为 netease'
  )
  assert.match(
    api,
    /getLyrics\([^)]*source\s*=\s*DEFAULT_LYRICS_SOURCE/,
    '获取默认参数应为 netease'
  )
  // 来源按钮顺序：网易云在左（默认选中）
  const neteaseIndex = api.indexOf("{ value: 'netease'")
  const lrclibIndex = api.indexOf("{ value: 'lrclib'")
  assert.ok(neteaseIndex > -1 && lrclibIndex > -1, '来源列表应包含两项')
  assert.ok(neteaseIndex < lrclibIndex, '网易云应排在 LRCLIB 之前')
})

test('歌词搜索弹窗默认选中网易云', () => {
  const modal = read('src/components/LyricsSearchModal.vue')
  assert.match(modal, /const source = ref\(lyricsApi\.DEFAULT_SOURCE \|\| 'netease'\)/)
  assert.doesNotMatch(modal, /const source = ref\('lrclib'\)/)
})

test('服务端歌词路由未指定来源时默认走网易云', () => {
  const route = read('server/routes/lyrics.js')
  assert.match(route, /const DEFAULT_SOURCE = 'netease'/)
  assert.match(route, /String\(value \|\| DEFAULT_SOURCE\)/)
})
