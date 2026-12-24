const express = require('express')
const logger = require('../utils/logger')
const { persistSessionState } = require('../utils/sessionState')
const { normalizeEmail, toPublicUser, createUser, verifyLogin } = require('../utils/accountStore')

const router = express.Router()

const requireSession = (req) => {
  if (!req.omniTuneSession) {
    req.omniTuneSession = {}
  }
}

const establishSession = (req, user) => {
  const publicUser = toPublicUser(user)
  requireSession(req)
  req.omniTuneSession.userInfo = publicUser
  persistSessionState(req)
  return publicUser
}

// 查询当前会话登录状态
router.get('/me', (req, res) => {
  const user = req.omniTuneSession?.userInfo
  if (!user) {
    return res.json({ success: false, isLoggedIn: false })
  }
  return res.json({ success: true, isLoggedIn: true, data: user })
})

// 退出登录（清空会话中的账号信息）
router.post('/logout', (req, res) => {
  if (req.omniTuneSession) {
    req.omniTuneSession.userInfo = null
  }
  persistSessionState(req)
  return res.json({ success: true, message: '已退出登录' })
})

// 注册：邮箱 + 密码创建账号并自动登录
router.post('/register', (req, res) => {
  try {
    const body = req.body || {}
    const created = createUser({
      username: body.username,
      email: body.email,
      password: body.password,
    })
    if (!created.ok) {
      return res.status(400).json({ success: false, message: created.error || '注册失败' })
    }
    const publicUser = establishSession(req, created.user)
    return res.json({
      success: true,
      isLoggedIn: true,
      data: publicUser,
      message: '注册成功，已自动登录',
    })
  } catch (error) {
    logger.error('账号注册失败:', error.message)
    return res.status(500).json({ success: false, message: '注册失败，请重试' })
  }
})

// 登录：邮箱 + 密码
router.post('/login', (req, res) => {
  try {
    const body = req.body || {}
    const email = normalizeEmail(body.email)
    const result = verifyLogin(email, body.password)
    if (!result.ok) {
      return res.status(401).json({ success: false, message: result.error || '邮箱或密码错误' })
    }
    const publicUser = establishSession(req, result.user)
    return res.json({
      success: true,
      isLoggedIn: true,
      data: publicUser,
      message: '登录成功',
    })
  } catch (error) {
    logger.error('账号登录失败:', error.message)
    return res.status(500).json({ success: false, message: '登录失败，请重试' })
  }
})

module.exports = router
