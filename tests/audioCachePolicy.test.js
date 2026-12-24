import test from 'node:test'
import assert from 'node:assert/strict'
import { createTempDir, loadSrcModule } from './helpers.js'

test('dev 构建拒绝把 IndexedDB 音频缓存当作播放源', async () => {
  const dir = createTempDir()
  const { shouldUseAudioCacheForTrack } = await loadSrcModule('src/utils/audioCachePolicy.js', dir)

  assert.equal(shouldUseAudioCacheForTrack({ id: 'BV1' }), true)
  assert.equal(shouldUseAudioCacheForTrack({ id: 'BV1' }, { isIOS: true }), false)
  assert.equal(
    shouldUseAudioCacheForTrack({ id: 'BV1' }, { sourceUrlOverride: 'https://x' }),
    false
  )
  assert.equal(shouldUseAudioCacheForTrack({ id: 'BV1', isLocal: true }), false)
  assert.equal(shouldUseAudioCacheForTrack({ id: 'BV1', _skipAudioCache: true }), false)
  assert.equal(shouldUseAudioCacheForTrack({ id: 'BV1', _audioCacheRetried: true }), false)
  assert.equal(shouldUseAudioCacheForTrack(null), false)
})
