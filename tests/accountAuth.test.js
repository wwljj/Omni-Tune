// 邮箱 + 密码账号登录路由测试：注册、重复邮箱、密码校验、登录、会话状态、退出。
import test from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import http from 'node:http'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { ROOT } from './helpers.js'

const require = createRequire(import.meta.url)
const express = require(path.join(ROOT, 'server/node_modules/express'))

const storeFile = path.join(os.tmpdir(), `omnitune-accounts-test-${process.pid}-${Date.now()}.json`)
process.env.OMNITUNE_ACCOUNT_STORE_FILE = storeFile
process.env.OMNITUNE_SESSION_STATE_FILE = path.join(
  os.tmpdir(),
  `omnitune-session-test-${process.pid}-${Date.now()}.json`
)

const { attachSessionState } = require(path.join(ROOT, 'server/utils/sessionState.js'))
const authRouter = require(path.join(ROOT, 'server/routes/auth.js'))
const {
  ACCOUNT_STORE_FILE,
  createUser,
  getUserByEmail,
  countUsers,
  resetAccountStoreForTest,
} = require(path.join(ROOT, 'server/utils/accountStore.js'))

const startServer = async () => {
  const app = express()
  app.use(express.json({ limit: '1mb' }))
  app.use(attachSessionState)
  app.use('/api/auth', authRouter)
  const server = http.createServer(app)
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
  const { port } = server.address()
  return {
    base: `http://127.0.0.1:${port}/api/auth`,
    close: () => new Promise((resolve) => server.close(resolve)),
  }
}

const request = async (base, pathname, { method = 'GET', body, cookie } = {}) => {
  const headers = { origin: 'http://127.0.0.1' }
  if (body) {
    headers['content-type'] = 'application/json'
  }
  if (cookie) {
    headers.cookie = cookie
  }
  const response = await fetch(`${base}${pathname}`, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  })
  const setCookie = response.headers.getSetCookie?.() || []
  const sessionCookie = setCookie.map((item) => item.split(';')[0]).join('; ')
  const json = await response.json()
  return { response, json, cookie: sessionCookie }
}

const resetStore = () => {
  if (fs.existsSync(storeFile)) {
    fs.rmSync(storeFile, { force: true })
  }
  resetAccountStoreForTest()
}

test('accountStore：创建用户、邮箱去重与密码校验', () => {
  resetStore()
  const created = createUser({
    username: '小明',
    email: 'Test@Example.com',
    password: 'password123',
  })
  assert.equal(created.ok, true)
  assert.equal(created.user.email, 'test@example.com')
  assert.equal(created.user.username, '小明')
  assert.equal(countUsers(), 1)
  assert.equal(getUserByEmail('test@example.com').uid, created.user.uid)

  const duplicate = createUser({ email: 'test@example.com', password: 'password123' })
  assert.equal(duplicate.ok, false)
  assert.match(duplicate.error, /该邮箱已注册/)

  const shortPassword = createUser({ email: 'other@example.com', password: '123' })
  assert.equal(shortPassword.ok, false)
  assert.match(shortPassword.error, /密码至少 8 位/)

  const badEmail = createUser({ email: 'not-an-email', password: 'password123' })
  assert.equal(badEmail.ok, false)
  assert.match(badEmail.error, /请输入有效的邮箱地址/)
})

test('auth 路由：注册成功后自动登录，登录后可读 /me，退出后 /me 为未登录', async () => {
  resetStore()
  const server = await startServer()
  try {
    const before = await request(server.base, '/me')
    assert.equal(before.json.isLoggedIn, false)

    const register = await request(server.base, '/register', {
      method: 'POST',
      body: { username: '小鱼', email: 'fish@example.com', password: 'password123' },
    })
    assert.equal(register.response.status, 200)
    assert.equal(register.json.success, true)
    assert.equal(register.json.isLoggedIn, true)
    assert.equal(register.json.data.email, 'fish@example.com')
    assert.equal(register.json.data.accountType, 'account')
    assert.ok(register.cookie.includes('omni_tune_sid='))

    const me = await request(server.base, '/me', { cookie: register.cookie })
    assert.equal(me.json.isLoggedIn, true)
    assert.equal(me.json.data.username, '小鱼')

    const logout = await request(server.base, '/logout', {
      method: 'POST',
      cookie: register.cookie,
    })
    assert.equal(logout.json.success, true)
    const afterLogout = await request(server.base, '/me', { cookie: register.cookie })
    assert.equal(afterLogout.json.isLoggedIn, false)
  } finally {
    await server.close()
  }
})

test('auth 路由：重复邮箱注册 400，密码错误登录 401', async () => {
  resetStore()
  const server = await startServer()
  try {
    const first = await request(server.base, '/register', {
      method: 'POST',
      body: { email: 'dup@example.com', password: 'password123' },
    })
    assert.equal(first.response.status, 200)

    const duplicate = await request(server.base, '/register', {
      method: 'POST',
      body: { email: 'dup@example.com', password: 'password456' },
    })
    assert.equal(duplicate.response.status, 400)
    assert.equal(duplicate.json.success, false)
    assert.match(duplicate.json.message, /该邮箱已注册/)

    const wrongPassword = await request(server.base, '/login', {
      method: 'POST',
      body: { email: 'dup@example.com', password: 'wrong-password' },
    })
    assert.equal(wrongPassword.response.status, 401)
    assert.equal(wrongPassword.json.success, false)
    assert.match(wrongPassword.json.message, /邮箱或密码错误/)

    const rightPassword = await request(server.base, '/login', {
      method: 'POST',
      body: { email: 'dup@example.com', password: 'password123' },
    })
    assert.equal(rightPassword.response.status, 200)
    assert.equal(rightPassword.json.isLoggedIn, true)
    assert.equal(rightPassword.json.data.email, 'dup@example.com')

    const unknown = await request(server.base, '/login', {
      method: 'POST',
      body: { email: 'nobody@example.com', password: 'password123' },
    })
    assert.equal(unknown.response.status, 401)
  } finally {
    await server.close()
  }
})

test('auth 路由：密码过短注册返回 400', async () => {
  resetStore()
  const server = await startServer()
  try {
    const result = await request(server.base, '/register', {
      method: 'POST',
      body: { email: 'short@example.com', password: '123' },
    })
    assert.equal(result.response.status, 400)
    assert.match(result.json.message, /密码至少 8 位/)
    assert.equal(countUsers(), 0)
  } finally {
    await server.close()
  }
})

test.after(() => {
  for (const file of [storeFile, ACCOUNT_STORE_FILE, process.env.OMNITUNE_SESSION_STATE_FILE]) {
    if (file && fs.existsSync(file)) {
      fs.rmSync(file, { force: true })
    }
  }
})
