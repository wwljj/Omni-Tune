const crypto = require('crypto')
const fs = require('fs')
const path = require('path')

const loadOrCreateSecret = (filePath) => {
  try {
    if (filePath && fs.existsSync(filePath)) {
      const existing = fs.readFileSync(filePath, 'utf8').trim()
      if (existing) {
        return existing
      }
    }
    const secret = crypto.randomBytes(32).toString('hex')
    if (filePath) {
      fs.mkdirSync(path.dirname(filePath), { recursive: true })
      fs.writeFileSync(filePath, secret, { encoding: 'utf8', mode: 0o600 })
    }
    return secret
  } catch {
    // 读写失败时退化为进程内随机密钥（重启后旧 token 失效，客户端会重新 prepare）
    return crypto.randomBytes(32).toString('hex')
  }
}

const createStreamToken = (secret, cacheId) =>
  crypto
    .createHmac('sha256', String(secret || ''))
    .update(String(cacheId || ''))
    .digest('hex')
    .slice(0, 32)

const isValidStreamToken = (secret, cacheId, token) => {
  if (!secret || !cacheId || typeof token !== 'string' || !token) {
    return false
  }
  const expected = createStreamToken(secret, cacheId)
  const expectedBuffer = Buffer.from(expected, 'utf8')
  const tokenBuffer = Buffer.from(token, 'utf8')
  if (expectedBuffer.length !== tokenBuffer.length) {
    return false
  }
  return crypto.timingSafeEqual(expectedBuffer, tokenBuffer)
}

module.exports = { loadOrCreateSecret, createStreamToken, isValidStreamToken }
