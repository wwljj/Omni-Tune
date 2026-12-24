const axios = require('axios')
const { cleanTrackTitle, normalizeText } = require('../utils/text')
const logger = require('../utils/logger')

const VIDEO_INFO_CACHE_TTL_MS = 10 * 60 * 1000
const AUDIO_URL_CACHE_TTL_MS = 10 * 60 * 1000
const VIDEO_INFO_CACHE_MAX_ENTRIES = 128
const AUDIO_URL_CACHE_MAX_ENTRIES = 256
const FINGERPRINT_TTL_MS = 24 * 60 * 60 * 1000
const FINGERPRINT_TIMEOUT_MS = 8000
// 移动端优先选低码率音轨时，低于该码率的 HE-AAC 视作兜底而非常规选择（>96kbps 标准 AAC 更稳）
const MIN_MOBILE_AUDIO_BANDWIDTH = 96000
const BUVID_CHARS = 'abcdefghijklmnopqrstuvwxyz0123456789'

const generateRandomBuvid3 = () => {
  let result = 'XY'
  for (let i = 0; i < 15; i += 1) {
    result += BUVID_CHARS.charAt(Math.floor(Math.random() * BUVID_CHARS.length))
  }
  return `${result}infoc`
}

const appendCookie = (cookie, extra) => {
  const base = String(cookie || '').trim()
  if (!base) {
    return extra
  }
  return `${base}${base.endsWith(';') ? '' : ';'} ${extra}`
}

const normalizeMediaUrl = (url = '') => {
  if (!url || typeof url !== 'string') {
    return ''
  }

  if (url.startsWith('//')) {
    return `https:${url}`
  }

  if (!/^https?:\/\//i.test(url)) {
    return `https://${url}`
  }

  return url
}

const getDashAudioUrl = (audioItem = {}) => {
  const primaryUrl =
    audioItem.baseUrl || audioItem.base_url || audioItem.url || audioItem.base_url || ''

  if (primaryUrl) {
    return normalizeMediaUrl(primaryUrl)
  }

  const backupUrls = audioItem.backupUrl || audioItem.backup_url || []
  if (Array.isArray(backupUrls) && backupUrls.length > 0) {
    return normalizeMediaUrl(backupUrls[0])
  }

  return ''
}

const getDashAudioMimeType = (audioItem = {}) =>
  String(audioItem.mimeType || audioItem.mime_type || '').toLowerCase()

const getDashAudioCodecs = (audioItem = {}) => String(audioItem.codecs || '').toLowerCase()

const isSafariCompatibleDashAudio = (audioItem = {}) => {
  const mimeType = getDashAudioMimeType(audioItem)
  const codecs = getDashAudioCodecs(audioItem)

  return mimeType.includes('audio/mp4') || codecs.includes('mp4a')
}

const createDashAudioCandidate = (audioItem = {}, options = {}) => {
  const url = getDashAudioUrl(audioItem)
  if (!url) {
    return null
  }

  const mimeType = getDashAudioMimeType(audioItem)
  const codecs = getDashAudioCodecs(audioItem)
  const bandwidth = Number(audioItem.bandwidth || 0)
  const safariCompatible = isSafariCompatibleDashAudio(audioItem)
  const preferAppleCompatibility = options.preferAppleCompatibility === true

  let score = bandwidth

  if (safariCompatible) {
    score += preferAppleCompatibility ? 1_000_000_000 : 1_000_000
  }

  if (mimeType.includes('audio/webm') || codecs.includes('opus')) {
    score -= preferAppleCompatibility ? 1_000_000_000 : 100_000
  }

  if (codecs.includes('flac') || codecs.includes('ec-3') || codecs.includes('ac-3')) {
    score -= preferAppleCompatibility ? 500_000_000 : 50_000
  }

  return {
    item: audioItem,
    url,
    mimeType,
    codecs,
    bandwidth,
    safariCompatible,
    score,
  }
}

const pickPreferredDashAudio = (audioList = [], options = {}) => {
  if (!Array.isArray(audioList) || audioList.length === 0) {
    return null
  }

  const candidates = audioList
    .map((audioItem) => createDashAudioCandidate(audioItem, options))
    .filter(Boolean)

  if (candidates.length === 0) {
    return null
  }

  // 移动端走服务器代理时出口带宽很窄（~550KB/s），选最小可用音轨能把首播下载量
  // 从 6.1MB 降到 ~3MB / ~1.6MB；桌面端保持原有「带宽越大越好」的评分。
  if (options.preferLowBandwidth === true) {
    const compatible = candidates.filter((candidate) => candidate.safariCompatible)
    const pool = compatible.length > 0 ? compatible : candidates
    const acceptable = pool.filter((candidate) => candidate.bandwidth >= MIN_MOBILE_AUDIO_BANDWIDTH)
    const chosenFrom = acceptable.length > 0 ? acceptable : pool
    return chosenFrom.reduce((smallest, current) =>
      current.bandwidth < smallest.bandwidth ? current : smallest
    )
  }

  candidates.sort((left, right) => right.score - left.score)

  return candidates[0] || null
}

const getCacheEntry = (cache, key, ttlMs) => {
  const entry = cache.get(key)
  if (!entry) {
    return null
  }

  if (Date.now() - entry.timestamp > ttlMs) {
    cache.delete(key)
    return null
  }

  return entry.value
}

const setCacheEntry = (cache, key, value, maxEntries) => {
  if (!key || value == null) {
    return
  }

  if (cache.has(key)) {
    cache.delete(key)
  }

  cache.set(key, {
    value,
    timestamp: Date.now(),
  })

  while (cache.size > maxEntries) {
    const oldestKey = cache.keys().next().value
    if (!oldestKey) {
      break
    }

    cache.delete(oldestKey)
  }
}

const getCookieCacheKey = (cookie = '') => {
  const normalizedCookie = String(cookie || '')
  if (!normalizedCookie) {
    return 'anon'
  }

  let hash = 0
  for (let index = 0; index < normalizedCookie.length; index += 1) {
    hash = (hash * 31 + normalizedCookie.charCodeAt(index)) >>> 0
  }

  return `auth:${hash.toString(16)}`
}

class BilibiliProvider {
  constructor() {
    this.baseURL = 'https://api.bilibili.com'
    this.userAgent =
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36'
    this.referer = 'https://www.bilibili.com/'
    this.videoInfoCache = new Map()
    this.audioUrlCache = new Map()
    this.fingerprint = { buvid3: '', buvid4: '', fetchedAt: 0 }
    this.fingerprintPromise = null
    this.anonymousWarned = false
  }

  resolveCookie(cookieOverride) {
    if (typeof cookieOverride === 'string' && cookieOverride.trim()) {
      return cookieOverride.trim()
    }
    return String(process.env.BILIBILI_COOKIE || '').trim()
  }

  async ensureFingerprint() {
    const { buvid3, fetchedAt } = this.fingerprint
    if (buvid3 && Date.now() - fetchedAt < FINGERPRINT_TTL_MS) {
      return this.fingerprint
    }
    if (!this.fingerprintPromise) {
      this.fingerprintPromise = this.fetchFingerprint().finally(() => {
        this.fingerprintPromise = null
      })
    }
    return this.fingerprintPromise
  }

  async fetchFingerprint() {
    try {
      const response = await axios.get(`${this.baseURL}/x/frontend/finger/spi`, {
        headers: {
          'User-Agent': this.userAgent,
          Referer: this.referer,
          Accept: 'application/json, text/plain, */*',
        },
        timeout: FINGERPRINT_TIMEOUT_MS,
      })
      const buvid3 = response.data?.data?.b_3
      const buvid4 = response.data?.data?.b_4 || ''
      if (buvid3) {
        this.fingerprint = { buvid3, buvid4, fetchedAt: Date.now() }
        return this.fingerprint
      }
    } catch (error) {
      logger.warn('获取 B 站设备指纹失败，改用随机 buvid3:', error.message)
    }
    this.fingerprint = { buvid3: generateRandomBuvid3(), buvid4: '', fetchedAt: Date.now() }
    return this.fingerprint
  }

  withFingerprint(cookie) {
    let requestCookie = String(cookie || '').trim()
    if (!requestCookie.includes('buvid3=')) {
      const buvid3 = this.fingerprint.buvid3 || generateRandomBuvid3()
      requestCookie = appendCookie(requestCookie, `buvid3=${buvid3}`)
    }
    return requestCookie
  }

  getHeaders(cookieOverride) {
    const hasUserCookie = typeof cookieOverride === 'string' && cookieOverride.trim().length > 0
    const resolvedCookie = this.withFingerprint(this.resolveCookie(cookieOverride))
    const headers = {
      'User-Agent': this.userAgent,
      Referer: this.referer,
      Origin: 'https://www.bilibili.com',
      Accept: 'application/json, text/plain, */*',
      'Accept-Language': 'zh-CN,zh;q=0.9,en;q=0.8',
      Connection: 'keep-alive',
      'Cache-Control': 'no-cache',
      Pragma: 'no-cache',
      DNT: '1',
      'Upgrade-Insecure-Requests': '1',
    }

    headers['Cookie'] = resolvedCookie
    if (!hasUserCookie && !this.anonymousWarned) {
      this.anonymousWarned = true
      logger.debug('未登录请求：已自动附带 buvid3 设备指纹')
    }

    return headers
  }

  async search(keyword, page = 1, limit = 20, options = {}) {
    try {
      await this.ensureFingerprint()
      const response = await axios.get(`${this.baseURL}/x/web-interface/search/all`, {
        params: { keyword, page, limit },
        headers: this.getHeaders(options.cookie),
      })

      if (!response.data || !response.data.data) {
        logger.error('搜索API返回数据格式错误:', response.data)
        return []
      }

      const resultArray = this.extractSearchResults(response.data.data)
      return resultArray
    } catch (error) {
      logger.error('搜索失败:', error.message)
      return []
    }
  }

  extractSearchResults(data) {
    let resultArray = []

    if (data.result) {
      if (Array.isArray(data.result)) {
        resultArray = data.result
      } else if (data.result.video) {
        if (Array.isArray(data.result.video)) {
          resultArray = data.result.video
        } else if (data.result.video.result && Array.isArray(data.result.video.result)) {
          resultArray = data.result.video.result
        }
      }
    } else if (data.video && Array.isArray(data.video.result)) {
      resultArray = data.video.result
    }

    return this.normalizeResults(resultArray)
  }

  normalizeResults(results) {
    return results.map((item) => {
      const bvid = item.bvid || item.id

      return {
        id: bvid,
        bvid,
        title: cleanTrackTitle(item.title, '未知标题'),
        artist: normalizeText(item.author || item.uploader, '未知作者'),
        duration: item.duration || 0,
        cover: normalizeText(item.pic || item.cover || ''),
        url: `https://www.bilibili.com/video/${bvid}`,
        description: normalizeText(item.description || ''),
      }
    })
  }

  async getVideoInfo(bvid, options = {}) {
    const cacheKey = String(bvid || '')
    const cachedVideoInfo = getCacheEntry(this.videoInfoCache, cacheKey, VIDEO_INFO_CACHE_TTL_MS)
    if (cachedVideoInfo) {
      return cachedVideoInfo
    }

    try {
      await this.ensureFingerprint()
      const response = await axios.get(`${this.baseURL}/x/web-interface/view`, {
        params: { bvid },
        headers: this.getHeaders(options.cookie),
      })

      if (!response.data || !response.data.data) {
        throw new Error('获取视频信息失败')
      }

      const videoInfo = {
        cid: response.data.data.cid,
        aid: response.data.data.aid,
        title: cleanTrackTitle(response.data.data.title, '未知标题'),
        pic: normalizeText(response.data.data.pic),
      }

      setCacheEntry(this.videoInfoCache, cacheKey, videoInfo, VIDEO_INFO_CACHE_MAX_ENTRIES)

      return videoInfo
    } catch (error) {
      logger.error('获取视频信息失败:', error.message)
      throw error
    }
  }

  async getAudioUrl(bvid, cid, fnval = 16, qn = 64, options = {}) {
    logger.debug(`\n🚀 开始获取音频: bvid=${bvid}, cid=${cid}`)
    const resolvedCookie = this.resolveCookie(options.cookie)
    const preferAppleCompatibility = options.preferAppleCompatibility === true
    const preferLowBandwidth = options.mobile === true
    const audioCacheKey = [
      String(bvid || ''),
      String(cid || ''),
      preferAppleCompatibility ? 'ios' : 'default',
      preferLowBandwidth ? 'mobile' : 'full',
      getCookieCacheKey(resolvedCookie),
    ].join('::')
    const cachedAudioUrl = getCacheEntry(this.audioUrlCache, audioCacheKey, AUDIO_URL_CACHE_TTL_MS)
    if (cachedAudioUrl) {
      logger.debug('⚡ 命中音频地址缓存')
      return cachedAudioUrl
    }

    // 1. 未登录请求也要带上 buvid3 设备指纹，否则 B 站会对服务器出口 IP 返回 412
    await this.ensureFingerprint()
    const requestCookie = this.withFingerprint(resolvedCookie)

    try {
      // 2. 使用最新推荐的参数组合
      // fnval: 1024 (Dash) + 16 (High Quality) = 1040?
      // 实际上 B 站目前推荐直接传 16 或 40480 (Dash + HDR/4K 支持)
      // 这里我们尝试最通用的 16 (Dash)
      const currentFnval = 16

      const params = {
        bvid: bvid,
        cid: cid,
        fnval: currentFnval,
        qn: qn, // 64=1080P, 32=720P
        fourk: 1,
        platform: 'pc',
        otype: 'json',
        // 关键：有些接口需要这个来绕过部分限制
        gaia_source: 'main_web',
        web_location: '333.999',
      }

      const headers = this.getHeaders(requestCookie)
      // 额外添加一个 Referer 确保万无一失
      headers['Referer'] = `https://www.bilibili.com/video/${bvid}`

      logger.debug('📡 请求 API:', `${this.baseURL}/x/player/playurl`)

      const response = await axios.get(`${this.baseURL}/x/player/playurl`, {
        params,
        headers,
      })

      const resData = response.data

      // 打印关键调试信息，便于排查 B 站接口返回
      logger.debug('📦 B 站返回状态码 (HTTP):', response.status)
      if (resData.code !== 0) {
        logger.error('❌ B 站业务错误 code:', resData.code)
        logger.error('❌ B 站业务错误 message:', resData.message)
        logger.error('💡 完整返回:', resData)
        return null
      }

      const data = resData.data
      if (!data) {
        logger.error('❌ 返回数据中缺少 data 字段')
        return null
      }

      // 3. 解析 Dash (主流格式)
      if (data.dash && data.dash.audio) {
        const preferredDashAudio = pickPreferredDashAudio(data.dash.audio, {
          preferAppleCompatibility,
          preferLowBandwidth,
        })

        if (preferredDashAudio) {
          logger.debug('🎧 已选择 Dash 音频流:', {
            mimeType: preferredDashAudio.mimeType || 'unknown',
            codecs: preferredDashAudio.codecs || 'unknown',
            bandwidth: preferredDashAudio.bandwidth,
            safariCompatible: preferredDashAudio.safariCompatible,
          })

          logger.debug('✅ 成功提取 Dash 音频链接 (长度:', preferredDashAudio.url.length, ')')
          setCacheEntry(
            this.audioUrlCache,
            audioCacheKey,
            preferredDashAudio.url,
            AUDIO_URL_CACHE_MAX_ENTRIES
          )
          return preferredDashAudio.url
        }
      }

      // 4. 解析 Durl (备用格式)
      if (data.durl && data.durl.length > 0) {
        let url = normalizeMediaUrl(data.durl[0].url)
        logger.debug('✅ 成功提取 Durl 音频链接')
        setCacheEntry(this.audioUrlCache, audioCacheKey, url, AUDIO_URL_CACHE_MAX_ENTRIES)
        return url
      }

      logger.error('❌ 未知错误：API 返回成功但未找到 audio/dash/durl 字段')
      logger.error('💡 完整 Data 内容:', data)
      return null
    } catch (error) {
      logger.error('💥 请求异常:', error.message)
      if (error.response) {
        logger.error('💥 异常响应内容:', error.response.data)
      }
      return null
    }
  }

  async getAudioUrlByAid(aid, cid, fnval = 16, qn = 64, options = {}) {
    try {
      await this.ensureFingerprint()
      const response = await axios.get(`${this.baseURL}/x/player/playurl`, {
        params: { avid: aid, cid, fnval, qn, fourk: 1 },
        headers: this.getHeaders(options.cookie),
      })

      if (!response.data || !response.data.data) {
        return null
      }

      if (response.data.data.result === 'suee') {
        return null
      }

      if (
        response.data.data.durl &&
        Array.isArray(response.data.data.durl) &&
        response.data.data.durl.length > 0
      ) {
        return normalizeMediaUrl(response.data.data.durl[0].url)
      }

      if (
        response.data.data.dash &&
        response.data.data.dash.audio &&
        Array.isArray(response.data.data.dash.audio)
      ) {
        const preferredDashAudio = pickPreferredDashAudio(response.data.data.dash.audio, options)
        if (preferredDashAudio) {
          return preferredDashAudio.url
        }
      }

      return null
    } catch (error) {
      logger.error('获取音频链接失败:', error.message)
      return null
    }
  }
}

const bilibiliProvider = new BilibiliProvider()
bilibiliProvider.BilibiliProvider = BilibiliProvider
module.exports = bilibiliProvider
