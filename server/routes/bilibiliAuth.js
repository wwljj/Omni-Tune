const express = require('express');
const router = express.Router();
const axios = require('axios');
const logger = require('../utils/logger');
const { fetchBilibiliUserInfoByCookie } = require('../utils/bilibiliUser');
const {
  clearSessionBilibiliCookie,
  getSessionBilibiliCookie,
  persistSessionState,
  setSessionBilibiliCookie,
} = require('../utils/sessionState');

const oauthKeyMap = new Map();

const getCommonHeaders = (buvid3) => ({
  'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36',
  'Referer': 'https://www.bilibili.com/',
  'Origin': 'https://www.bilibili.com',
  'Accept': 'application/json, text/plain, */*',
  'Accept-Language': 'zh-CN,zh;q=0.9,en;q=0.8',
  'Connection': 'keep-alive',
  'Cache-Control': 'no-cache',
  'Pragma': 'no-cache',
  'DNT': '1',
  'Cookie': `buvid3=${buvid3}; buvid4=${Date.now()}${Math.random().toString(36).substr(2, 8)}; _uuid=${Date.now()}${Math.random().toString(36).substr(2, 8)};`
});

const generateBuvid3 = () => {
  const chars = 'abcdefghijklmnopqrstuvwxyz0123456789';
  let result = 'XY';
  for (let i = 0; i < 15; i++) {
    result += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return result + 'infoc';
};

router.get('/user-info', async (req, res) => {
  try {
    const cookie = getSessionBilibiliCookie(req);
    
    if (!cookie) {
      return res.json({
        success: false,
        isLoggedIn: false,
        message: '未登录'
      });
    }

    const userInfo = await fetchBilibiliUserInfoByCookie(cookie);

    if (userInfo) {
      req.omniTuneSession.userInfo = userInfo;
      persistSessionState(req);
      return res.json({
        success: true,
        isLoggedIn: true,
        data: req.omniTuneSession.userInfo
      });
    } else {
      req.omniTuneSession.userInfo = null;
      persistSessionState(req);
      return res.json({
        success: false,
        isLoggedIn: false,
        message: '登录已过期'
      });
    }
  } catch (error) {
    logger.error('获取用户信息失败:', error.message);
    req.omniTuneSession.userInfo = null;
    persistSessionState(req);
    return res.json({
      success: false,
      isLoggedIn: false,
      message: '获取用户信息失败'
    });
  }
});

router.post('/logout', async (req, res) => {
  try {
    clearSessionBilibiliCookie(req, res);
    res.json({
      success: true,
      message: '已退出登录'
    });
  } catch (error) {
    res.json({
      success: false,
      message: '退出登录失败'
    });
  }
});

router.get('/qrcode', async (req, res) => {
  try {
    const buvid3 = generateBuvid3();
    
    logger.debug('\n========================================');
    logger.debug('📱 开始获取登录二维码');
    logger.debug('生成的 buvid3:', buvid3);
    
    const response = await axios.get('https://passport.bilibili.com/x/passport-login/web/qrcode/generate', {
      params: {
        source: 'main-fe'
      },
      headers: getCommonHeaders(buvid3),
      timeout: 10000
    });

    logger.debug('B站返回:', response.data);

    if (response.data.code !== 0) {
      logger.error('❌ 获取二维码失败:', response.data.message);
      return res.json({
        success: false,
        message: '获取二维码失败',
        error: response.data.message
      });
    }

    const { url, qrcode_key: oauthKey } = response.data.data;
    
    oauthKeyMap.set(oauthKey, {
      buvid3,
      createTime: Date.now()
    });
    
    setTimeout(() => {
      oauthKeyMap.delete(oauthKey);
      logger.debug('🧹 已清理过期的 oauthKey:', oauthKey);
    }, 5 * 60 * 1000);

    logger.debug('✅ 二维码获取成功');
    logger.debug('========================================\n');

    res.json({
      success: true,
      url,
      oauthKey
    });
  } catch (error) {
    logger.error('❌ 获取二维码失败:', error.message);
    res.json({
      success: false,
      message: '获取二维码失败',
      error: error.message
    });
  }
});

router.get('/check-login', async (req, res) => {
  try {
    const { oauthKey } = req.query;

    if (!oauthKey || !oauthKeyMap.has(oauthKey)) {
      return res.json({
        success: false,
        message: '无效的oauthKey或二维码已过期'
      });
    }

    const { buvid3, createTime } = oauthKeyMap.get(oauthKey);
    
    if (Date.now() - createTime > 5 * 60 * 1000) {
      oauthKeyMap.delete(oauthKey);
      return res.json({
        success: false,
        message: '二维码过期'
      });
    }

    const response = await axios.get('https://passport.bilibili.com/x/passport-login/web/qrcode/poll', {
      params: {
        qrcode_key: oauthKey,
        source: 'main-fe'
      },
      headers: getCommonHeaders(buvid3),
      timeout: 10000
    });

    const { data } = response.data;
    
    logger.debug('\n----------------------------------------');
    logger.debug('🔍 检查登录状态');
    logger.debug('状态码:', data?.code);
    logger.debug('消息:', data?.message || response.data.message);
    logger.debug('完整响应:', JSON.stringify(response.data, null, 2));

    if (data) {
      switch (data.code) {
        case 0:
          logger.debug('✅ 登录成功！');
          
          const cookies = data.url ? decodeURIComponent(data.url.match(/DedeUserID=([^;]+)/)?.[1] || '') : '';
          
          if (response.headers['set-cookie']) {
            const setCookieHeaders = response.headers['set-cookie'];
            logger.debug('📝 Set-Cookie 头部:', setCookieHeaders);
            
            const cookies = setCookieHeaders
              .map(cookie => cookie.split(';')[0])
              .join('; ');

            logger.debug('📝 提取到的 Cookie 长度:', cookies.length);
            logger.debug('📝 Cookie 内容预览:', cookies.substring(0, 200) + '...');

            try {
              const session = setSessionBilibiliCookie(req, res, cookies);
              session.userInfo = await fetchBilibiliUserInfoByCookie(cookies);
              persistSessionState(req);
              logger.debug('💾 Cookie 已保存到当前会话');
              
              oauthKeyMap.delete(oauthKey);

              logger.debug('----------------------------------------\n');
              
              return res.json({
                success: true,
                message: '登录成功'
              });
            } catch (writeError) {
              logger.error('❌ 写入Cookie文件失败:', writeError.message);
              return res.json({
                success: false,
                message: '保存Cookie失败',
                error: writeError.message
              });
            }
          } else if (data.url && data.url.includes('DedeUserID=')) {
            logger.debug('📝 从 URL 中提取 Cookie');
            
            try {
              const urlParams = new URLSearchParams(data.url.split('?')[1]);
              const cookieStr = urlParams.get('cookie') || '';
              
              if (cookieStr) {
                const cookies = decodeURIComponent(cookieStr);
                logger.debug('📝 提取到的 Cookie 长度:', cookies.length);
                
                const session = setSessionBilibiliCookie(req, res, cookies);
                session.userInfo = await fetchBilibiliUserInfoByCookie(cookies);
                persistSessionState(req);
                logger.debug('💾 Cookie 已保存到当前会话');
                
                oauthKeyMap.delete(oauthKey);
                
                logger.debug('----------------------------------------\n');
                
                return res.json({
                  success: true,
                  message: '登录成功'
                });
              }
            } catch (parseError) {
              logger.error('❌ 解析 URL Cookie 失败:', parseError.message);
            }
          }
          
          logger.error('❌ 未获取到 Cookie');
          logger.debug('响应头:', JSON.stringify(response.headers, null, 2));
          logger.debug('响应数据:', JSON.stringify(data, null, 2));
          return res.json({
            success: false,
            message: '登录成功但未获取到Cookie'
          });

        case 86038:
          logger.debug('⏰ 二维码已过期');
          oauthKeyMap.delete(oauthKey);
          return res.json({
            success: false,
            message: '二维码过期'
          });

        case 86090:
          logger.debug('📱 请在手机上确认登录');
          return res.json({
            success: false,
            message: '请在手机确认'
          });

        case 86101:
          logger.debug('⏳ 等待扫码...');
          return res.json({
            success: false,
            message: '等待扫码'
          });

        default:
          logger.debug('❓ 未知状态:', data.code, data.message);
          return res.json({
            success: false,
            message: data.message || '未知错误'
          });
      }
    } else {
      logger.error('❌ B站接口返回数据异常');
      return res.json({
        success: false,
        message: 'B站接口返回数据异常'
      });
    }
  } catch (error) {
    logger.error('❌ 检查登录状态失败:', error.message);
    if (error.response) {
      logger.error('响应状态:', error.response.status);
      logger.error('响应数据:', error.response.data);
    }
    return res.json({
      success: false,
      message: '检查登录状态失败',
      error: error.message
    });
  }
});

module.exports = router;
