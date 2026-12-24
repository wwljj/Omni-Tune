import test from 'node:test'
import assert from 'node:assert/strict'
import { loadSrcModule, createTempDir } from './helpers.js'

const cacheDir = createTempDir()
const failureUtils = await loadSrcModule('src/utils/playbackFailure.js', cacheDir)

test('stripRuntimePlaybackFlags 去掉下划线临时字段且不修改原对象', () => {
  const track = { id: 'bv1', title: '歌曲', _audioCacheRetried: true, _proxyMode: 'buffer' }
  const cleaned = failureUtils.stripRuntimePlaybackFlags(track)
  assert.deepEqual(cleaned, { id: 'bv1', title: '歌曲' })
  assert.equal(track._audioCacheRetried, true)
  assert.equal(failureUtils.stripRuntimePlaybackFlags(null), null)
})

test('createPlaybackFailureRecord 需要有效 id', () => {
  assert.equal(failureUtils.createPlaybackFailureRecord({ title: '无 id' }), null)
  assert.equal(failureUtils.createPlaybackFailureRecord(null), null)

  const record = failureUtils.createPlaybackFailureRecord(
    { id: 42, title: '夜曲', _proxyMode: 'buffer' },
    { message: '网络错误', at: 1000 }
  )
  assert.deepEqual(record, {
    track: { id: 42, title: '夜曲' },
    trackId: '42',
    message: '网络错误',
    at: 1000,
  })
})

test('createPlaybackFailureRecord 默认文案使用曲名', () => {
  const record = failureUtils.createPlaybackFailureRecord({ id: 'bv2', title: '稻香' })
  assert.equal(record.message, '"稻香" 播放失败')
  assert.ok(Number.isFinite(record.at))
})

test('removeFailedTrackId 移除指定曲目 id', () => {
  assert.deepEqual(failureUtils.removeFailedTrackId(['1', '2', '3'], 2), ['1', '3'])
  assert.deepEqual(failureUtils.removeFailedTrackId(['1', '2'], '2'), ['1'])
  assert.deepEqual(failureUtils.removeFailedTrackId(['1'], null), ['1'])
  assert.deepEqual(failureUtils.removeFailedTrackId(null, '1'), [])
})
