import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import test from 'node:test'
import { ROOT, createTempDir, loadSrcModule } from './helpers.js'

const dir = createTempDir('pwa-install-guide-')
const { PWA_GUIDE_TIPS, PWA_IOS_STEPS, PWA_ANDROID_STEPS } = await loadSrcModule(
  'src/utils/pwaInstallGuide.js',
  dir
)

test('iOS 与 Android 教程都包含完整步骤与示意图标识', () => {
  assert.ok(PWA_IOS_STEPS.length >= 3)
  assert.ok(PWA_ANDROID_STEPS.length >= 4)
  for (const step of [...PWA_IOS_STEPS, ...PWA_ANDROID_STEPS]) {
    assert.ok(step.key, 'step.key 必填')
    assert.ok(step.title, 'step.title 必填')
    assert.ok(step.description.length > 10, '步骤说明应足够详细')
    assert.ok(step.illustration, '每步应有示意图标识')
  }
})

test('步骤 key 全局唯一', () => {
  const keys = [...PWA_IOS_STEPS, ...PWA_ANDROID_STEPS].map((step) => step.key)
  assert.equal(new Set(keys).size, keys.length)
})

test('注意事项覆盖内置浏览器、HTTPS 与桌面图标名', () => {
  const text = PWA_GUIDE_TIPS.join('\n')
  assert.match(text, /浏览器打开/)
  assert.match(text, /HTTPS/)
  assert.match(text, /Omni-Tune/)
})

test('iOS 前三步带真实操作截图，且文件存在', () => {
  const withShot = PWA_IOS_STEPS.filter((step) => step.screenshot)
  assert.equal(withShot.length, 3, 'iOS 应有三张实操截图')
  for (const step of withShot) {
    assert.match(step.screenshot, /^\/guide\/ios-[a-z-]+\.png$/, '截图路径应在 /guide/ 下')
    assert.ok(step.screenshotAlt, '截图必须有替代文本')
    const file = path.join(ROOT, 'public', step.screenshot.replace(/^\//, ''))
    assert.ok(fs.existsSync(file), `缺少截图文件 ${step.screenshot}`)
  }
})
