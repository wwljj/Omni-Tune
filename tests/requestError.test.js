import test from 'node:test'
import assert from 'node:assert/strict'
import { createTempDir, loadSrcModule } from './helpers.js'

const dir = createTempDir()
const { normalizeRequestError, DEFAULT_REQUEST_TIMEOUT_MS } = await loadSrcModule(
  'src/api/http.js',
  dir
)
const { getErrorMessage } = await loadSrcModule('src/utils/error.js', dir)

test('normalizeRequestError 优先使用服务端返回的错误文案', () => {
  const error = normalizeRequestError({
    response: { status: 500, data: { success: false, error: '服务器内部错误' } },
  })
  assert.equal(error.message, '服务器内部错误')
  assert.equal(error.status, 500)
  assert.equal(error.name, 'RequestError')
})

test('normalizeRequestError 识别超时与网络错误', () => {
  const timeout = normalizeRequestError({ code: 'ECONNABORTED' })
  assert.equal(timeout.isTimeout, true)
  assert.match(timeout.message, /超时/)

  const network = normalizeRequestError({ message: 'Network Error' })
  assert.equal(network.isNetworkError, true)
  assert.match(network.message, /网络异常/)
})

test('normalizeRequestError 对已归一化错误保持幂等', () => {
  const first = normalizeRequestError({
    response: { status: 404, data: { message: '接口不存在' } },
  })
  const second = normalizeRequestError(first)
  assert.equal(second, first)
})

test('getErrorMessage 直接返回已归一化的 RequestError 文案', () => {
  const error = normalizeRequestError({ code: 'ETIMEDOUT' })
  assert.equal(getErrorMessage(error, '兜底'), error.message)
  assert.equal(DEFAULT_REQUEST_TIMEOUT_MS, 15000)
})
