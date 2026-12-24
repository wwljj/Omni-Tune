import test from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import fs from 'node:fs'
import path from 'node:path'
import { ROOT } from './helpers.js'

const require = createRequire(import.meta.url)
const playbackCacheModule = require(path.join(ROOT, 'server/routes/playbackCache.js'))
const { hydratePlaybackCacheRecord, buildPlaybackPath } = playbackCacheModule

test('hydratePlaybackCacheRecord：旧绝对路径按 cacheId 重算后复活已完成的缓存', () => {
  const cacheId = `__omnitune_hydrate_test_${Date.now()}`
  const realPlaybackPath = buildPlaybackPath(cacheId)
  fs.mkdirSync(path.dirname(realPlaybackPath), { recursive: true })
  fs.writeFileSync(realPlaybackPath, 'fake-audio')

  try {
    const hydrated = hydratePlaybackCacheRecord({
      id: cacheId,
      cacheId,
      title: '测试歌曲',
      artist: '测试歌手',
      status: 'pending',
      progress: 10,
      playbackPath: '/www/wwwroot/bilibili/Omni-Tune/server/playback-cache/_playback/missing.m4a',
      sourcePath: 'D:\\old\\server\\playback-cache\\_source\\missing.m4s',
      audioUrl: 'https://example.bilivideo.com/a.m4s',
    })

    assert.equal(hydrated.status, 'completed')
    assert.equal(hydrated.progress, 100)
    assert.equal(hydrated.playbackPath, realPlaybackPath)
    assert.equal(hydrated.error, '')
  } finally {
    fs.rmSync(realPlaybackPath, { force: true })
  }
})

test('hydratePlaybackCacheRecord：文件都不存在时保留失败/待处理状态', () => {
  const hydrated = hydratePlaybackCacheRecord({
    id: 'missing_record_xyz',
    cacheId: 'missing_record_xyz',
    title: '不存在',
    status: 'processing',
    progress: 50,
    playbackPath: '/old/path/not-exists.m4a',
    sourcePath: '/old/path/not-exists.m4s',
  })
  assert.equal(hydrated.status, 'failed')
  assert.equal(hydrated.error, '服务重启后缓存任务已中断，请重试')
})
