const net = require('net')

const DEFAULT_ALLOWED_HOST_SUFFIXES = [
  'bilivideo.com',
  'bilivideo.cn',
  'hdslb.com',
  'edge.mountaintoys.cn',
  'akamaized.net',
]

const parseAllowedHostSuffixes = (env = process.env) => {
  const raw = String(env?.ALLOWED_AUDIO_HOSTS || '').trim()
  if (!raw) {
    return [...DEFAULT_ALLOWED_HOST_SUFFIXES]
  }
  const suffixes = raw
    .split(',')
    .map((item) => item.trim().toLowerCase().replace(/^\.+/, '').replace(/\/+$/, ''))
    .filter(Boolean)
  return suffixes.length > 0 ? suffixes : [...DEFAULT_ALLOWED_HOST_SUFFIXES]
}

const normalizeHostname = (hostname = '') => {
  const value = String(hostname || '')
    .trim()
    .toLowerCase()
  if (!value) {
    return ''
  }
  return value.replace(/^\[|\]$/g, '').replace(/\.+$/, '')
}

const isPrivateIPv4 = (hostname) => {
  if (!net.isIPv4(hostname)) {
    return false
  }
  const parts = hostname.split('.').map((item) => Number(item))
  const [a, b] = parts
  if (a === 10 || a === 127 || a === 0) {
    return true
  }
  if (a === 172 && b >= 16 && b <= 31) {
    return true
  }
  if (a === 192 && b === 168) {
    return true
  }
  if (a === 169 && b === 254) {
    return true
  }
  if (a === 100 && b >= 64 && b <= 127) {
    return true
  }
  return false
}

const isPrivateIPv6 = (hostname) => {
  if (!net.isIPv6(hostname)) {
    return false
  }
  const value = hostname.toLowerCase()
  if (value === '::1' || value === '::') {
    return true
  }
  if (value.startsWith('fe80:') || value.startsWith('fc') || value.startsWith('fd')) {
    return true
  }
  if (value.startsWith('::ffff:')) {
    const mapped = value.slice('::ffff:'.length)
    return isPrivateIPv4(mapped)
  }
  return false
}

const isPrivateHostname = (hostname) => {
  const normalized = normalizeHostname(hostname)
  if (!normalized) {
    return true
  }
  if (normalized === 'localhost' || normalized.endsWith('.localhost')) {
    return true
  }
  if (normalized === 'metadata.google.internal' || normalized === 'metadata') {
    return true
  }
  return isPrivateIPv4(normalized) || isPrivateIPv6(normalized)
}

const isAllowedHost = (hostname, suffixes = parseAllowedHostSuffixes()) => {
  const normalized = normalizeHostname(hostname)
  if (!normalized) {
    return false
  }
  return suffixes.some((suffix) => normalized === suffix || normalized.endsWith(`.${suffix}`))
}

const normalizeAudioUrl = (rawUrl = '') => {
  let value = String(rawUrl || '').trim()
  if (!value) {
    return ''
  }
  if (value.startsWith('//')) {
    value = `https:${value}`
  } else if (/^[a-z][a-z0-9+.-]*:/i.test(value) && !/^https?:\/\//i.test(value)) {
    // 保留非 http(s) 协议，交给协议校验环节拒绝，避免被误拼成 https://file://...
    return value
  } else if (!/^https?:\/\//i.test(value)) {
    value = `https://${value}`
  }
  return value
}

const validateAudioProxyUrl = (rawUrl = '', options = {}) => {
  const normalized = normalizeAudioUrl(rawUrl)
  if (!normalized) {
    return { ok: false, error: '缺少音频地址' }
  }

  let parsed = null
  try {
    parsed = new URL(normalized)
  } catch {
    return { ok: false, error: '音频地址格式无效' }
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return { ok: false, error: '仅支持 http/https 音频地址' }
  }

  const hostname = normalizeHostname(parsed.hostname)
  if (isPrivateHostname(hostname)) {
    return { ok: false, error: '不支持代理内网地址' }
  }

  const suffixes = options.allowedHostSuffixes || parseAllowedHostSuffixes(options.env)
  if (!isAllowedHost(hostname, suffixes)) {
    return { ok: false, error: '该音频来源不在允许列表中' }
  }

  return { ok: true, url: normalized, hostname }
}

const DEFAULT_ALLOWED_IMAGE_HOST_SUFFIXES = ['hdslb.com']

const validateImageProxyUrl = (rawUrl = '', options = {}) => {
  const normalized = normalizeAudioUrl(rawUrl)
  if (!normalized) {
    return { ok: false, error: '缺少图片地址' }
  }

  let parsed = null
  try {
    parsed = new URL(normalized)
  } catch {
    return { ok: false, error: '图片地址格式无效' }
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return { ok: false, error: '仅支持 http/https 图片地址' }
  }

  const hostname = normalizeHostname(parsed.hostname)
  if (isPrivateHostname(hostname)) {
    return { ok: false, error: '不支持代理内网地址' }
  }

  const suffixes = options.allowedHostSuffixes || DEFAULT_ALLOWED_IMAGE_HOST_SUFFIXES
  if (!isAllowedHost(hostname, suffixes)) {
    return { ok: false, error: '只支持B站图片代理' }
  }

  return { ok: true, url: normalized, hostname }
}

const validateRedirectUrl = (targetUrl, options = {}) => validateAudioProxyUrl(targetUrl, options)

module.exports = {
  DEFAULT_ALLOWED_HOST_SUFFIXES,
  DEFAULT_ALLOWED_IMAGE_HOST_SUFFIXES,
  parseAllowedHostSuffixes,
  normalizeHostname,
  isPrivateHostname,
  isAllowedHost,
  normalizeAudioUrl,
  validateAudioProxyUrl,
  validateImageProxyUrl,
  validateRedirectUrl,
}
