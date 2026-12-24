import test from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import path from 'node:path'
import { ROOT } from './helpers.js'

const require = createRequire(import.meta.url)
const {
  normalizeAudioUrl,
  validateAudioProxyUrl,
  validateImageProxyUrl,
  validateRedirectUrl,
  parseAllowedHostSuffixes,
  isPrivateHostname,
  isAllowedHost,
} = require(path.join(ROOT, 'server/utils/urlGuard.js'))

test('normalizeAudioUrl 补齐协议与协议相对地址', () => {
  assert.equal(normalizeAudioUrl('//upos.hdslb.com/a.m4a'), 'https://upos.hdslb.com/a.m4a')
  assert.equal(normalizeAudioUrl('upos.hdslb.com/a.m4a'), 'https://upos.hdslb.com/a.m4a')
  assert.equal(normalizeAudioUrl('http://a.bilivideo.com/x'), 'http://a.bilivideo.com/x')
  assert.equal(normalizeAudioUrl('   '), '')
})

test('validateAudioProxyUrl 放行 B 站 CDN 域名', () => {
  for (const url of [
    'https://upos-sz-mirrorcoso1.bilivideo.com/a.m4a',
    'https://a.bilivideo.cn/a.m4a',
    'https://a.edge.mountaintoys.cn/a.m4a',
    'https://a.akamaized.net/a.m4a',
  ]) {
    const result = validateAudioProxyUrl(url)
    assert.equal(result.ok, true, url)
    assert.equal(result.url, url)
  }
})

test('validateAudioProxyUrl 拒绝内网、回环与元数据地址', () => {
  for (const url of [
    'http://localhost:3001/api/x',
    'http://127.0.0.1:3001/',
    'http://192.168.1.10/',
    'http://10.0.0.1/',
    'http://169.254.169.254/latest/meta-data/',
    'http://[::1]:3001/',
    'http://metadata.google.internal/',
  ]) {
    const result = validateAudioProxyUrl(url)
    assert.equal(result.ok, false, url)
    assert.equal(result.error, '不支持代理内网地址', url)
  }
})

test('validateAudioProxyUrl 拒绝白名单外域名与协议', () => {
  assert.equal(validateAudioProxyUrl('https://evil.com/a.m4a').ok, false)
  assert.equal(validateAudioProxyUrl('https://bilivideo.com.evil.com/a.m4a').ok, false)
  assert.equal(validateAudioProxyUrl('https://evil-bilivideo.com/a.m4a').ok, false)
  assert.equal(validateAudioProxyUrl('file:///etc/passwd').error, '仅支持 http/https 音频地址')
  assert.equal(validateAudioProxyUrl('').error, '缺少音频地址')
})

test('verify 重定向目标同样走白名单', () => {
  assert.equal(validateRedirectUrl('https://upos.hdslb.com/a.m4a').ok, true)
  assert.equal(validateRedirectUrl('http://127.0.0.1:3001/x').ok, false)
  assert.equal(validateRedirectUrl('https://evil.com/x').ok, false)
})

test('validateImageProxyUrl 只允许 hdslb 图片', () => {
  assert.equal(validateImageProxyUrl('https://i0.hdslb.com/bfs/a.jpg').ok, true)
  assert.equal(validateImageProxyUrl('https://evil.com/?hdslb.com').ok, false)
  assert.equal(validateImageProxyUrl('https://i0.hdslb.com.evil.com/a.jpg').ok, false)
  assert.equal(validateImageProxyUrl('').error, '缺少图片地址')
})

test('ALLOWED_AUDIO_HOSTS 可扩展白名单', () => {
  const suffixes = parseAllowedHostSuffixes({ ALLOWED_AUDIO_HOSTS: '.example.com, foo.cn' })
  assert.deepEqual(suffixes, ['example.com', 'foo.cn'])
  assert.equal(isAllowedHost('a.example.com', suffixes), true)
  assert.equal(isAllowedHost('evil.com', suffixes), false)
  assert.equal(isPrivateHostname('127.0.0.1'), true)
  assert.equal(isPrivateHostname('a.bilivideo.com'), false)
})
