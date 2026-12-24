import test from 'node:test'
import assert from 'node:assert/strict'
import { createTempDir, loadSrcModule } from './helpers.js'

test('移动端在线曲才走 CDN 直连，桌面/本地/下载/云盘/强制代理都不走', async () => {
  const dir = createTempDir()
  const { shouldUseDirectOnlineSource } = await loadSrcModule(
    'src/utils/onlinePlaybackSource.js',
    dir
  )
  const audio = { id: 'BV1', bvid: 'BV1' }
  const audioUrl = 'https://xy.example.com/a.m4s'

  assert.equal(shouldUseDirectOnlineSource(audio, { audioUrl, isIOS: true }), true)
  assert.equal(shouldUseDirectOnlineSource(audio, { audioUrl, isMobile: true }), true)
  assert.equal(shouldUseDirectOnlineSource(audio, { audioUrl }), false)
  assert.equal(
    shouldUseDirectOnlineSource(audio, { audioUrl, isIOS: true, forceProxyMode: 'stream' }),
    false
  )
  assert.equal(
    shouldUseDirectOnlineSource({ ...audio, isLocal: true }, { audioUrl, isIOS: true }),
    false
  )
  assert.equal(
    shouldUseDirectOnlineSource({ ...audio, isDownloaded: true }, { audioUrl, isIOS: true }),
    false
  )
  assert.equal(
    shouldUseDirectOnlineSource({ ...audio, isCloud: true }, { audioUrl, isIOS: true }),
    false
  )
  assert.equal(
    shouldUseDirectOnlineSource({ ...audio, _skipDirectSource: true }, { audioUrl, isIOS: true }),
    false
  )
  assert.equal(
    shouldUseDirectOnlineSource(
      { ...audio, _directSourceRetried: true },
      { audioUrl, isIOS: true }
    ),
    false
  )
  assert.equal(
    shouldUseDirectOnlineSource(
      { ...audio, _playedFromPlaybackCache: true },
      { audioUrl, isIOS: true }
    ),
    false
  )
  assert.equal(
    shouldUseDirectOnlineSource(audio, { audioUrl: '/api/proxy/audio', isIOS: true }),
    false
  )
  assert.equal(shouldUseDirectOnlineSource(audio, { audioUrl: '', isIOS: true }), false)
  assert.equal(shouldUseDirectOnlineSource(null, { audioUrl, isIOS: true }), false)
})
