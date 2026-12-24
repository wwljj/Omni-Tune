const express = require('express')
const router = express.Router()
const axios = require('axios')
const logger = require('../utils/logger')
const {
  validateAudioProxyUrl,
  validateImageProxyUrl,
  validateRedirectUrl,
} = require('../utils/urlGuard')

const COMMON_HEADERS = {
  Referer: 'https://www.bilibili.com/',
  'User-Agent':
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36',
  Accept: '*/*',
  'Accept-Encoding': 'identity',
  Origin: 'https://www.bilibili.com',
}

const AUDIO_BUFFER_LIMIT = 128 * 1024 * 1024
const STREAM_AUDIO_TIMEOUT_MS = 45000
const BUFFER_AUDIO_TIMEOUT_MS = 120000

const normalizeAudioContentType = (url, contentType) => {
  let normalizedType = contentType || 'audio/mpeg'

  if (url.includes('.m4s') || normalizedType === 'application/octet-stream') {
    normalizedType = 'audio/mp4'
  }

  // B 站 mcdn 常把音频流标成 video/mp4，<audio> 在 iOS Safari 上对这种
  // Content-Type 的 Range 请求行为不稳定，统一改回 audio/mp4。
  if (normalizedType === 'video/mp4') {
    normalizedType = 'audio/mp4'
  }

  return normalizedType
}

const setCommonProxyHeaders = (res) => {
  res.set('Access-Control-Allow-Origin', '*')
  res.set('Access-Control-Allow-Methods', 'GET, HEAD, OPTIONS')
  res.set('Access-Control-Allow-Headers', 'Content-Type, Range')
  res.set('Cache-Control', 'public, max-age=3600, no-transform')
  res.set('Content-Disposition', 'inline')
  res.set('X-Accel-Buffering', 'no')
  res.set('X-Content-Type-Options', 'nosniff')
  res.set('Vary', 'Origin, Range')
}

const setAudioHeaders = (res, headers, fullUrl) => {
  res.set('Content-Type', normalizeAudioContentType(fullUrl, headers['content-type']))
  res.set('Accept-Ranges', 'bytes')
  res.set('Access-Control-Expose-Headers', 'Content-Range, Accept-Ranges, Content-Length')
  setCommonProxyHeaders(res)

  if (headers['content-length']) {
    res.set('Content-Length', headers['content-length'])
  }

  if (headers['content-range']) {
    res.set('Content-Range', headers['content-range'])
  }
}

const setImageHeaders = (res, headers) => {
  res.set('Content-Type', headers['content-type'] || 'image/jpeg')
  res.set('Access-Control-Allow-Origin', '*')
  res.set('Access-Control-Allow-Methods', 'GET, OPTIONS')
  res.set('Access-Control-Allow-Headers', 'Content-Type')
  res.set('Cache-Control', 'public, max-age=86400, stale-while-revalidate=604800')

  if (headers['content-length']) {
    res.set('Content-Length', headers['content-length'])
  }
}

const buildStreamHeaders = (rangeHeader) => {
  const headers = {
    ...COMMON_HEADERS,
  }

  headers['Range'] = rangeHeader || 'bytes=0-'
  return headers
}

const buildBufferHeaders = () => ({
  ...COMMON_HEADERS,
})

const createAxiosStatusValidator = (status) => status >= 200 && status < 400

const resolveRedirectHref = (options = {}) => {
  if (options.href) {
    return options.href
  }
  return `${options.protocol || 'https:'}//${options.host || options.hostname || ''}${options.path || ''}`
}

// 重定向目标也要重新校验，避免用跳转绕过来源白名单
const createRedirectGuard = () => (options) => {
  const target = resolveRedirectHref(options)
  const check = validateRedirectUrl(target)
  if (!check.ok) {
    throw new Error(`重定向地址被拒绝: ${check.error}`)
  }
}

const streamAudio = async (fullUrl, req, res) => {
  const requestHeaders = buildStreamHeaders(req.headers.range)
  logger.debug('stream请求头:', requestHeaders)

  const response = await axios.get(fullUrl, {
    responseType: 'stream',
    headers: requestHeaders,
    timeout: STREAM_AUDIO_TIMEOUT_MS,
    maxRedirects: 5,
    beforeRedirect: createRedirectGuard(),
    validateStatus: createAxiosStatusValidator,
  })

  logger.debug('✅ 音频源响应状态:', response.status)
  logger.debug('响应头:', response.headers)

  setAudioHeaders(res, response.headers, fullUrl)

  if (response.headers['content-range'] || response.status === 206) {
    res.status(206)
    logger.debug('返回206 Partial Content')
  } else {
    res.status(200)
    logger.debug('返回200 OK')
  }

  logger.debug('========================================\n')

  req.on('close', () => {
    if (!res.writableEnded) {
      response.data.destroy()
    }
  })

  response.data.pipe(res)

  response.data.on('error', (err) => {
    logger.error('❌ 音频流传输错误:', err.message)
  })

  response.data.on('end', () => {
    logger.debug('✅ 音频流传输完成')
  })
}

const bufferAudio = async (fullUrl, res) => {
  const requestHeaders = buildBufferHeaders()
  logger.debug('buffer请求头:', requestHeaders)

  const response = await axios.get(fullUrl, {
    responseType: 'arraybuffer',
    headers: requestHeaders,
    timeout: BUFFER_AUDIO_TIMEOUT_MS,
    maxRedirects: 5,
    maxContentLength: AUDIO_BUFFER_LIMIT,
    beforeRedirect: createRedirectGuard(),
    validateStatus: createAxiosStatusValidator,
  })

  logger.debug('✅ 音频文件下载完成，大小:', response.data.byteLength, 'bytes')
  logger.debug('原始Content-Type:', response.headers['content-type'])

  const contentType = normalizeAudioContentType(fullUrl, response.headers['content-type'])
  logger.debug('最终Content-Type:', contentType)

  setCommonProxyHeaders(res)
  res.set('Accept-Ranges', 'bytes')
  res.set('Content-Type', contentType)
  res.set('Content-Length', response.data.byteLength)
  res.status(200)
  logger.debug('返回200 OK (完整文件)')
  logger.debug('========================================\n')

  res.send(Buffer.from(response.data))
}

router.get('/image', async (req, res) => {
  try {
    const { url } = req.query

    logger.debug('接收到的图片URL:', url)

    if (!url) {
      logger.debug('URL为空')
      return res.status(400).json({ error: '请提供图片URL' })
    }

    const imageCheck = validateImageProxyUrl(url)
    if (!imageCheck.ok) {
      logger.debug('URL不是B站图片:', url, imageCheck.error)
      return res.status(400).json({ error: '只支持B站图片代理' })
    }
    const fullUrl = imageCheck.url

    const response = await axios.get(fullUrl, {
      responseType: 'stream',
      headers: COMMON_HEADERS,
      timeout: 15000,
      maxRedirects: 5,
      beforeRedirect: createRedirectGuard(),
      validateStatus: createAxiosStatusValidator,
    })

    setImageHeaders(res, response.headers)

    req.on('close', () => {
      if (!res.writableEnded) {
        response.data.destroy()
      }
    })

    response.data.pipe(res)
  } catch (error) {
    logger.error('图片代理失败:', error.message, 'URL:', req.query.url)
    res.status(500).json({ error: '图片加载失败' })
  }
})

router.get('/audio', async (req, res) => {
  try {
    const { url } = req.query

    logger.debug('\n========================================')
    logger.debug('🎵 音频代理请求')
    logger.debug('接收到的音频URL:', url)
    logger.debug('请求来源:', req.headers['user-agent'])
    logger.debug('Range请求头:', req.headers.range)

    if (!url) {
      logger.debug('❌ URL为空')
      return res.status(400).json({ error: '请提供音频URL' })
    }

    const urlCheck = validateAudioProxyUrl(url)
    if (!urlCheck.ok) {
      logger.warn('拒绝代理音频请求:', urlCheck.error, String(url).slice(0, 200))
      return res.status(400).json({ error: urlCheck.error })
    }
    const fullUrl = urlCheck.url

    logger.debug('代理音频请求到:', fullUrl)

    const isIOS = /iPhone|iPad|iPod/i.test(req.headers['user-agent'] || '')
    const requestedMode = String(req.query.mode || 'auto').toLowerCase()
    const mode =
      requestedMode === 'buffer' ? 'buffer' : requestedMode === 'stream' ? 'stream' : 'auto'
    logger.debug('是否iOS设备:', isIOS)

    logger.debug('请求模式:', mode)

    if (mode === 'buffer') {
      logger.debug('使用buffer模式下载整个文件')
      await bufferAudio(fullUrl, res)
      return
    }

    logger.debug(isIOS ? 'iOS设备：优先使用stream模式' : '非iOS设备：使用stream模式')

    try {
      await streamAudio(fullUrl, req, res)
    } catch (streamError) {
      if (isIOS && mode === 'auto' && !res.headersSent) {
        logger.warn('iOS stream模式失败，回退到buffer模式:', streamError.message)
        await bufferAudio(fullUrl, res)
        return
      }

      throw streamError
    }
  } catch (error) {
    logger.error('\n❌ 音频代理失败')
    logger.error('错误类型:', error.code || 'UNKNOWN')
    logger.error('错误消息:', error.message)

    if (error.response) {
      logger.error('B站响应状态:', error.response.status)
      logger.error('B站响应头:', error.response.headers)
    }

    logger.error('URL:', req.query.url)
    logger.error('========================================\n')

    if (!res.headersSent) {
      res.status(500).json({
        error: '音频加载失败',
        message: error.message,
        code: error.code,
      })
    }
  }
})

module.exports = router
