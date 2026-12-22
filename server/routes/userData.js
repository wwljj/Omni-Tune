const express = require('express');
const router = express.Router();
const fs = require('fs').promises;
const path = require('path');
const logger = require('../utils/logger');
const { resolveAuthorizedUserId } = require('../utils/requestUser');
const {
  getRequestBaseUrl,
  normalizeDownloadTasks,
} = require('../utils/publicBaseUrl');

const DATA_DIR = path.join(__dirname, '..', 'user-data');
const SYNC_COLLECTION_KEYS = [
  'playHistory',
  'playlists',
  'favorites',
  'downloads',
  'lyricCaches',
];

const parseTimestamp = (...values) => {
  for (const value of values) {
    if (typeof value === 'number' && Number.isFinite(value)) {
      return value;
    }

    if (typeof value === 'string' && value.trim()) {
      const parsed = Date.parse(value);
      if (!Number.isNaN(parsed)) {
        return parsed;
      }
    }
  }

  return 0;
};

const toIsoTimestamp = (value) => {
  const timestamp = parseTimestamp(value);
  return timestamp ? new Date(timestamp).toISOString() : null;
};

const normalizeDeletionMap = (value) => {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return {};
  }

  return Object.entries(value).reduce((record, [id, deletedAt]) => {
    const normalizedTimestamp = toIsoTimestamp(deletedAt);
    if (normalizedTimestamp) {
      record[String(id)] = normalizedTimestamp;
    }

    return record;
  }, {});
};

const normalizeSyncMeta = (syncMeta = {}) => ({
  deletions: SYNC_COLLECTION_KEYS.reduce((record, key) => {
    record[key] = normalizeDeletionMap(syncMeta?.deletions?.[key]);
    return record;
  }, {}),
  clearedAt: SYNC_COLLECTION_KEYS.reduce((record, key) => {
    record[key] = toIsoTimestamp(syncMeta?.clearedAt?.[key]);
    return record;
  }, {}),
});

const ensureDataDir = async () => {
  try {
    await fs.access(DATA_DIR);
  } catch {
    await fs.mkdir(DATA_DIR, { recursive: true });
  }
};

const getUserDataPath = (userId) => {
  return path.join(DATA_DIR, `${userId}.json`);
};

const loadUserData = async (userId) => {
  try {
    const dataPath = getUserDataPath(userId);
    const data = await fs.readFile(dataPath, 'utf-8');
    const parsed = JSON.parse(data);
    
    // 验证数据格式
      return {
        playHistory: Array.isArray(parsed.playHistory) ? parsed.playHistory : [],
        playlists: Array.isArray(parsed.playlists) ? parsed.playlists : [],
        favorites: Array.isArray(parsed.favorites) ? parsed.favorites : [],
        downloads: Array.isArray(parsed.downloads) ? parsed.downloads : [],
        lyricCaches: Array.isArray(parsed.lyricCaches) ? parsed.lyricCaches : [],
        syncMeta: normalizeSyncMeta(parsed.syncMeta),
        lastSync: parsed.lastSync || null
      };
    } catch {
      return {
        playHistory: [],
        playlists: [],
        favorites: [],
        downloads: [],
        lyricCaches: [],
        syncMeta: normalizeSyncMeta(),
        lastSync: null
      };
    }
};

const validateUserData = (data) => {
  const validated = {
    playHistory: [],
    playlists: [],
    favorites: [],
    downloads: [],
    lyricCaches: [],
    syncMeta: normalizeSyncMeta(data.syncMeta)
  };
  
  // 验证播放历史
  if (Array.isArray(data.playHistory)) {
    validated.playHistory = data.playHistory.filter(item => 
      item && typeof item.id === 'string' && typeof item.title === 'string'
    );
  }
  
  // 验证歌单
  if (Array.isArray(data.playlists)) {
    validated.playlists = data.playlists.filter(item => 
      item && typeof item.id === 'string' && typeof item.name === 'string' && Array.isArray(item.tracks)
    );
  }
  
  // 验证我的最爱
  if (Array.isArray(data.favorites)) {
    validated.favorites = data.favorites.filter(item => 
      item && typeof item.id === 'string' && typeof item.title === 'string'
    );
  }
  
  // 验证下载列表
  if (Array.isArray(data.downloads)) {
    validated.downloads = data.downloads.filter(item => 
      item && typeof item.id === 'string'
    );
  }

  if (Array.isArray(data.lyricCaches)) {
    validated.lyricCaches = data.lyricCaches.filter(item =>
      item &&
      typeof item.id === 'string' &&
      typeof item.title === 'string' &&
      Array.isArray(item.lyrics)
    );
  }
  
  return validated;
};

const saveUserData = async (userId, data) => {
  await ensureDataDir();
  const dataPath = getUserDataPath(userId);
  
  // 验证并清理数据
  const validatedData = validateUserData(data);
  validatedData.lastSync = new Date().toISOString();
  
  await fs.writeFile(dataPath, JSON.stringify(validatedData, null, 2));
};

const normalizeUserData = (data, req) => {
  if (!data || typeof data !== 'object') {
    return data;
  }

  return {
    ...data,
    downloads: normalizeDownloadTasks(data.downloads, getRequestBaseUrl(req))
  };
};

router.get('/sync', async (req, res) => {
  try {
    logger.debug('========== 收到 GET /sync 请求 ==========')
    const userId = resolveAuthorizedUserId(req, res, { requireUserId: true });
    logger.debug('用户ID:', userId)
    
    if (!userId) {
      logger.error('❌ 缺少或无效的用户ID')
      return;
    }
    
    const userData = await loadUserData(userId);
    logger.debug('加载的用户数据:', JSON.stringify(userData, null, 2))
    
    res.json({
      success: true,
      data: normalizeUserData(userData, req)
    });
    logger.debug('========== ✅ 数据已返回 ==========')
  } catch (error) {
    logger.error('========== ❌ 同步数据失败 ==========')
    logger.error('错误:', error)
    res.status(500).json({ error: '同步数据失败' });
  }
});

router.post('/sync', async (req, res) => {
  try {
    logger.debug('========== 收到 POST /sync 请求 ==========')
    const userId = resolveAuthorizedUserId(req, res, { requireUserId: true });
    const {
      playHistory,
      playlists,
      favorites,
      downloads,
      lyricCaches,
      syncMeta,
    } = req.body;
    
    logger.debug('用户ID:', userId)
    logger.debug('接收到的数据:')
    logger.debug('- playHistory:', playHistory ? `${playHistory.length} 条` : '无')
    logger.debug('- playlists:', playlists ? `${playlists.length} 个` : '无')
    logger.debug('- favorites:', favorites ? `${favorites.length} 条` : '无')
    logger.debug('- downloads:', downloads ? `${downloads.length} 条` : '无')
    logger.debug('- lyricCaches:', lyricCaches ? `${lyricCaches.length} 条` : '无')
    
    if (!userId) {
      logger.error('❌ 缺少或无效的用户ID')
      return;
    }
    
    const userData = await loadUserData(userId);
    
    if (playHistory !== undefined) {
      userData.playHistory = playHistory;
    }
    
    if (playlists !== undefined) {
      userData.playlists = playlists;
    }
    
    if (favorites !== undefined) {
      userData.favorites = favorites;
    }
    
    if (downloads !== undefined) {
      userData.downloads = downloads;
    }

    if (lyricCaches !== undefined) {
      userData.lyricCaches = lyricCaches;
    }

    if (syncMeta !== undefined) {
      userData.syncMeta = normalizeSyncMeta(syncMeta);
    }
    
    await saveUserData(userId, userData);
    logger.debug('========== ✅ 数据已保存 ==========')
    
    res.json({
      success: true,
      message: '数据同步成功',
      data: normalizeUserData(userData, req)
    });
  } catch (error) {
    logger.error('========== ❌ 保存数据失败 ==========')
    logger.error('错误:', error)
    res.status(500).json({ error: '保存数据失败' });
  }
});

router.post('/play-history', async (req, res) => {
  try {
    const userId = resolveAuthorizedUserId(req, res, { requireUserId: true });
    const { audio } = req.body;
    
    if (!userId) {
      return;
    }
    
    const userData = await loadUserData(userId);
    
    const existingIndex = userData.playHistory.findIndex(item => item.id === audio.id);
    if (existingIndex !== -1) {
      userData.playHistory.splice(existingIndex, 1);
    }
    
    userData.playHistory.unshift({
      ...audio,
      playedAt: new Date().toISOString()
    });
    
    if (userData.playHistory.length > 100) {
      userData.playHistory = userData.playHistory.slice(0, 100);
    }
    
    await saveUserData(userId, userData);
    
    res.json({
      success: true,
      message: '播放历史已同步',
      data: userData.playHistory
    });
  } catch (error) {
    logger.error('保存播放历史失败:', error);
    res.status(500).json({ error: '保存播放历史失败' });
  }
});

router.post('/playlists', async (req, res) => {
  try {
    const userId = resolveAuthorizedUserId(req, res, { requireUserId: true });
    const { playlists, syncMeta } = req.body;
    
    if (!userId) {
      return;
    }
    
    const userData = await loadUserData(userId);
    userData.playlists = playlists;

    if (syncMeta !== undefined) {
      userData.syncMeta = normalizeSyncMeta(syncMeta);
    }
    
    await saveUserData(userId, userData);
    
    res.json({
      success: true,
      message: '歌单已同步',
      data: userData.playlists
    });
  } catch (error) {
    logger.error('保存歌单失败:', error);
    res.status(500).json({ error: '保存歌单失败' });
  }
});

router.delete('/playlists/:id', async (req, res) => {
  try {
    const userId = resolveAuthorizedUserId(req, res, { requireUserId: true });
    const { id } = req.params;

    if (!userId) {
      return;
    }

    const userData = await loadUserData(userId);
    const deletedAt = new Date().toISOString();

    const playlistId = String(id);
    userData.playlists = userData.playlists.filter(
      (item) => String(item?.id || item?._id || '') !== playlistId
    );
    userData.syncMeta = normalizeSyncMeta(userData.syncMeta);
    userData.syncMeta.deletions.playlists[playlistId] = deletedAt;

    await saveUserData(userId, userData);

    res.json({
      success: true,
      message: '歌单已删除',
      data: normalizeUserData(userData, req)
    });
  } catch (error) {
    logger.error('删除歌单失败:', error);
    res.status(500).json({ error: '删除歌单失败' });
  }
});

router.post('/favorites', async (req, res) => {
  try {
    logger.debug('========== 收到 POST /favorites 请求 ==========')
    const userId = resolveAuthorizedUserId(req, res, { requireUserId: true });
    const { favorites, syncMeta } = req.body;
    
    logger.debug('用户ID:', userId)
    logger.debug('接收到的我的最爱数据:', favorites ? `${favorites.length} 条` : '无')
    
    if (!userId) {
      logger.error('❌ 缺少或无效的用户ID')
      return;
    }
    
    const userData = await loadUserData(userId);
    userData.favorites = favorites;

    if (syncMeta !== undefined) {
      userData.syncMeta = normalizeSyncMeta(syncMeta);
    }
    
    await saveUserData(userId, userData);
    logger.debug('========== ✅ 我的最爱已保存 ==========')
    
    res.json({
      success: true,
      message: '我的最爱已同步',
      data: userData.favorites
    });
  } catch (error) {
    logger.error('========== ❌ 保存我的最爱失败 ==========')
    logger.error('错误:', error)
    res.status(500).json({ error: '保存我的最爱失败' });
  }
});

router.post('/downloads', async (req, res) => {
  try {
    const userId = resolveAuthorizedUserId(req, res, { requireUserId: true });
    const { downloads, syncMeta } = req.body;
    
    if (!userId) {
      return;
    }
    
    const userData = await loadUserData(userId);
    userData.downloads = downloads;

    if (syncMeta !== undefined) {
      userData.syncMeta = normalizeSyncMeta(syncMeta);
    }
    
    await saveUserData(userId, userData);
    
    res.json({
      success: true,
      message: '下载列表已同步',
      data: normalizeDownloadTasks(userData.downloads, getRequestBaseUrl(req))
    });
  } catch (error) {
    logger.error('保存下载列表失败:', error);
    res.status(500).json({ error: '保存下载列表失败' });
  }
});

router.delete('/play-history/:id', async (req, res) => {
  try {
    const userId = resolveAuthorizedUserId(req, res, { requireUserId: true });
    const { id } = req.params;
    
    if (!userId) {
      return;
    }
    
    const userData = await loadUserData(userId);
    userData.playHistory = userData.playHistory.filter(item => item.id !== id);
    
    await saveUserData(userId, userData);
    
    res.json({
      success: true,
      message: '已删除播放历史',
      data: userData.playHistory
    });
  } catch (error) {
    logger.error('删除播放历史失败:', error);
    res.status(500).json({ error: '删除播放历史失败' });
  }
});

router.delete('/play-history', async (req, res) => {
  try {
    const userId = resolveAuthorizedUserId(req, res, { requireUserId: true });
    
    if (!userId) {
      return;
    }
    
    const userData = await loadUserData(userId);
    userData.playHistory = [];
    
    await saveUserData(userId, userData);
    
    res.json({
      success: true,
      message: '已清空播放历史'
    });
  } catch (error) {
    logger.error('清空播放历史失败:', error);
    res.status(500).json({ error: '清空播放历史失败' });
  }
});

router.delete('/favorites/:id', async (req, res) => {
  try {
    logger.debug('========== 收到 DELETE /favorites/:id 请求 ==========')
    const userId = resolveAuthorizedUserId(req, res, { requireUserId: true });
    const { id } = req.params;
    
    logger.debug('用户ID:', userId)
    logger.debug('要删除的音频ID:', id)
    
    if (!userId) {
      logger.error('❌ 缺少或无效的用户ID')
      return;
    }
    
    const userData = await loadUserData(userId);
    const beforeCount = userData.favorites.length
    userData.favorites = userData.favorites.filter(item => item.id !== id);
    const afterCount = userData.favorites.length
    
    await saveUserData(userId, userData);
    logger.debug(`========== ✅ 已删除我的最爱 (${beforeCount} -> ${afterCount}) ==========`)
    
    res.json({
      success: true,
      message: '已从我的最爱中移除',
      data: userData.favorites
    });
  } catch (error) {
    logger.error('========== ❌ 删除我的最爱失败 ==========')
    logger.error('错误:', error)
    res.status(500).json({ error: '删除我的最爱失败' });
  }
});

router.delete('/favorites', async (req, res) => {
  try {
    logger.debug('========== 收到 DELETE /favorites 请求（清空） ==========')
    const userId = resolveAuthorizedUserId(req, res, { requireUserId: true });
    
    logger.debug('用户ID:', userId)
    
    if (!userId) {
      logger.error('❌ 缺少或无效的用户ID')
      return;
    }
    
    const userData = await loadUserData(userId);
    const beforeCount = userData.favorites.length
    userData.favorites = [];
    
    await saveUserData(userId, userData);
    logger.debug(`========== ✅ 已清空我的最爱 (${beforeCount} -> 0) ==========`)
    
    res.json({
      success: true,
      message: '已清空我的最爱'
    });
  } catch (error) {
    logger.error('========== ❌ 清空我的最爱失败 ==========')
    logger.error('错误:', error)
    res.status(500).json({ error: '清空我的最爱失败' });
  }
});

module.exports = router;
