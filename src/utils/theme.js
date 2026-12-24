const THEME_MODE_STORAGE_KEY = 'theme-mode'
const FOLLOW_COVER_ACCENT_STORAGE_KEY = 'theme-follow-cover'

const PRESET_THEME_PRIMARY = {
  default: '#0ea5e9',
  purple: '#8b5cf6',
  pink: '#ec4899',
  green: '#10b981',
  orange: '#f97316',
  red: '#ef4444',
}

const hexToRgb = (hex) => {
  const normalized = String(hex || '').replace('#', '')
  if (normalized.length !== 6) return null
  const value = Number.parseInt(normalized, 16)
  if (!Number.isFinite(value)) return null
  return {
    r: (value >> 16) & 255,
    g: (value >> 8) & 255,
    b: value & 255,
  }
}

const derivePresetPalette = (primary) => {
  const rgb = hexToRgb(primary)
  if (!rgb) return { primary, primaryLight: primary, primaryDark: primary }
  const { r, g, b } = rgb
  const lighten = (amount) => {
    const mix = (channel) => Math.round(channel + (255 - channel) * amount)
    return `#${[mix(r), mix(g), mix(b)].map((v) => v.toString(16).padStart(2, '0')).join('')}`
  }
  const darken = (amount) => {
    const mix = (channel) => Math.round(channel * (1 - amount))
    return `#${[mix(r), mix(g), mix(b)].map((v) => v.toString(16).padStart(2, '0')).join('')}`
  }
  return {
    primary,
    primaryLight: lighten(0.22),
    primaryDark: darken(0.18),
  }
}

export const PRESET_THEMES = [
  { name: 'default', label: '默认蓝', primary: '#0ea5e9' },
  { name: 'purple', label: '优雅紫', primary: '#8b5cf6' },
  { name: 'pink', label: '浪漫粉', primary: '#ec4899' },
  { name: 'green', label: '清新绿', primary: '#10b981' },
  { name: 'orange', label: '活力橙', primary: '#f97316' },
  { name: 'red', label: '热情红', primary: '#ef4444' },
]

export const getStoredPresetThemeName = () => {
  try {
    const stored = localStorage.getItem('theme')
    if (stored && PRESET_THEME_PRIMARY[stored]) return stored
  } catch (error) {
    // ignore
  }
  return 'default'
}

export const applyAccentPalette = (palette) => {
  if (typeof document === 'undefined') return null
  const root = document.documentElement
  if (!palette || !palette.primary) {
    const preset = derivePresetPalette(
      PRESET_THEME_PRIMARY[getStoredPresetThemeName()] || PRESET_THEME_PRIMARY.default
    )
    root.style.setProperty('--primary', preset.primary)
    root.style.setProperty('--primary-light', preset.primaryLight)
    root.style.setProperty('--primary-dark', preset.primaryDark)
    return null
  }
  root.style.setProperty('--primary', palette.primary)
  root.style.setProperty('--primary-light', palette.primaryLight || palette.primary)
  root.style.setProperty('--primary-dark', palette.primaryDark || palette.primary)
  return palette
}

export const getFollowCoverAccent = () => {
  try {
    const stored = localStorage.getItem(FOLLOW_COVER_ACCENT_STORAGE_KEY)
    if (stored === '1' || stored === 'true') return true
    if (stored === '0' || stored === 'false') return false
  } catch (error) {
    // ignore
  }
  return false
}

export const setFollowCoverAccent = (enabled) => {
  const next = Boolean(enabled)
  try {
    localStorage.setItem(FOLLOW_COVER_ACCENT_STORAGE_KEY, next ? '1' : '0')
  } catch (error) {
    // ignore
  }
  if (!next) {
    applyAccentPalette(null)
  }
  return next
}

export { derivePresetPalette }

export const THEME_MODES = [
  { name: 'light', label: '浅色', icon: 'mdi:white-balance-sunny' },
  { name: 'dark', label: '深色', icon: 'mdi:weather-night' },
]

export const DEFAULT_THEME_MODE = 'light'

export const normalizeThemeMode = (mode) => {
  return mode === 'dark' ? 'dark' : DEFAULT_THEME_MODE
}

export const getThemeMode = () => {
  try {
    const stored = localStorage.getItem(THEME_MODE_STORAGE_KEY)
    if (stored === 'light' || stored === 'dark') {
      return stored
    }
  } catch (error) {
    // ignore
  }
  return DEFAULT_THEME_MODE
}

export const applyThemeMode = (mode) => {
  const normalized = normalizeThemeMode(mode)
  if (typeof document === 'undefined') {
    return normalized
  }

  const root = document.documentElement
  if (normalized === 'light') {
    root.setAttribute('data-theme', 'light')
  } else {
    root.removeAttribute('data-theme')
  }

  const meta = document.querySelector('meta[name="theme-color"]')
  if (meta) {
    meta.setAttribute('content', normalized === 'light' ? '#f8fafc' : '#0f172a')
  }

  return normalized
}

export const setThemeMode = (mode) => {
  const normalized = normalizeThemeMode(mode)
  try {
    localStorage.setItem(THEME_MODE_STORAGE_KEY, normalized)
  } catch (error) {}
  return applyThemeMode(normalized)
}

export const initThemeMode = () => {
  const mode = getThemeMode()
  applyThemeMode(mode)
  // 恢复用户上次选的主题色（封面跟随开启时，播放开始后会被 useCoverAccent 覆盖）
  applyAccentPalette(null)
  return mode
}
