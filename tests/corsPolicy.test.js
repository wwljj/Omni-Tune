import test from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import path from 'node:path'
import { ROOT } from './helpers.js'

const require = createRequire(import.meta.url)
const { isAllowedOrigin, parseAllowedOrigins, normalizeOrigin, createCorsOrigin } = require(
  path.join(ROOT, 'server/utils/corsPolicy.js')
)

test('normalizeOrigin 归一化尾部斜杠与路径', () => {
  assert.equal(normalizeOrigin('https://a.jdyun.fun/'), 'https://a.jdyun.fun')
  assert.equal(normalizeOrigin('https://a.jdyun.fun:8443/path?x=1'), 'https://a.jdyun.fun:8443')
  assert.equal(normalizeOrigin(''), '')
})

test('parseAllowedOrigins 解析逗号分隔环境变量', () => {
  const list = parseAllowedOrigins({ ALLOWED_ORIGINS: 'https://a.com/, https://b.com ,, ' })
  assert.deepEqual(list, ['https://a.com', 'https://b.com'])
  assert.deepEqual(parseAllowedOrigins({}), [])
})

test('空 origin 始终放行（同源/非浏览器请求）', () => {
  assert.equal(isAllowedOrigin(undefined, {}), true)
  assert.equal(isAllowedOrigin('', { NODE_ENV: 'production' }), true)
})

test('*.jdyun.fun 域名放行，其它域名拒绝', () => {
  const prod = { NODE_ENV: 'production' }
  assert.equal(isAllowedOrigin('https://music.jdyun.fun', prod), true)
  assert.equal(isAllowedOrigin('http://jdyun.fun', prod), true)
  assert.equal(isAllowedOrigin('https://evil.com', prod), false)
  assert.equal(isAllowedOrigin('https://jdyun.fun.evil.com', prod), false)
  assert.equal(isAllowedOrigin('https://evil-jdyun.fun', prod), false)
})

test('开发环境放行 localhost，生产环境只靠显式列表与 jdyun.fun', () => {
  assert.equal(isAllowedOrigin('http://localhost:5173', {}), true)
  assert.equal(isAllowedOrigin('http://localhost:5173', { NODE_ENV: 'production' }), false)
  assert.equal(
    isAllowedOrigin('http://localhost:5173', {
      NODE_ENV: 'production',
      ALLOWED_ORIGINS: 'http://localhost:5173',
    }),
    true
  )
})

test('createCorsOrigin 对允许的 origin 原样返回，对拒绝的返回 false', () => {
  const env = { NODE_ENV: 'production' }
  let allowed
  let denied
  createCorsOrigin(env)('https://music.jdyun.fun', (err, value) => {
    assert.equal(err, null)
    allowed = value
  })
  createCorsOrigin(env)('https://evil.com', (err, value) => {
    assert.equal(err, null)
    denied = value
  })
  assert.equal(allowed, 'https://music.jdyun.fun')
  assert.equal(denied, false)
})
