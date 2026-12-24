import test from 'node:test'
import assert from 'node:assert/strict'
import { loadSrcModule, createTempDir } from './helpers.js'

const cacheDir = createTempDir()
const deviceDetect = await loadSrcModule('src/utils/deviceDetect.js', cacheDir)

const iphoneNav = {
  userAgent:
    'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1',
  platform: 'iPhone',
  maxTouchPoints: 5,
}

const desktopModeIphoneNav = {
  userAgent:
    'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/27.2 Safari/605.1.15',
  platform: 'MacIntel',
  maxTouchPoints: 5,
}

const macNav = {
  userAgent:
    'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Safari/605.1.15',
  platform: 'MacIntel',
  maxTouchPoints: 0,
}

const androidNav = {
  userAgent:
    'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36',
  platform: 'Linux armv8l',
  maxTouchPoints: 5,
}

test('isIOSNavigator 识别普通 iPhone/iPad UA', () => {
  assert.equal(deviceDetect.isIOSNavigator(iphoneNav), true)
  assert.equal(deviceDetect.isIOSNavigator(macNav), false)
  assert.equal(deviceDetect.isIOSNavigator(androidNav), false)
})

test('isIOSNavigator 识别「请求桌面网站」的 iPhone（Mac UA + 触摸点）', () => {
  assert.equal(deviceDetect.isIOSDesktopModeNavigator(desktopModeIphoneNav), true)
  assert.equal(deviceDetect.isIOSNavigator(desktopModeIphoneNav), true)
  assert.equal(deviceDetect.isIOSDesktopModeNavigator(macNav), false)
})

test('isMobileNavigator 保持按 UA 判定，桌面模式 iPhone 仍走桌面布局', () => {
  assert.equal(deviceDetect.isMobileNavigator(iphoneNav), true)
  assert.equal(deviceDetect.isMobileNavigator(androidNav), true)
  assert.equal(deviceDetect.isMobileNavigator(desktopModeIphoneNav), false)
  assert.equal(deviceDetect.isMobileNavigator(macNav), false)
})

test('空 navigator 或缺失字段不抛错', () => {
  assert.equal(deviceDetect.isIOSNavigator(null), false)
  assert.equal(deviceDetect.isMobileNavigator(undefined), false)
  assert.equal(deviceDetect.isIOSDesktopModeNavigator({}), false)
  assert.equal(deviceDetect.isIOSNavigator({ userAgentData: { platform: 'MacIntel' } }), false)
})
