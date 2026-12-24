import test from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import path from 'node:path'
import { ROOT } from './helpers.js'

const require = createRequire(import.meta.url)
const { createRateLimitMiddleware, resolveRateLimitRule, resolveClientAddress } = require(
  path.join(ROOT, 'server/utils/rateLimit.js')
)

const createMockRes = () => {
  const headers = {}
  const res = {
    headers,
    statusCode: 200,
    body: null,
    setHeader(key, value) {
      headers[key] = value
    },
    status(code) {
      this.statusCode = code
      return this
    },
    json(payload) {
      this.body = payload
      return this
    },
  }
  return res
}

test('resolveRateLimitRule 按路径匹配规则并跳过非声明方法', () => {
  assert.equal(resolveRateLimitRule('/api/auth/register', 'POST').prefix, '/api/auth')
  assert.equal(resolveRateLimitRule('/api/playback-cache/stream/x', 'GET').prefix, '*')
  assert.equal(
    resolveRateLimitRule('/api/playback-cache/prepare', 'POST').prefix,
    '/api/playback-cache'
  )
  assert.equal(resolveRateLimitRule('/api/other', 'GET').prefix, '*')
})

test('resolveClientAddress 优先 x-forwarded-for 首个地址', () => {
  assert.equal(
    resolveClientAddress({ headers: { 'x-forwarded-for': '1.2.3.4, 5.6.7.8' }, ip: '9.9.9.9' }),
    '1.2.3.4'
  )
  assert.equal(resolveClientAddress({ headers: {}, ip: '127.0.0.1' }), '127.0.0.1')
})

test('限流中间件：超过规则上限返回 429 并带 Retry-After', () => {
  const middleware = createRateLimitMiddleware({
    windowMs: 60 * 1000,
    rules: [{ prefix: '/api/example', max: 2 }],
  })
  const makeReq = () => ({
    path: '/api/example/upload',
    method: 'POST',
    headers: { 'x-forwarded-for': '10.0.0.9' },
    ip: '10.0.0.9',
  })
  const resList = [createMockRes(), createMockRes(), createMockRes()]
  let nextCount = 0
  for (const res of resList) {
    middleware(makeReq(), res, () => {
      nextCount += 1
    })
  }
  assert.equal(nextCount, 2)
  assert.equal(resList[1].headers['X-RateLimit-Remaining'], '0')
  assert.equal(resList[2].statusCode, 429)
  assert.equal(resList[2].body.error, '请求过于频繁，请稍后重试')
  assert.ok(Number(resList[2].headers['Retry-After']) >= 1)
})

test('限流中间件：非 /api 路径直接放行，不同前缀独立计数', () => {
  const middleware = createRateLimitMiddleware({
    windowMs: 60 * 1000,
    rules: [
      { prefix: '/api/search', max: 1 },
      { prefix: '/api/lyrics', max: 5 },
    ],
  })
  const base = { method: 'GET', headers: { 'x-forwarded-for': '8.8.8.8' }, ip: '8.8.8.8' }
  const res = createMockRes()
  let nextCount = 0
  middleware({ ...base, path: '/assets/index.js' }, res, () => {
    nextCount += 1
  })
  middleware({ ...base, path: '/api/search' }, res, () => {
    nextCount += 1
  })
  middleware({ ...base, path: '/api/lyrics' }, res, () => {
    nextCount += 1
  })
  assert.equal(nextCount, 3)
  assert.equal(res.statusCode, 200)
})
