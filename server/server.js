const path = require('path')
require('dotenv').config({ path: path.join(__dirname, '.env') })
const express = require('express')
const cors = require('cors')
const compression = require('compression')
const searchRoutes = require('./routes/search')
const audioRoutes = require('./routes/audio')
const cookieRoutes = require('./routes/cookie')
const bilibiliAuthRoutes = require('./routes/bilibiliAuth')
const authRoutes = require('./routes/auth')
const downloadRoutes = require('./routes/download')
const lyricsRoutes = require('./routes/lyrics')
const userDataRoutes = require('./routes/userData')
const cloudMusicRoutes = require('./routes/cloudMusic')
const playbackCacheRoutes = require('./routes/playbackCache')
const logger = require('./utils/logger')
const { attachSessionState } = require('./utils/sessionState')
const { createCorsOrigin, isAllowedOrigin } = require('./utils/corsPolicy')
const { createRateLimitMiddleware } = require('./utils/rateLimit')

const app = express()
const PORT = process.env.PORT || 3001
const FRONTEND_ASSETS_CACHE_MS = 365 * 24 * 60 * 60 * 1000
const JSON_BODY_LIMIT = process.env.JSON_BODY_LIMIT || '2mb'
const URLENCODED_BODY_LIMIT = process.env.URLENCODED_BODY_LIMIT || '512kb'
const AUDIO_REQUEST_PATHS = [
  '/downloads/',
  '/api/proxy/audio',
  '/api/cloud-music/stream/',
  '/api/download/stream/',
  '/api/playback-cache/stream/',
]

const isAudioRequestPath = (requestPath = '') =>
  AUDIO_REQUEST_PATHS.some((prefix) => requestPath.startsWith(prefix))

// Trust nginx/baota reverse proxy headers so generated URLs keep the external https domain.
app.set('trust proxy', true)

app.use(
  cors({
    origin: createCorsOrigin(),
    methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'Range'],
    exposedHeaders: ['Content-Range', 'Accept-Ranges', 'Content-Length'],
    credentials: true,
  })
)

app.use(express.json({ limit: JSON_BODY_LIMIT }))
app.use(express.urlencoded({ extended: true, limit: URLENCODED_BODY_LIMIT }))
app.use(
  compression({
    threshold: 1024,
    filter(req, res) {
      if (isAudioRequestPath(req.path || req.originalUrl || '')) {
        return false
      }

      return compression.filter(req, res)
    },
  })
)
app.use(attachSessionState)
app.use(createRateLimitMiddleware({ logger }))

app.use((req, res, next) => {
  const requestOrigin = req.headers.origin
  if (requestOrigin) {
    if (isAllowedOrigin(requestOrigin)) {
      res.header('Access-Control-Allow-Origin', requestOrigin)
      res.header('Access-Control-Allow-Credentials', 'true')
    }
    res.header('Vary', 'Origin')
  } else {
    res.header('Access-Control-Allow-Origin', '*')
  }
  res.header('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS')
  res.header('Access-Control-Allow-Headers', 'Content-Type, Authorization, Range')
  res.header('Access-Control-Expose-Headers', 'Content-Range, Accept-Ranges, Content-Length')

  if (req.method === 'OPTIONS') {
    return res.sendStatus(200)
  }

  next()
})

const DOWNLOAD_DIR = path.join(__dirname, 'downloads')
const FRONTEND_DIR = path.join(__dirname, '../dist')
app.use(
  '/downloads',
  express.static(DOWNLOAD_DIR, {
    setHeaders(res, filePath) {
      if (/\.(mp3|aac|m4a|mp4|wav|flac|ogg|oga|opus|webm|m4s)$/i.test(filePath)) {
        res.setHeader('Cache-Control', 'public, max-age=3600, no-transform')
        res.setHeader('Accept-Ranges', 'bytes')
        res.setHeader('Content-Disposition', 'inline')
        res.setHeader('X-Accel-Buffering', 'no')
        res.setHeader('X-Content-Type-Options', 'nosniff')
        res.setHeader('Access-Control-Allow-Origin', '*')
        res.setHeader('Access-Control-Allow-Methods', 'GET, HEAD, OPTIONS')
        res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Range')
        res.setHeader(
          'Access-Control-Expose-Headers',
          'Content-Range, Accept-Ranges, Content-Length'
        )
        res.setHeader('Vary', 'Origin, Range')
      }
    },
  })
)
app.use(
  '/assets',
  express.static(path.join(FRONTEND_DIR, 'assets'), {
    immutable: true,
    maxAge: FRONTEND_ASSETS_CACHE_MS,
  })
)
app.get('/runtime-config.js', (req, res) => {
  res.setHeader('Cache-Control', 'no-store')
  res.sendFile(path.join(FRONTEND_DIR, 'runtime-config.js'))
})
app.use(
  express.static(FRONTEND_DIR, {
    setHeaders(res, filePath) {
      if (filePath.endsWith('.html')) {
        res.setHeader('Cache-Control', 'public, max-age=0, must-revalidate')
      }
    },
  })
)

app.use('/api/search', searchRoutes)
app.use('/api/audio', audioRoutes)
app.use('/api/cookie', cookieRoutes)
app.use('/api/proxy', require('./routes/proxy'))
app.use('/api/bilibili', bilibiliAuthRoutes)
app.use('/api/auth', authRoutes)
app.use('/api/download', downloadRoutes)
app.use('/api/lyrics', lyricsRoutes)
app.use('/api/user-data', userDataRoutes)
app.use('/api/cloud-music', cloudMusicRoutes)
app.use('/api/playback-cache', playbackCacheRoutes)

app.get('/health', (req, res) => {
  res.json({ status: 'ok', message: 'B站音频播放器后端服务运行中' })
})

// 未匹配的 API 请求统一返回 JSON 404，避免落到前端 index.html
app.use('/api', (req, res) => {
  res.status(404).json({
    success: false,
    error: '接口不存在',
    path: req.originalUrl,
  })
})

// 处理前端路由，所有非API请求都返回index.html
app.get('*', (req, res) => {
  res.setHeader('Cache-Control', 'public, max-age=0, must-revalidate')
  res.sendFile(path.join(FRONTEND_DIR, 'index.html'))
})

// 统一错误处理：请求体过大/JSON 格式错误/其它未捕获异常
app.use((err, req, res, next) => {
  if (res.headersSent) {
    return next(err)
  }

  const isApiRequest = (req.path || '').startsWith('/api')
  const wantsJson = isApiRequest || (req.headers.accept || '').includes('application/json')

  if (err && (err.type === 'entity.too.large' || err.code === 'LIMIT_FILE_SIZE')) {
    logger.warn(`请求体过大: ${req.method} ${req.originalUrl}`)
    const status = 413
    if (wantsJson) {
      return res.status(status).json({ success: false, error: '请求体过大' })
    }
    return res.status(status).type('text/plain').send('请求体过大')
  }

  if (err && err.type === 'entity.parse.failed') {
    const status = 400
    if (wantsJson) {
      return res.status(status).json({ success: false, error: '请求体格式错误' })
    }
    return res.status(status).type('text/plain').send('请求体格式错误')
  }

  const status = Number(err?.status || err?.statusCode) || 500
  if (status >= 500) {
    logger.error(`请求处理失败: ${req.method} ${req.originalUrl} ->`, err?.stack || err)
  }

  const message = status >= 500 ? '服务器内部错误' : err?.message || '请求处理失败'
  if (wantsJson) {
    return res.status(status).json({ success: false, error: message })
  }
  return res.status(status).type('text/plain').send(message)
})

const server = app.listen(PORT, '0.0.0.0', () => {
  logger.info(`后端服务器运行在 http://localhost:${PORT}`)
  logger.info(`局域网访问地址: http://0.0.0.0:${PORT}`)
})

server.on('error', (error) => {
  if (error.code === 'EADDRINUSE') {
    logger.error(`端口 ${PORT} 已被占用，请先关闭占用进程或修改 PORT 环境变量后重试`)
    process.exit(1)
  }

  logger.error('后端启动失败:', error.message)
  process.exit(1)
})

// 优雅停机：停止接收新连接，给正在进行的请求/缓存任务留时间，超时后强制退出
let shutdownStarted = false
const SHUTDOWN_GRACE_MS = Number(process.env.SHUTDOWN_GRACE_MS) || 8000
const shutdown = (signal) => {
  if (shutdownStarted) {
    return
  }
  shutdownStarted = true
  logger.info(`收到 ${signal}，准备优雅停机…`)
  const forceTimer = setTimeout(() => {
    logger.warn('等待超时，强制退出')
    process.exit(0)
  }, SHUTDOWN_GRACE_MS)
  forceTimer.unref?.()
  server.close(() => {
    clearTimeout(forceTimer)
    logger.info('服务器已安全关闭')
    process.exit(0)
  })
}

process.on('SIGTERM', () => shutdown('SIGTERM'))
process.on('SIGINT', () => shutdown('SIGINT'))
