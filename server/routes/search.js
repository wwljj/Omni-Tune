const express = require('express');
const router = express.Router();
const bilibiliProvider = require('../providers/bilibili');
const logger = require('../utils/logger');
const { getSessionBilibiliCookie } = require('../utils/sessionState');

router.get('/', async (req, res) => {
  try {
    const { keyword, page = 1, limit = 20 } = req.query;

    if (!keyword) {
      return res.status(400).json({ error: '请提供搜索关键词' });
    }

    const results = await bilibiliProvider.search(
      keyword,
      parseInt(page),
      parseInt(limit),
      {
        cookie: getSessionBilibiliCookie(req),
      }
    );
    res.json({
      success: true,
      data: results,
      total: results.length
    });
  } catch (error) {
    logger.error('搜索接口错误:', error);
    res.status(500).json({ error: '搜索失败', message: error.message });
  }
});

module.exports = router;
