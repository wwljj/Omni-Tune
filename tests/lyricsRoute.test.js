import test from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import http from 'node:http'
import path from 'node:path'
import { ROOT } from './helpers.js'

const require = createRequire(import.meta.url)
const express = require(path.join(ROOT, 'server/node_modules/express'))
const { createLyricsRouter } = require(path.join(ROOT, 'server/routes/lyrics.js'))

const startServer = async (router) => {
  const app = express()
  app.use('/api/lyrics', router)
  const server = http.createServer(app)
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
  const { port } = server.address()
  return {
    base: `http://127.0.0.1:${port}/api/lyrics`,
    close: () => new Promise((resolve) => server.close(resolve)),
  }
}

const getJson = async (url) => {
  const response = await fetch(url)
  return response.json()
}

test('lyrics 路由：网易云接口超时时自动回退 LRCLIB 搜索', async () => {
  const calls = []
  const stubHttp = {
    get: async (url, config) => {
      calls.push({ url, config })
      if (url.includes('music.163.com')) {
        const error = new Error('timeout of 6000ms exceeded')
        error.code = 'ECONNABORTED'
        throw error
      }
      return {
        data: [
          {
            id: 11,
            trackName: '晴天',
            artistName: '周杰伦',
            albumName: '叶惠美',
            duration: 269,
            plainLyrics: '故事的小黄花',
            syncedLyrics: '[00:01.00]故事的小黄花',
          },
        ],
      }
    },
  }
  const router = createLyricsRouter({ http: stubHttp, timeouts: { neteaseTimeoutMs: 10 } })
  const { base, close } = await startServer(router)
  try {
    const payload = await getJson(`${base}/search?title=晴天&artist=周杰伦&source=netease`)
    assert.equal(payload.success, true)
    assert.equal(payload.requestedSource, 'netease')
    assert.equal(payload.source, 'lrclib')
    assert.equal(payload.fallback, true)
    assert.equal(payload.data.length, 1)
    assert.equal(payload.data[0].source, 'lrclib')
    assert.ok(calls.length >= 2)
  } finally {
    await close()
  }
})

test('lyrics 路由：网易云正常时返回网易云结果且按相关性排序', async () => {
  const stubHttp = {
    get: async (url) => {
      if (url.includes('music.163.com')) {
        return {
          data: {
            result: {
              songs: [
                {
                  id: 1,
                  name: '晴天 (Live)',
                  artists: [{ name: '周杰伦' }],
                  album: { name: '演唱会' },
                  duration: 300000,
                },
                {
                  id: 2,
                  name: '晴天',
                  artists: [{ name: '周杰伦' }],
                  album: { name: '叶惠美' },
                  duration: 269000,
                },
              ],
            },
          },
        }
      }
      throw new Error('不应调用 LRCLIB')
    },
  }
  const router = createLyricsRouter({ http: stubHttp })
  const { base, close } = await startServer(router)
  try {
    const payload = await getJson(
      `${base}/search?title=晴天&artist=周杰伦&source=netease&duration=269`
    )
    assert.equal(payload.success, true)
    assert.equal(payload.source, 'netease')
    assert.equal(payload.fallback, false)
    assert.equal(payload.data[0].id, 2)
    assert.equal(payload.data[0].hasTranslation, false)
  } finally {
    await close()
  }
})

test('lyrics 路由：网易云取歌词失败时用标题回退 LRCLIB 并取最相关歌词', async () => {
  const stubHttp = {
    get: async (url, config) => {
      if (url.includes('music.163.com')) {
        throw new Error('socket hang up')
      }
      if (url.endsWith('/search')) {
        return {
          data: [
            {
              id: 5,
              trackName: '稻香 (Live)',
              artistName: '周杰伦',
              duration: 300,
              syncedLyrics: '[00:01.00]live',
            },
            {
              id: 6,
              trackName: '稻香',
              artistName: '周杰伦',
              duration: 224,
              syncedLyrics: '',
              plainLyrics: '',
            },
          ],
        }
      }
      if (url.endsWith('/get')) {
        assert.equal(config.params.id, 5)
        return {
          data: {
            id: 5,
            trackName: '稻香',
            artistName: '周杰伦',
            albumName: '魔杰座',
            duration: 223,
            plainLyrics: '对这个世界如果你有太多的抱怨',
            syncedLyrics: '[00:01.00]对这个世界如果你有太多的抱怨',
          },
        }
      }
      throw new Error(`unexpected url: ${url}`)
    },
  }
  const router = createLyricsRouter({ http: stubHttp })
  const { base, close } = await startServer(router)
  try {
    const payload = await getJson(
      `${base}/get?id=999&source=netease&title=稻香&artist=周杰伦&duration=223`
    )
    assert.equal(payload.success, true)
    assert.equal(payload.source, 'lrclib')
    assert.equal(payload.fallback, true)
    assert.equal(payload.requestedSource, 'netease')
    assert.equal(payload.data.source, 'lrclib')
    assert.ok(payload.data.syncedLyrics.includes('对这个世界'))
    assert.ok(Array.isArray(payload.data.parsedLyrics))
  } finally {
    await close()
  }
})

test('lyrics 路由：网易云取歌词成功时解析译文并返回 hasTranslation', async () => {
  const stubHttp = {
    get: async () => ({
      data: {
        lrc: { lyric: '[00:01.00]Hello world' },
        tlyric: { lyric: '[00:01.00]你好世界' },
      },
    }),
  }
  const router = createLyricsRouter({ http: stubHttp })
  const { base, close } = await startServer(router)
  try {
    const payload = await getJson(`${base}/get?id=7&source=netease`)
    assert.equal(payload.success, true)
    assert.equal(payload.source, 'netease')
    assert.equal(payload.data.hasTranslation, true)
    assert.ok(payload.data.syncedLyrics.includes('[译]你好世界'))
  } finally {
    await close()
  }
})

test('lyrics 路由：不支持的来源与缺少参数返回明确错误', async () => {
  const router = createLyricsRouter({
    http: { get: async () => ({ data: [] }) },
  })
  const { base, close } = await startServer(router)
  try {
    const badSource = await getJson(`${base}/search?title=晴天&source=kugou`)
    assert.equal(badSource.success, false)
    assert.equal(badSource.message, '不支持的歌词来源')
    const missingTitle = await getJson(`${base}/search?source=lrclib`)
    assert.equal(missingTitle.success, false)
    assert.equal(missingTitle.message, '请提供歌曲标题')
    const missingId = await getJson(`${base}/get?source=lrclib`)
    assert.equal(missingId.success, false)
    assert.equal(missingId.message, '请提供歌词ID')
  } finally {
    await close()
  }
})
