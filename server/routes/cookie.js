const express = require('express');
const router = express.Router();
const logger = require('../utils/logger');
const { fetchBilibiliUserInfoByCookie } = require('../utils/bilibiliUser');
const {
  clearSessionBilibiliCookie,
  getSessionBilibiliCookie,
  persistSessionState,
  setSessionBilibiliCookie,
} = require('../utils/sessionState');

router.post('/set', async (req, res) => {
  try {
    const { cookie } = req.body;

    if (!cookie) {
      return res.status(400).json({ error: '请提供Cookie' });
    }

    const session = setSessionBilibiliCookie(req, res, cookie);
    session.userInfo = await fetchBilibiliUserInfoByCookie(cookie);
    persistSessionState(req);

    res.json({ success: true, message: 'Cookie设置成功' });
  } catch (error) {
    logger.error('设置Cookie错误:', error);
    res.status(500).json({ error: '设置失败', message: error.message });
  }
});

router.get('/get', (req, res) => {
  try {
    const cookie = getSessionBilibiliCookie(req);
    const hasCookie = !!cookie;

    res.json({
      success: true,
      data: {
        hasCookie,
        message: hasCookie ? '已配置Cookie' : '未配置Cookie'
      }
    });
  } catch (error) {
    logger.error('获取Cookie状态错误:', error);
    res.status(500).json({ error: '获取失败', message: error.message });
  }
});

router.delete('/clear', (req, res) => {
  try {
    clearSessionBilibiliCookie(req, res);

    res.json({ success: true, message: 'Cookie已清除' });
  } catch (error) {
    logger.error('清除Cookie错误:', error);
    res.status(500).json({ error: '清除失败', message: error.message });
  }
});

module.exports = router;
