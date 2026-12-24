import test from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import path from 'node:path'
import { ROOT } from './helpers.js'

const require = createRequire(import.meta.url)
const { createStreamToken, isValidStreamToken } = require(
  path.join(ROOT, 'server/utils/streamToken.js')
)

test('streamToken：同一 secret 与 cacheId 生成稳定 token', () => {
  const a = createStreamToken('secret-1', 'BV1xx_abc')
  const b = createStreamToken('secret-1', 'BV1xx_abc')
  assert.equal(a, b)
  assert.equal(a.length, 32)
})

test('streamToken：不同 cacheId 或不同 secret 得到不同 token', () => {
  assert.notEqual(createStreamToken('s', 'cache-a'), createStreamToken('s', 'cache-b'))
  assert.notEqual(createStreamToken('s1', 'cache-a'), createStreamToken('s2', 'cache-a'))
})

test('streamToken：校验通过有效 token，拒绝错误/空/缺失 token', () => {
  const secret = 'secret-2'
  const token = createStreamToken(secret, 'cache-x')
  assert.equal(isValidStreamToken(secret, 'cache-x', token), true)
  assert.equal(isValidStreamToken(secret, 'cache-y', token), false)
  assert.equal(isValidStreamToken(secret, 'cache-x', 'deadbeef'), false)
  assert.equal(isValidStreamToken(secret, 'cache-x', ''), false)
  assert.equal(isValidStreamToken(secret, 'cache-x', undefined), false)
  assert.equal(isValidStreamToken('', 'cache-x', token), false)
})
