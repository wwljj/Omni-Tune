// 从封面图取主色并派生出可用的主题强调色（--primary / --primary-light / --primary-dark）
// 纯函数部分可单测；extractAccentFromImage 需要浏览器 canvas。

const clamp = (value, min, max) => Math.min(max, Math.max(min, value))

export const rgbToHsl = (r, g, b) => {
  const rn = clamp(Number(r) || 0, 0, 255) / 255
  const gn = clamp(Number(g) || 0, 0, 255) / 255
  const bn = clamp(Number(b) || 0, 0, 255) / 255
  const max = Math.max(rn, gn, bn)
  const min = Math.min(rn, gn, bn)
  const l = (max + min) / 2
  let h = 0
  let s = 0
  if (max !== min) {
    const d = max - min
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min)
    if (max === rn) {
      h = (gn - bn) / d + (gn < bn ? 6 : 0)
    } else if (max === gn) {
      h = (bn - rn) / d + 2
    } else {
      h = (rn - gn) / d + 4
    }
    h /= 6
  }
  return { h, s, l }
}

export const hslToRgb = (h, s, l) => {
  const hue = ((h % 1) + 1) % 1
  const sat = clamp(s, 0, 1)
  const light = clamp(l, 0, 1)
  if (sat === 0) {
    const v = Math.round(light * 255)
    return { r: v, g: v, b: v }
  }
  const q = light < 0.5 ? light * (1 + sat) : light + sat - light * sat
  const p = 2 * light - q
  const channel = (t) => {
    let tc = t
    if (tc < 0) tc += 1
    if (tc > 1) tc -= 1
    if (tc < 1 / 6) return p + (q - p) * 6 * tc
    if (tc < 1 / 2) return q
    if (tc < 2 / 3) return p + (q - p) * (2 / 3 - tc) * 6
    return p
  }
  return {
    r: Math.round(channel(hue + 1 / 3) * 255),
    g: Math.round(channel(hue) * 255),
    b: Math.round(channel(hue - 1 / 3) * 255),
  }
}

export const rgbToHex = ({ r, g, b }) => {
  const toHex = (v) =>
    clamp(Math.round(Number(v) || 0), 0, 255)
      .toString(16)
      .padStart(2, '0')
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`
}

const normalizeSaturation = (s) => {
  // 太灰不当作强调色，太艳容易刺眼
  if (s < 0.12) return 0.55
  return clamp(s, 0.45, 0.85)
}

export const deriveAccentPalette = ({ r, g, b }) => {
  const { h, s, l } = rgbToHsl(r, g, b)
  const sat = normalizeSaturation(s)
  // 亮色主题和深色主题都要可读：把亮度收在中间区间
  const light = clamp(l, 0.42, 0.56)
  return {
    primary: rgbToHex(hslToRgb(h, sat, light)),
    primaryLight: rgbToHex(hslToRgb(h, sat, clamp(light + 0.12, 0, 0.78))),
    primaryDark: rgbToHex(hslToRgb(h, sat, clamp(light - 0.1, 0.25, 1))),
    hue: h,
    saturation: sat,
  }
}

// 从像素数据里挑权重最高的色相桶（按饱和度加权，忽略接近黑/白/灰的像素）
export const pickDominantColor = (pixels) => {
  const buckets = new Map()
  for (let i = 0; i + 3 < pixels.length; i += 4) {
    const a = pixels[i + 3]
    if (a != null && a < 128) continue
    const r = pixels[i]
    const g = pixels[i + 1]
    const b = pixels[i + 2]
    const { h, s, l } = rgbToHsl(r, g, b)
    if (s < 0.15 || l < 0.12 || l > 0.9) continue
    const bucket = Math.floor(h * 12) % 12
    const weight = 0.25 + s * 1.5 + (1 - Math.abs(l - 0.5) * 2) * 0.4
    const current = buckets.get(bucket) || { weight: 0, r: 0, g: 0, b: 0, count: 0 }
    current.weight += weight
    current.r += r * weight
    current.g += g * weight
    current.b += b * weight
    current.count += 1
    buckets.set(bucket, current)
  }
  let best = null
  buckets.forEach((bucket) => {
    if (!best || bucket.weight > best.weight) best = bucket
  })
  if (!best || best.count === 0) return null
  return {
    r: Math.round(best.r / best.weight),
    g: Math.round(best.g / best.weight),
    b: Math.round(best.b / best.weight),
  }
}

const accentCache = new Map()
const ACCENT_CACHE_LIMIT = 24
const IMAGE_LOAD_TIMEOUT_MS = 4000

const loadImageForCanvas = (url) =>
  new Promise((resolve, reject) => {
    if (typeof Image === 'undefined' || typeof document === 'undefined') {
      reject(new Error('no-image-support'))
      return
    }
    const img = new Image()
    img.crossOrigin = 'anonymous'
    img.decoding = 'async'
    let settled = false
    const finish = (error) => {
      if (settled) return
      settled = true
      if (error) reject(error)
      else resolve(img)
    }
    img.onload = () => finish(null)
    img.onerror = () => finish(new Error('image-load-failed'))
    setTimeout(() => finish(new Error('image-load-timeout')), IMAGE_LOAD_TIMEOUT_MS)
    img.src = url
  })

export const extractAccentFromImage = async (url) => {
  if (!url) return null
  if (accentCache.has(url)) return accentCache.get(url)
  try {
    const img = await loadImageForCanvas(url)
    const canvas = document.createElement('canvas')
    const size = 32
    canvas.width = size
    canvas.height = size
    const ctx = canvas.getContext('2d', { willReadFrequently: true })
    if (!ctx) return null
    ctx.drawImage(img, 0, 0, size, size)
    const { data } = ctx.getImageData(0, 0, size, size)
    const dominant = pickDominantColor(data)
    const palette = dominant ? deriveAccentPalette(dominant) : null
    if (accentCache.size >= ACCENT_CACHE_LIMIT) {
      const oldestKey = accentCache.keys().next().value
      accentCache.delete(oldestKey)
    }
    accentCache.set(url, palette)
    return palette
  } catch {
    // 跨域污染 / 加载失败 / 超时：调用方回退到预设主题色
    accentCache.set(url, null)
    return null
  }
}
