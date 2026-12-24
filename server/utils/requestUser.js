const getSessionUserId = (req) => {
  const sessionUser = req?.omniTuneSession?.userInfo
  return String(sessionUser?.uid || sessionUser?.mid || sessionUser?.id || '').trim()
}

const resolveAuthorizedUserId = (req, res, { requireUserId = false } = {}) => {
  // 只信任服务端 session 中的账号信息，不再接受客户端传入的 x-user-id 请求头
  const resolvedUserId = getSessionUserId(req)

  if (requireUserId && !resolvedUserId) {
    if (res) {
      res.status(400).json({ error: '请先登录账号' })
    }
    return null
  }

  return resolvedUserId
}

module.exports = {
  getSessionUserId,
  resolveAuthorizedUserId,
}
