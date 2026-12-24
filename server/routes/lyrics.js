const express = require('express')
const axios = require('axios')
const logger = require('../utils/logger')

const LRCLIB_API = 'https://lrclib.net/api'
const NETEASE_API = 'https://music.163.com/api'
const NETEASE_HEADERS = {
  'User-Agent':
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36',
  Referer: 'https://music.163.com/',
}

const { parseLrc } = require('../utils/lrcParser')
const {
  normalizeNeteaseSearchResponse,
  normalizeNeteaseLyricResponse,
  normalizeLrclibSearchResponse,
} = require('../utils/lyricsSources')
const { rankLyricsResults } = require('../utils/lyricsRanking')

const DEFAULT_TIMEOUTS = {
  neteaseTimeoutMs: Number(process.env.LYRICS_NETEASE_TIMEOUT_MS) || 6000,
  lrclibTimeoutMs: Number(process.env.LYRICS_LRCLIB_TIMEOUT_MS) || 10000,
}
const DEFAULT_NETEASE_LIMIT = 10
const SUPPORTED_SOURCES = ['lrclib', 'netease']

const DEFAULT_SOURCE = 'netease'
const resolveSource = (value) => {
  const source = String(value || DEFAULT_SOURCE).toLowerCase()
  return SUPPORTED_SOURCES.includes(source) ? source : ''
}

const buildLrclibData = (id, data = {}) => ({
  id: data.id ?? id,
  source: 'lrclib',
  title: data.trackName || '',
  artist: data.artistName || '',
  album: data.albumName || '',
  duration: data.duration || 0,
  hasTranslation: false,
  plainLyrics: data.plainLyrics || '',
  syncedLyrics: data.syncedLyrics || '',
  parsedLyrics: parseLrc(data.syncedLyrics || data.plainLyrics),
})

// 工厂：便于测试注入 http 桩与超时设置
const createLyricsRouter = ({
  http = axios,
  timeouts = {},
  neteaseLimit = DEFAULT_NETEASE_LIMIT,
} = {}) => {
  const router = express.Router()
  const neteaseTimeoutMs = Number(timeouts.neteaseTimeoutMs) || DEFAULT_TIMEOUTS.neteaseTimeoutMs
  const lrclibTimeoutMs = Number(timeouts.lrclibTimeoutMs) || DEFAULT_TIMEOUTS.lrclibTimeoutMs

  const searchNetease = async (query, fallback) => {
    const response = await http.get(`${NETEASE_API}/search/get/web`, {
      params: { s: query, type: 1, limit: neteaseLimit },
      headers: NETEASE_HEADERS,
      timeout: neteaseTimeoutMs,
    })
    return normalizeNeteaseSearchResponse(response.data, fallback)
  }

  const searchLrclib = async (query, fallback) => {
    const response = await http.get(`${LRCLIB_API}/search`, {
      params: { q: query },
      timeout: lrclibTimeoutMs,
    })
    return normalizeLrclibSearchResponse(response.data, fallback)
  }

  const fetchLrclibLyrics = async (id) => {
    const response = await http.get(`${LRCLIB_API}/get`, {
      params: { id },
      timeout: lrclibTimeoutMs,
    })
    return buildLrclibData(id, response.data || {})
  }

  const fetchNeteaseLyrics = async (id) => {
    const response = await http.get(`${NETEASE_API}/song/lyric`, {
      params: { id, lv: 1, kv: 1, tv: -1 },
      headers: NETEASE_HEADERS,
      timeout: neteaseTimeoutMs,
    })
    return normalizeNeteaseLyricResponse(response.data)
  }

  // 网易云不可用/无歌词时，用标题+歌手回退到 LRCLIB 搜索并取最相关的一首
  const fallbackLrclibByQuery = async ({ title, artist, duration }) => {
    if (!title) return null
    const searchQuery = artist ? `${title} ${artist}` : title
    const results = await searchLrclib(searchQuery, { title, artist: artist || '' })
    const ranked = rankLyricsResults(results, { title, artist, duration })
    const best = ranked.find((item) => item.syncedLyrics || item.plainLyrics)
    if (!best) return null
    return fetchLrclibLyrics(best.id)
  }

  router.get('/search', async (req, res) => {
    try {
      const { title, artist, source: sourceQuery, duration } = req.query
      const source = resolveSource(sourceQuery)

      if (!title) {
        return res.json({ success: false, message: '请提供歌曲标题' })
      }
      if (!source) {
        return res.json({ success: false, message: '不支持的歌词来源' })
      }

      logger.debug(`🔍 搜索歌词(${source}): ${title} - ${artist || '未知'}`)

      const searchQuery = artist ? `${title} ${artist}` : title
      const fallback = { title, artist: artist || '' }
      let actualSource = source
      let fallbackUsed = false
      let formattedResults = []

      if (source === 'netease') {
        try {
          formattedResults = await searchNetease(searchQuery, fallback)
          if (!formattedResults.length) {
            throw new Error('网易云未返回结果')
          }
        } catch (neteaseError) {
          logger.warn('网易云歌词搜索失败，回退 LRCLIB:', neteaseError.message)
          fallbackUsed = true
          actualSource = 'lrclib'
          formattedResults = await searchLrclib(searchQuery, fallback)
        }
      } else {
        formattedResults = await searchLrclib(searchQuery, fallback)
      }

      const rankedResults = rankLyricsResults(formattedResults, {
        title,
        artist: artist || '',
        duration: Number(duration) || 0,
      })

      logger.debug(`✅ 找到 ${rankedResults.length} 个歌词结果`)

      res.json({
        success: true,
        source: actualSource,
        requestedSource: source,
        fallback: fallbackUsed,
        data: rankedResults,
      })
    } catch (error) {
      logger.error('搜索歌词失败:', error.message)
      res.json({ success: false, message: '搜索歌词失败', error: error.message })
    }
  })

  router.get('/get', async (req, res) => {
    try {
      const { id, source: sourceQuery, title, artist, duration } = req.query
      const source = resolveSource(sourceQuery)

      if (!id) {
        return res.json({ success: false, message: '请提供歌词ID' })
      }
      if (!source) {
        return res.json({ success: false, message: '不支持的歌词来源' })
      }

      logger.debug(`📥 获取歌词(${source}): ID=${id}`)

      if (source === 'netease') {
        let normalized = null
        try {
          normalized = await fetchNeteaseLyrics(id)
        } catch (neteaseError) {
          logger.warn('网易云歌词获取失败，尝试回退 LRCLIB:', neteaseError.message)
        }

        if (normalized && (normalized.syncedLyrics || normalized.plainLyrics)) {
          return res.json({
            success: true,
            source: 'netease',
            data: {
              id,
              source: 'netease',
              title: title || '',
              artist: artist || '',
              album: '',
              duration: Number(duration) || 0,
              hasTranslation: normalized.hasTranslation,
              plainLyrics: normalized.plainLyrics,
              syncedLyrics: normalized.syncedLyrics,
              parsedLyrics: parseLrc(normalized.syncedLyrics || normalized.plainLyrics),
            },
          })
        }

        const fallbackData = await fallbackLrclibByQuery({
          title,
          artist,
          duration: Number(duration) || 0,
        })
        if (fallbackData) {
          return res.json({
            success: true,
            source: 'lrclib',
            requestedSource: 'netease',
            fallback: true,
            data: {
              ...fallbackData,
              parsedLyrics: parseLrc(fallbackData.syncedLyrics || fallbackData.plainLyrics),
            },
          })
        }

        return res.json({ success: false, message: '该歌曲暂无歌词' })
      }

      const data = await fetchLrclibLyrics(id)
      res.json({ success: true, source: 'lrclib', data })
    } catch (error) {
      logger.error('获取歌词失败:', error.message)
      res.json({ success: false, message: '获取歌词失败', error: error.message })
    }
  })

  router.post('/parse', (req, res) => {
    try {
      const { lrcContent } = req.body

      if (!lrcContent) {
        return res.json({
          success: false,
          message: '请提供歌词内容',
        })
      }

      const parsedLyrics = parseLrc(lrcContent)

      res.json({
        success: true,
        data: parsedLyrics,
      })
    } catch (error) {
      logger.error('解析歌词失败:', error.message)
      res.json({
        success: false,
        message: '解析歌词失败',
        error: error.message,
      })
    }
  })

  return router
}

module.exports = createLyricsRouter()
module.exports.createLyricsRouter = createLyricsRouter
