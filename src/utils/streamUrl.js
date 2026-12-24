const LOOPBACK_HOSTS = new Set(['localhost', '127.0.0.1', '0.0.0.0', '::1', '[::1]'])

const isAbsoluteHttpUrl = (value) => /^[a-z][a-z0-9+.-]*:\/\//i.test(value)

const isLoopbackUrl = (value) => {
  if (!value || typeof value !== 'string') {
    return false
  }

  if (!isAbsoluteHttpUrl(value)) {
    return false
  }

  try {
    const parsed = new URL(value)
    return LOOPBACK_HOSTS.has(parsed.hostname.toLowerCase())
  } catch {
    return false
  }
}

const stripLoopbackOrigin = (value) => {
  if (!isLoopbackUrl(value)) {
    return value
  }

  try {
    const parsed = new URL(value)
    return `${parsed.pathname}${parsed.search}${parsed.hash}`
  } catch {
    return value
  }
}

const getApiOrigin = (apiBaseUrl) => {
  if (!apiBaseUrl || typeof apiBaseUrl !== 'string') {
    return ''
  }

  if (!isAbsoluteHttpUrl(apiBaseUrl.trim())) {
    return ''
  }

  try {
    return new URL(apiBaseUrl.trim()).origin
  } catch {
    return ''
  }
}

/**
 * 把服务端返回的流地址归一化为当前页面可访问的地址。
 * 反代/开发代理会把 Host 改写成 localhost:3001，服务端拼出的绝对地址在手机等其它设备上不可达；
 * 这里把回环地址还原成相对路径，并按 API_BASE_URL 映射到同源或接口域名。
 */
const resolveServerStreamUrl = (streamUrl, apiBaseUrl = '/api') => {
  if (!streamUrl || typeof streamUrl !== 'string') {
    return ''
  }

  const trimmed = streamUrl.trim()
  if (!trimmed) {
    return ''
  }

  if (trimmed.startsWith('blob:') || trimmed.startsWith('data:')) {
    return trimmed
  }

  const base = typeof apiBaseUrl === 'string' ? apiBaseUrl.trim().replace(/\/+$/, '') : ''
  const normalizedPath = isLoopbackUrl(trimmed) ? stripLoopbackOrigin(trimmed) : trimmed

  if (!normalizedPath.startsWith('/')) {
    return normalizedPath
  }

  if (normalizedPath.startsWith('/api/') && base) {
    return `${base}${normalizedPath.slice(4)}`
  }

  return normalizedPath
}

// 兼容旧导出名：把 /api/xxx 还原后的相对路径按 API_BASE_URL 补齐
const resolveServerUrl = resolveServerStreamUrl

export {
  isLoopbackUrl,
  stripLoopbackOrigin,
  getApiOrigin,
  resolveServerStreamUrl,
  resolveServerUrl,
}
