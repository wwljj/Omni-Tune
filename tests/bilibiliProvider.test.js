import test from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import path from 'node:path'
import { ROOT } from './helpers.js'

const require = createRequire(import.meta.url)
const providerModulePath = path.join(ROOT, 'server/providers/bilibili.js')
const providerRequire = createRequire(providerModulePath)
const axios = providerRequire('axios')
const providerModule = providerRequire(providerModulePath)
const { BilibiliProvider } = providerModule

const withStubbedAxios = async (handler, fn) => {
  const originalGet = axios.get
  axios.get = async (url, config = {}) => handler(url, config)
  try {
    return await fn()
  } finally {
    axios.get = originalGet
  }
}

const spiResponse = {
  data: { code: 0, data: { b_3: 'SPI-BUVID3-INFOC', b_4: 'SPI-BUVID4' } },
}

test('匿名请求也会自动带上 buvid3 设备指纹（避免 B 站 412）', async () => {
  const provider = new BilibiliProvider()
  const calls = []
  await withStubbedAxios(
    async (url, config) => {
      calls.push({ url, config })
      if (url.includes('/x/frontend/finger/spi')) {
        return spiResponse
      }
      return { data: { code: 0, data: { cid: 1, aid: 2, title: 't', pic: '' } } }
    },
    async () => {
      const previousCookie = process.env.BILIBILI_COOKIE
      delete process.env.BILIBILI_COOKIE
      try {
        await provider.getVideoInfo('BV1xx')
      } finally {
        if (previousCookie !== undefined) {
          process.env.BILIBILI_COOKIE = previousCookie
        }
      }
    }
  )

  const viewCall = calls.find((item) => item.url.includes('/x/web-interface/view'))
  assert.ok(viewCall, '应请求 view 接口')
  assert.match(viewCall.config.headers.Cookie, /buvid3=SPI-BUVID3-INFOC/)
  const spiCall = calls.find((item) => item.url.includes('/x/frontend/finger/spi'))
  assert.ok(spiCall, '应先获取一次设备指纹')
})

test('设备指纹只请求一次并在后续请求复用', async () => {
  const provider = new BilibiliProvider()
  let spiCount = 0
  await withStubbedAxios(
    async (url) => {
      if (url.includes('/x/frontend/finger/spi')) {
        spiCount += 1
        return spiResponse
      }
      return { data: { code: 0, data: { cid: 1, aid: 2, title: 't', pic: '' } } }
    },
    async () => {
      const previousCookie = process.env.BILIBILI_COOKIE
      delete process.env.BILIBILI_COOKIE
      try {
        await provider.getVideoInfo('BV1a')
        await provider.getVideoInfo('BV1b')
      } finally {
        if (previousCookie !== undefined) {
          process.env.BILIBILI_COOKIE = previousCookie
        }
      }
    }
  )
  assert.equal(spiCount, 1)
})

test('用户 Cookie 缺少 buvid3 时自动补齐，已有时保持原样', async () => {
  const provider = new BilibiliProvider()
  provider.fingerprint = { buvid3: 'FP-BUVID3', buvid4: '', fetchedAt: Date.now() }

  const withoutBuvid = provider.getHeaders('SESSDATA=abc; DedeUserID=1')
  assert.match(withoutBuvid.Cookie, /SESSDATA=abc/)
  assert.match(withoutBuvid.Cookie, /buvid3=FP-BUVID3/)

  const withBuvid = provider.getHeaders('SESSDATA=abc; buvid3=USER-BUVID3')
  assert.equal(withBuvid.Cookie, 'SESSDATA=abc; buvid3=USER-BUVID3')
})

test('没有会话 Cookie 时回退使用 BILIBILI_COOKIE 环境变量', () => {
  const provider = new BilibiliProvider()
  provider.fingerprint = { buvid3: 'FP-BUVID3', buvid4: '', fetchedAt: Date.now() }
  const previousCookie = process.env.BILIBILI_COOKIE
  process.env.BILIBILI_COOKIE = 'SESSDATA=env-cookie'
  try {
    assert.equal(provider.resolveCookie(''), 'SESSDATA=env-cookie')
    assert.match(provider.getHeaders('').Cookie, /SESSDATA=env-cookie/)
    assert.equal(provider.resolveCookie('SESSDATA=session'), 'SESSDATA=session')
  } finally {
    if (previousCookie === undefined) {
      delete process.env.BILIBILI_COOKIE
    } else {
      process.env.BILIBILI_COOKIE = previousCookie
    }
  }
})

test('设备指纹接口失败时退化为随机 buvid3 格式', async () => {
  const provider = new BilibiliProvider()
  await withStubbedAxios(
    async () => {
      throw new Error('network down')
    },
    async () => {
      const fingerprint = await provider.ensureFingerprint()
      assert.match(fingerprint.buvid3, /^XY[a-z0-9]{15}infoc$/)
    }
  )
})

const dashAudioList = [
  {
    id: 30280,
    bandwidth: 216670,
    codecs: 'mp4a.40.2',
    mimeType: 'audio/mp4',
    baseUrl: 'https://cdn.example.com/30280.m4s',
  },
  {
    id: 30232,
    bandwidth: 110733,
    codecs: 'mp4a.40.2',
    mimeType: 'audio/mp4',
    baseUrl: 'https://cdn.example.com/30232.m4s',
  },
  {
    id: 30216,
    bandwidth: 57574,
    codecs: 'mp4a.40.5',
    mimeType: 'audio/mp4',
    baseUrl: 'https://cdn.example.com/30216.m4s',
  },
]

test('移动端优先选择体积更小但仍可用的 Safari 兼容音轨', async () => {
  const provider = new BilibiliProvider()
  const responses = []
  await withStubbedAxios(
    async (url, config) => {
      if (url.includes('/x/frontend/finger/spi')) {
        return spiResponse
      }
      responses.push(config.params)
      return {
        data: { code: 0, data: { dash: { audio: dashAudioList } } },
      }
    },
    async () => {
      const mobileUrl = await provider.getAudioUrl('BVmobile', 99, 16, 64, { mobile: true })
      const desktopUrl = await provider.getAudioUrl('BVmobile', 99, 16, 64, {})
      assert.match(mobileUrl, /30232\.m4s$/)
      assert.match(desktopUrl, /30280\.m4s$/)
    }
  )
  // 移动端与桌面端缓存键分开，避免互相命中
  assert.equal(responses.length, 2)
})

test('移动端与桌面端音频缓存互相独立', async () => {
  const provider = new BilibiliProvider()
  let playurlCount = 0
  await withStubbedAxios(
    async (url) => {
      if (url.includes('/x/frontend/finger/spi')) {
        return spiResponse
      }
      playurlCount += 1
      return { data: { code: 0, data: { dash: { audio: dashAudioList } } } }
    },
    async () => {
      const first = await provider.getAudioUrl('BVcache', 7, 16, 64, { mobile: true })
      const second = await provider.getAudioUrl('BVcache', 7, 16, 64, { mobile: true })
      assert.equal(first, second)
      assert.equal(playurlCount, 1)
      await provider.getAudioUrl('BVcache', 7, 16, 64, {})
      assert.equal(playurlCount, 2)
    }
  )
})
