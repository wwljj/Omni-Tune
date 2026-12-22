const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '.env') });
const express = require('express');
const cors = require('cors');
const compression = require('compression');
const searchRoutes = require('./routes/search');
const audioRoutes = require('./routes/audio');
const cookieRoutes = require('./routes/cookie');
const bilibiliAuthRoutes = require('./routes/bilibiliAuth');
const downloadRoutes = require('./routes/download');
const lyricsRoutes = require('./routes/lyrics');
const userDataRoutes = require('./routes/userData');
const karaokeRoutes = require('./routes/karaoke');
const cloudMusicRoutes = require('./routes/cloudMusic');
const playbackCacheRoutes = require('./routes/playbackCache');
const logger = require('./utils/logger');
const { attachSessionState } = require('./utils/sessionState');

const app = express();
const PORT = process.env.PORT || 3001;
const FRONTEND_ASSETS_CACHE_MS = 365 * 24 * 60 * 60 * 1000;
const AUDIO_REQUEST_PATHS = [
  '/downloads/',
  '/api/proxy/audio',
  '/api/cloud-music/stream/',
  '/api/download/stream/',
  '/api/playback-cache/stream/',
];

const isAudioRequestPath = (requestPath = '') =>
  AUDIO_REQUEST_PATHS.some((prefix) => requestPath.startsWith(prefix));

// Trust nginx/baota reverse proxy headers so generated URLs keep the external https domain.
app.set('trust proxy', true);

app.use(cors({
  origin(origin, callback) {
    callback(null, origin || true);
  },
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization', 'Range', 'x-user-id'],
  exposedHeaders: ['Content-Range', 'Accept-Ranges', 'Content-Length'],
  credentials: true
}));

app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));
app.use(
  compression({
    threshold: 1024,
    filter(req, res) {
      if (isAudioRequestPath(req.path || req.originalUrl || '')) {
        return false;
      }

      return compression.filter(req, res);
    },
  })
);
app.use(attachSessionState);

app.use((req, res, next) => {
  const requestOrigin = req.headers.origin;
  if (requestOrigin) {
    res.header('Access-Control-Allow-Origin', requestOrigin);
    res.header('Access-Control-Allow-Credentials', 'true');
    res.header('Vary', 'Origin');
  } else {
    res.header('Access-Control-Allow-Origin', '*');
  }
  res.header('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
  res.header('Access-Control-Allow-Headers', 'Content-Type, Authorization, Range, x-user-id');
  res.header('Access-Control-Expose-Headers', 'Content-Range, Accept-Ranges, Content-Length');
  
  if (req.method === 'OPTIONS') {
    return res.sendStatus(200);
  }
  
  next();
});

const DOWNLOAD_DIR = path.join(__dirname, 'downloads');
const FRONTEND_DIR = path.join(__dirname, '../dist');
app.use(
  '/downloads',
  express.static(DOWNLOAD_DIR, {
    setHeaders(res, filePath) {
      if (/\.(mp3|aac|m4a|mp4|wav|flac|ogg|oga|opus|webm|m4s)$/i.test(filePath)) {
        res.setHeader('Cache-Control', 'public, max-age=3600, no-transform');
        res.setHeader('Accept-Ranges', 'bytes');
        res.setHeader('Content-Disposition', 'inline');
        res.setHeader('X-Accel-Buffering', 'no');
        res.setHeader('X-Content-Type-Options', 'nosniff');
        res.setHeader('Access-Control-Allow-Origin', '*');
        res.setHeader('Access-Control-Allow-Methods', 'GET, HEAD, OPTIONS');
        res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Range');
        res.setHeader(
          'Access-Control-Expose-Headers',
          'Content-Range, Accept-Ranges, Content-Length'
        );
        res.setHeader('Vary', 'Origin, Range');
      }
    },
  })
);
app.use(
  '/assets',
  express.static(path.join(FRONTEND_DIR, 'assets'), {
    immutable: true,
    maxAge: FRONTEND_ASSETS_CACHE_MS
  })
);
app.get('/runtime-config.js', (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  res.sendFile(path.join(FRONTEND_DIR, 'runtime-config.js'));
});
app.use(
  express.static(FRONTEND_DIR, {
    setHeaders(res, filePath) {
      if (filePath.endsWith('.html')) {
        res.setHeader('Cache-Control', 'public, max-age=0, must-revalidate');
      }
    }
  })
);

app.use('/api/search', searchRoutes);
app.use('/api/audio', audioRoutes);
app.use('/api/cookie', cookieRoutes);
app.use('/api/proxy', require('./routes/proxy'));
app.use('/api/bilibili', bilibiliAuthRoutes);
app.use('/api/download', downloadRoutes);
app.use('/api/karaoke', karaokeRoutes);
app.use('/api/lyrics', lyricsRoutes);
app.use('/api/user-data', userDataRoutes);
app.use('/api/cloud-music', cloudMusicRoutes);
app.use('/api/playback-cache', playbackCacheRoutes);

app.get('/health', (req, res) => {
  res.json({ status: 'ok', message: 'B站音频播放器后端服务运行中' });
});

// 处理前端路由，所有非API请求都返回index.html
app.get('*', (req, res) => {
  res.setHeader('Cache-Control', 'public, max-age=0, must-revalidate');
  res.sendFile(path.join(FRONTEND_DIR, 'index.html'));
});

const server = app.listen(PORT, '0.0.0.0', () => {
  logger.info(`后端服务器运行在 http://localhost:${PORT}`);
  logger.info(`局域网访问地址: http://0.0.0.0:${PORT}`);
});

server.on('error', (error) => {
  if (error.code === 'EADDRINUSE') {
    logger.error(`端口 ${PORT} 已被占用，请先关闭占用进程或修改 PORT 环境变量后重试`);
    process.exit(1);
  }

  logger.error('后端启动失败:', error.message);
  process.exit(1);
});
