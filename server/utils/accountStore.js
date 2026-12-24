const crypto = require('crypto')
const fs = require('fs')
const path = require('path')

const DATA_DIR = path.join(__dirname, '..', 'user-data')
const ACCOUNT_STORE_FILE =
  process.env.OMNITUNE_ACCOUNT_STORE_FILE || path.join(DATA_DIR, 'accounts.json')

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/
const PASSWORD_MIN_LENGTH = 8
const PASSWORD_MAX_LENGTH = 72
const SCRYPT_KEY_LENGTH = 64

let store = null

const normalizeEmail = (email = '') =>
  String(email || '')
    .trim()
    .toLowerCase()

const ensureDir = (filePath) => {
  const dir = path.dirname(filePath)
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true })
  }
}

const emptyStore = () => ({ users: {} })

const ensureLoaded = () => {
  if (store) {
    return store
  }
  store = emptyStore()
  try {
    if (fs.existsSync(ACCOUNT_STORE_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(ACCOUNT_STORE_FILE, 'utf8'))
      if (
        parsed &&
        typeof parsed === 'object' &&
        parsed.users &&
        typeof parsed.users === 'object'
      ) {
        store.users = parsed.users
      }
    }
  } catch {
    store = emptyStore()
  }
  return store
}

const persist = () => {
  ensureDir(ACCOUNT_STORE_FILE)
  fs.writeFileSync(ACCOUNT_STORE_FILE, JSON.stringify(ensureLoaded(), null, 2), 'utf8')
}

const createUid = () => `u${crypto.randomBytes(6).toString('hex')}`

const buildAvatarDataUrl = (name = '') => {
  const letter =
    String(name || '?')
      .trim()
      .charAt(0)
      .toUpperCase() || '?'
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#0ea5e9"/><stop offset="1" stop-color="#6366f1"/></linearGradient></defs><rect width="64" height="64" rx="32" fill="url(#g)"/><text x="32" y="42" font-family="Arial, Helvetica, sans-serif" font-size="30" font-weight="700" text-anchor="middle" fill="#ffffff">${letter}</text></svg>`
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`
}

const hashPassword = (password) => {
  const salt = crypto.randomBytes(16).toString('hex')
  const derived = crypto.scryptSync(String(password), salt, SCRYPT_KEY_LENGTH).toString('hex')
  return `scrypt$${salt}$${derived}`
}

const verifyPassword = (password, storedHash) => {
  const parts = String(storedHash || '').split('$')
  if (parts.length !== 3 || parts[0] !== 'scrypt') {
    return false
  }
  const [, salt, expectedHex] = parts
  const expected = Buffer.from(expectedHex, 'hex')
  if (!expected.length) {
    return false
  }
  const actual = crypto.scryptSync(String(password || ''), salt, SCRYPT_KEY_LENGTH)
  if (actual.length !== expected.length) {
    return false
  }
  return crypto.timingSafeEqual(actual, expected)
}

const validatePassword = (password) => {
  const value = String(password || '')
  if (value.length < PASSWORD_MIN_LENGTH) {
    return `密码至少 ${PASSWORD_MIN_LENGTH} 位`
  }
  if (value.length > PASSWORD_MAX_LENGTH) {
    return `密码最多 ${PASSWORD_MAX_LENGTH} 位`
  }
  return ''
}

const toPublicUser = (user) => ({
  uid: user.uid,
  mid: user.uid,
  id: user.uid,
  email: user.email || '',
  username: user.username,
  avatar: user.avatar,
  level: 1,
  isVip: false,
  accountType: 'account',
})

const getUserByUid = (uid) => {
  const data = ensureLoaded()
  return data.users[uid] || null
}

const getUserByEmail = (email) => {
  const normalized = normalizeEmail(email)
  if (!normalized) {
    return null
  }
  const data = ensureLoaded()
  return Object.values(data.users).find((user) => normalizeEmail(user.email) === normalized) || null
}

const createUser = ({ username, email, password } = {}) => {
  const data = ensureLoaded()
  const normalizedEmail = normalizeEmail(email)
  if (!normalizedEmail) {
    return { ok: false, error: '请输入邮箱地址' }
  }
  if (!EMAIL_RE.test(normalizedEmail)) {
    return { ok: false, error: '请输入有效的邮箱地址' }
  }
  if (getUserByEmail(normalizedEmail)) {
    return { ok: false, error: '该邮箱已注册，请直接登录' }
  }
  const passwordError = validatePassword(password)
  if (passwordError) {
    return { ok: false, error: passwordError }
  }
  const displayName =
    String(username || '')
      .trim()
      .slice(0, 24) || normalizedEmail.split('@')[0]
  const uid = createUid()
  const user = {
    uid,
    email: normalizedEmail,
    username: displayName,
    avatar: buildAvatarDataUrl(displayName),
    passwordHash: hashPassword(password),
    createdAt: Date.now(),
  }
  data.users[uid] = user
  persist()
  return { ok: true, user }
}

const verifyLogin = (email, password) => {
  const user = getUserByEmail(email)
  if (!user) {
    return { ok: false, error: '邮箱或密码错误' }
  }
  if (!verifyPassword(password, user.passwordHash)) {
    return { ok: false, error: '邮箱或密码错误' }
  }
  return { ok: true, user }
}

const updateUserName = (uid, username) => {
  const data = ensureLoaded()
  const user = data.users[uid]
  if (!user) {
    return null
  }
  const displayName = String(username || '')
    .trim()
    .slice(0, 24)
  if (displayName) {
    user.username = displayName
    user.avatar = buildAvatarDataUrl(displayName)
    persist()
  }
  return user
}

const resetAccountStoreForTest = () => {
  store = null
}

const countUsers = () => Object.keys(ensureLoaded().users).length

module.exports = {
  ACCOUNT_STORE_FILE,
  PASSWORD_MIN_LENGTH,
  normalizeEmail,
  EMAIL_RE,
  validatePassword,
  toPublicUser,
  getUserByUid,
  getUserByEmail,
  createUser,
  verifyLogin,
  updateUserName,
  resetAccountStoreForTest,
  countUsers,
}
