import test from 'node:test'
import assert from 'node:assert/strict'
import { loadSrcModule, createTempDir } from './helpers.js'

const cacheDir = createTempDir()
const streamUrl = await loadSrcModule('src/utils/streamUrl.js', cacheDir)
const { isLoopbackUrl, stripLoopbackOrigin, resolveServerStreamUrl } = streamUrl

test('isLoopbackUrl 识别回环地址，不误判公网与相对路径', () => {
  assert.equal(isLoopbackUrl('http://localhost:3001/api/playback-cache/stream/abc'), true)
  assert.equal(isLoopbackUrl('http://127.0.0.1:3001/api/x'), true)
  assert.equal(isLoopbackUrl('https://api.example.com/api/x'), false)
  assert.equal(isLoopbackUrl('/api/playback-cache/stream/abc'), false)
  assert.equal(isLoopbackUrl('blob:http://localhost:5173/abc'), false)
  assert.equal(isLoopbackUrl(''), false)
  assert.equal(isLoopbackUrl(null), false)
})

test('stripLoopbackOrigin 只保留 pathname+search+hash', () => {
  assert.equal(
    stripLoopbackOrigin('http://localhost:3001/api/playback-cache/stream/abc?x=1#t'),
    '/api/playback-cache/stream/abc?x=1#t'
  )
  assert.equal(
    stripLoopbackOrigin('https://api.example.com/api/x'),
    'https://api.example.com/api/x'
  )
})

test('resolveServerStreamUrl 把 localhost 绝对地址还原为同源相对路径', () => {
  assert.equal(
    resolveServerStreamUrl('http://localhost:3001/api/playback-cache/stream/BV1_x', '/api'),
    '/api/playback-cache/stream/BV1_x'
  )
  assert.equal(
    resolveServerStreamUrl('http://127.0.0.1:3001/api/proxy/audio?url=http%3A%2F%2Fa.mp3', '/api'),
    '/api/proxy/audio?url=http%3A%2F%2Fa.mp3'
  )
})

test('resolveServerStreamUrl 保留公网绝对地址、blob/data 与空值', () => {
  assert.equal(
    resolveServerStreamUrl('https://api.example.com/api/playback-cache/stream/x', '/api'),
    'https://api.example.com/api/playback-cache/stream/x'
  )
  assert.equal(resolveServerStreamUrl('blob:https://a.com/1', '/api'), 'blob:https://a.com/1')
  assert.equal(
    resolveServerStreamUrl('data:audio/mp4;base64,AAAA', '/api'),
    'data:audio/mp4;base64,AAAA'
  )
  assert.equal(resolveServerStreamUrl(''), '')
  assert.equal(resolveServerStreamUrl('   '), '')
  assert.equal(resolveServerStreamUrl(null), '')
  assert.equal(resolveServerStreamUrl(undefined), '')
})

test('resolveServerStreamUrl 支持自定义 API_BASE_URL（绝对域名时映射到接口域名）', () => {
  assert.equal(
    resolveServerStreamUrl(
      'http://localhost:3001/api/playback-cache/stream/abc',
      'https://m.jdyun.fun/api'
    ),
    'https://m.jdyun.fun/api/playback-cache/stream/abc'
  )
  assert.equal(resolveServerStreamUrl('http://localhost:3001/other/path', '/api'), '/other/path')
  assert.equal(resolveServerStreamUrl('relative/path', '/api'), 'relative/path')
})
