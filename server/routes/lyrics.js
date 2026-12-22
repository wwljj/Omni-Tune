const express = require('express');
const router = express.Router();
const axios = require('axios');
const logger = require('../utils/logger');

const LRCLIB_API = 'https://lrclib.net/api';
const NETEASE_API = 'https://music.163.com/api';

const lineTimeTagPattern = /\[(\d{1,2}):(\d{1,2})(?:\.(\d{1,3}))?\]/g;
const wordTimeTagPattern = /<(\d{1,2}):(\d{1,2})(?:\.(\d{1,3}))?>/g;

const parseTimestamp = (minutes, seconds, millis = '0') => {
  const parsedMinutes = parseInt(minutes, 10);
  const parsedSeconds = parseInt(seconds, 10);
  const parsedMillis = parseInt(String(millis).padEnd(3, '0'), 10);

  if (
    Number.isNaN(parsedMinutes) ||
    Number.isNaN(parsedSeconds) ||
    Number.isNaN(parsedMillis)
  ) {
    return null;
  }

  return Math.max(0, parsedMinutes * 60 * 1000 + parsedSeconds * 1000 + parsedMillis);
};

const extractTimes = (sourceText, pattern) => {
  if (!sourceText) {
    return [];
  }

  const result = [];
  pattern.lastIndex = 0;
  let match;

  while ((match = pattern.exec(sourceText)) !== null) {
    const parsedTime = parseTimestamp(match[1], match[2], match[3]);
    if (parsedTime != null) {
      result.push(parsedTime);
    }
  }

  return result;
};

const stripTimingTags = (text = '') => {
  return String(text)
    .replace(lineTimeTagPattern, '')
    .replace(wordTimeTagPattern, '')
    .replace(/\s{2,}/g, ' ')
    .trim();
};

const parseLrc = (lrcContent) => {
  if (!lrcContent) return [];

  const lines = String(lrcContent).split('\n');
  const result = [];

  lines.forEach((line) => {
    const text = stripTimingTags(line);
    if (!text) return;

    const lineTimes = extractTimes(line, lineTimeTagPattern);
    const wordTimes = extractTimes(line, wordTimeTagPattern);

    if (lineTimes.length > 0) {
      lineTimes.forEach((time) => {
        result.push({ time, text });
      });
      return;
    }

    if (wordTimes.length > 0) {
      result.push({ time: wordTimes[0], text });
    }
  });

  return result.sort((a, b) => a.time - b.time);
};

router.get('/search', async (req, res) => {
  try {
    const { title, artist } = req.query;
    
    if (!title) {
      return res.json({
        success: false,
        message: '请提供歌曲标题'
      });
    }
    
    logger.debug(`🔍 搜索歌词: ${title} - ${artist || '未知'}`);
    
    const searchQuery = artist ? `${title} ${artist}` : title;
    
    const response = await axios.get(`${LRCLIB_API}/search`, {
      params: {
        q: searchQuery
      },
      timeout: 10000
    });
    
    const results = response.data || [];
    
    const formattedResults = results.map(item => ({
      id: item.id,
      title: item.trackName || title,
      artist: item.artistName || artist || '未知',
      album: item.albumName || '',
      duration: item.duration || 0,
      plainLyrics: item.plainLyrics || '',
      syncedLyrics: item.syncedLyrics || ''
    }));
    
    logger.debug(`✅ 找到 ${formattedResults.length} 个歌词结果`);
    
    res.json({
      success: true,
      data: formattedResults
    });
  } catch (error) {
    logger.error('搜索歌词失败:', error.message);
    res.json({
      success: false,
      message: '搜索歌词失败',
      error: error.message
    });
  }
});

router.get('/get', async (req, res) => {
  try {
    const { id } = req.query;
    
    if (!id) {
      return res.json({
        success: false,
        message: '请提供歌词ID'
      });
    }
    
    logger.debug(`📥 获取歌词: ID=${id}`);
    
    const response = await axios.get(`${LRCLIB_API}/get`, {
      params: { id },
      timeout: 10000
    });
    
    const data = response.data;
    
    const parsedLyrics = parseLrc(data.syncedLyrics || data.plainLyrics);
    
    res.json({
      success: true,
      data: {
        id: data.id,
        title: data.trackName,
        artist: data.artistName,
        album: data.albumName,
        duration: data.duration,
        plainLyrics: data.plainLyrics,
        syncedLyrics: data.syncedLyrics,
        parsedLyrics: parsedLyrics
      }
    });
  } catch (error) {
    logger.error('获取歌词失败:', error.message);
    res.json({
      success: false,
      message: '获取歌词失败',
      error: error.message
    });
  }
});

router.post('/parse', (req, res) => {
  try {
    const { lrcContent } = req.body;
    
    if (!lrcContent) {
      return res.json({
        success: false,
        message: '请提供歌词内容'
      });
    }
    
    const parsedLyrics = parseLrc(lrcContent);
    
    res.json({
      success: true,
      data: parsedLyrics
    });
  } catch (error) {
    logger.error('解析歌词失败:', error.message);
    res.json({
      success: false,
      message: '解析歌词失败',
      error: error.message
    });
  }
});

module.exports = router;
