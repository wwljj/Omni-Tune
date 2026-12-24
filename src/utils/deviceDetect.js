// 设备/平台识别纯函数（不依赖 import.meta.env，可在 Node 单测中直接使用）。
// 背景：iPhone 开启「请求桌面网站」后，Safari 的 UA 会变成 Macintosh 桌面 UA，
// 只靠 userAgent 正则会把 iPhone 误判为桌面 Mac，导致 iOS 专属优化（audioSession、
// 播放缓存等）全部不生效。这里补充 platform + maxTouchPoints 的判定。
//
// 注意分工：
// - isIOSNavigator / isIOSDesktopModeNavigator 用于「平台能力」判定（音频管线优化），
//   桌面模式 iPhone 也算 iOS；
// - isMobileNavigator 仍按 UA 判定，决定移动端界面布局，桌面模式保持桌面布局。

const IOS_UA_PATTERN = /iPhone|iPad|iPod/i
const MOBILE_UA_PATTERN = /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i

const getPlatform = (nav) => {
  if (!nav) return ''
  const platform = typeof nav.platform === 'string' ? nav.platform : ''
  const userAgentDataPlatform =
    nav.userAgentData && typeof nav.userAgentData.platform === 'string'
      ? nav.userAgentData.platform
      : ''
  return platform || userAgentDataPlatform
}

const getMaxTouchPoints = (nav) => {
  if (!nav) return 0
  const points = Number(nav.maxTouchPoints)
  return Number.isFinite(points) && points > 0 ? points : 0
}

export const isIOSDesktopModeNavigator = (nav) => {
  if (!nav) return false
  const platform = getPlatform(nav)
  const touchPoints = getMaxTouchPoints(nav)
  // iPadOS 13+ / iPhone 桌面模式：platform 为 MacIntel/Macintosh，但有触摸点。
  const looksLikeMac = /^Mac/i.test(platform)
  return looksLikeMac && touchPoints > 1
}

export const isIOSNavigator = (nav) => {
  if (!nav) return false
  if (IOS_UA_PATTERN.test(String(nav.userAgent || ''))) {
    return true
  }
  return isIOSDesktopModeNavigator(nav)
}

export const isMobileNavigator = (nav) => {
  if (!nav) return false
  return MOBILE_UA_PATTERN.test(String(nav.userAgent || ''))
}
