const express = require('express')
const router = express.Router()
const bilibiliProvider = require('../providers/bilibili')
const logger = require('../utils/logger')
const { getSessionBilibiliCookie } = require('../utils/sessionState')

const MOBILE_UA_PATTERN = /Android|iPhone|iPad|iPod|Mobile|HarmonyOS|OpenHarmony/i

router.get('/url', async (req, res) => {
  const { bvid } = req.query
  const userAgent = req.headers['user-agent'] || ''
  const preferAppleCompatibility = /iPhone|iPad|iPod/i.test(userAgent)
  // 手机端（含 iPhone「请求桌面网站」发出的 Macintosh UA）统一传 mobile=1，
  // 服务端据此选体积更小的音轨（服务器出口带宽只有 ~550KB/s）。
  const isMobileClient =
    req.query.mobile === '1' || req.query.mobile === 'true' || MOBILE_UA_PATTERN.test(userAgent)

  if (!bvid) {
    return res.json({ code: -1, message: '缺少 bvid 参数' })
  }

  logger.debug(`\n[API] 收到请求: bvid=${bvid}`)

  try {
    const sessionCookie = getSessionBilibiliCookie(req)
    // 1. 获取视频信息 (CID)
    logger.debug('[API] 正在获取视频信息...')
    const videoInfo = await bilibiliProvider.getVideoInfo(bvid, {
      cookie: sessionCookie,
    })

    if (!videoInfo || !videoInfo.cid) {
      throw new Error('无法获取视频 CID')
    }
    logger.debug(`[API] 获取到 CID: ${videoInfo.cid}`)

    // 2. 获取音频链接
    logger.debug('[API] 正在获取音频链接...')
    const audioUrl = await bilibiliProvider.getAudioUrl(bvid, videoInfo.cid, 16, 64, {
      cookie: sessionCookie,
      preferAppleCompatibility,
      mobile: isMobileClient,
    })

    if (!audioUrl) {
      // 即使没拿到链接，也返回 200，让前端知道是业务逻辑失败
      return res.json({
        code: 0,
        success: false,
        message: '未能提取到音频链接，可能该视频无音频或受限',
        data: null,
      })
    }

    // 3. 成功返回
    logger.debug('[API] ✅ 成功获取音频链接')
    res.json({
      code: 0,
      success: true,
      data: {
        url: audioUrl,
        title: videoInfo.title,
        cover: videoInfo.pic,
      },
    })
  } catch (error) {
    // ⚠️ 关键修复点：这里绝对不能 res.status(403)！
    logger.error('\n[API] ❌ 捕获到异常:')
    logger.error('错误消息:', error.message)

    if (error.response) {
      logger.error('B 站返回状态码:', error.response.status)
      logger.error('B 站返回完整数据:', error.response.data)
    } else {
      logger.error('非 Axios 错误:', error)
    }

    // ✅ 无论发生什么，都返回 HTTP 200，把错误详情放在 body 里
    res.json({
      code: -500,
      success: false,
      message: '服务器处理失败',
      detail: error.message,
      bilibili_status: error.response ? error.response.status : null,
      bilibili_data: error.response ? error.response.data : null,
    })
  }
})

module.exports = router
