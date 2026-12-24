<template>
  <Teleport to="body">
    <div
      v-if="visible"
      class="install-guide-overlay"
      role="dialog"
      aria-modal="true"
      aria-label="添加到主屏幕教程"
      @click="close"
    >
      <div class="install-guide-modal" @click.stop>
        <div class="install-guide-header">
          <div class="install-guide-heading">
            <Icon icon="mdi:cellphone-arrow-down" width="22" height="22" />
            <h3>添加到主屏幕</h3>
          </div>
          <button class="install-guide-close" type="button" aria-label="关闭教程" @click="close">
            <Icon icon="mdi:close" width="20" height="20" />
          </button>
        </div>

        <div class="install-guide-tabs" role="tablist" aria-label="选择手机系统">
          <button
            v-for="tab in platformTabs"
            :key="tab.key"
            class="install-guide-tab"
            :class="{ active: activePlatform === tab.key }"
            type="button"
            role="tab"
            :aria-selected="activePlatform === tab.key"
            @click="activePlatform = tab.key"
          >
            <Icon :icon="tab.icon" width="18" height="18" />
            <span>{{ tab.label }}</span>
          </button>
        </div>

        <div class="install-guide-body">
          <ol class="install-guide-steps">
            <li v-for="(step, index) in steps" :key="step.key" class="install-guide-step">
              <div class="install-guide-step-head">
                <span class="install-guide-step-no">{{ index + 1 }}</span>
                <div class="install-guide-step-text">
                  <div class="install-guide-step-title">{{ step.title }}</div>
                  <div class="install-guide-step-desc">{{ step.description }}</div>
                </div>
              </div>
              <div class="install-guide-art" :class="{ 'has-shot': step.screenshot }">
                <button
                  v-if="step.screenshot"
                  class="install-guide-shot-btn"
                  type="button"
                  :aria-label="'放大查看：' + (step.screenshotAlt || step.title)"
                  @click="openScreenshot(step)"
                >
                  <img
                    class="install-guide-shot"
                    :src="step.screenshot"
                    :alt="step.screenshotAlt || step.title"
                    loading="lazy"
                    decoding="async"
                  />
                  <span class="install-guide-shot-zoom">
                    <Icon icon="mdi:magnify" width="14" height="14" />
                    点击放大
                  </span>
                </button>
                <div v-if="!step.screenshot" class="install-guide-art-svg" aria-hidden="true">
                  <!-- iOS Safari 打开 -->
                  <svg v-if="step.illustration === 'ios-safari'" viewBox="0 0 260 118">
                    <rect x="44" y="6" width="172" height="106" rx="18" class="art-phone" />
                    <rect x="112" y="10" width="36" height="6" rx="3" class="art-notch" />
                    <rect x="52" y="22" width="156" height="14" rx="7" class="art-page" />
                    <text x="62" y="32" class="art-caption">jdyun.fun</text>
                    <rect x="52" y="42" width="156" height="48" rx="8" class="art-page" />
                    <rect x="62" y="52" width="84" height="8" rx="4" class="art-bar" />
                    <rect x="62" y="66" width="118" height="6" rx="3" class="art-bar dim" />
                    <rect x="62" y="76" width="96" height="6" rx="3" class="art-bar dim" />
                    <rect x="52" y="94" width="156" height="14" rx="7" class="art-toolbar" />
                    <circle cx="74" cy="101" r="2.6" class="art-dot" />
                    <circle cx="102" cy="101" r="2.6" class="art-dot" />
                    <circle cx="130" cy="101" r="2.6" class="art-dot" />
                    <rect x="198" y="96" width="7" height="4" rx="2" class="art-bar" />
                    <rect x="204" y="94" width="7" height="6" rx="2" class="art-bar" />
                    <rect x="198" y="106" width="13" height="2" rx="1" class="art-bar" />
                    <text x="150" y="112" text-anchor="middle" class="art-caption">
                      用 Safari 打开
                    </text>
                  </svg>

                  <!-- iOS 分享按钮 -->
                  <svg v-else-if="step.illustration === 'ios-share'" viewBox="0 0 260 118">
                    <rect x="44" y="6" width="172" height="106" rx="18" class="art-phone" />
                    <rect x="52" y="22" width="156" height="44" rx="8" class="art-page" />
                    <rect x="62" y="32" width="84" height="8" rx="4" class="art-bar" />
                    <rect x="62" y="46" width="118" height="6" rx="3" class="art-bar dim" />
                    <rect x="52" y="92" width="156" height="16" rx="8" class="art-toolbar" />
                    <rect
                      x="166"
                      y="94"
                      width="26"
                      height="12"
                      rx="6"
                      class="art-highlight"
                      stroke-dasharray="4 3"
                    />
                    <path
                      d="M179 97v5M176 100l3-3 3 3"
                      class="art-arrow"
                      fill="none"
                      stroke-width="2"
                      stroke-linecap="round"
                      stroke-linejoin="round"
                    />
                    <text x="60" y="104" class="art-caption">底部工具栏</text>
                  </svg>

                  <!-- iOS 添加到主屏幕 -->
                  <svg v-else-if="step.illustration === 'ios-add'" viewBox="0 0 260 118">
                    <rect x="34" y="6" width="192" height="106" rx="16" class="art-phone" />
                    <rect x="46" y="16" width="168" height="88" rx="12" class="art-sheet" />
                    <rect x="60" y="24" width="140" height="46" rx="8" class="art-page" />
                    <rect x="70" y="34" width="52" height="8" rx="4" class="art-bar dim" />
                    <rect x="70" y="50" width="64" height="8" rx="4" class="art-bar dim" />
                    <rect
                      x="60"
                      y="78"
                      width="140"
                      height="18"
                      rx="9"
                      class="art-highlight"
                      stroke-dasharray="4 3"
                    />
                    <circle cx="76" cy="87" r="6" class="art-icon" />
                    <path
                      d="M76 84v6M73 87h6"
                      class="art-arrow"
                      fill="none"
                      stroke-width="2"
                      stroke-linecap="round"
                    />
                    <text x="88" y="91" class="art-caption strong">添加到主屏幕</text>
                    <text x="60" y="108" class="art-caption">分享菜单 · 向上滑动找到</text>
                  </svg>

                  <!-- iOS 确认添加 -->
                  <svg v-else-if="step.illustration === 'ios-confirm'" viewBox="0 0 260 118">
                    <rect x="34" y="6" width="192" height="106" rx="16" class="art-phone" />
                    <rect x="46" y="16" width="168" height="88" rx="12" class="art-sheet" />
                    <rect
                      x="164"
                      y="22"
                      width="50"
                      height="20"
                      rx="10"
                      class="art-highlight"
                      stroke-dasharray="4 3"
                    />
                    <text x="189" y="36" text-anchor="middle" class="art-caption strong">添加</text>
                    <rect x="60" y="36" width="22" height="22" rx="6" class="art-icon" />
                    <text x="92" y="50" class="art-caption">添加到主屏幕</text>
                    <rect x="60" y="66" width="128" height="8" rx="4" class="art-bar" />
                    <rect x="60" y="80" width="100" height="8" rx="4" class="art-bar dim" />
                    <text x="60" y="108" class="art-caption">右上角「添加」</text>
                  </svg>

                  <!-- Android Chrome -->
                  <svg v-else-if="step.illustration === 'android-chrome'" viewBox="0 0 260 118">
                    <rect x="30" y="6" width="200" height="106" rx="12" class="art-phone" />
                    <rect x="40" y="16" width="180" height="18" rx="9" class="art-page" />
                    <text x="52" y="28" class="art-caption">jdyun.fun</text>
                    <rect x="168" y="16" width="30" height="18" rx="9" class="art-page" />
                    <circle cx="180" cy="25" r="1.6" class="art-dot" />
                    <circle cx="185" cy="25" r="1.6" class="art-dot" />
                    <circle cx="190" cy="25" r="1.6" class="art-dot" />
                    <rect x="40" y="40" width="180" height="52" rx="8" class="art-page" />
                    <rect x="50" y="50" width="84" height="8" rx="4" class="art-bar" />
                    <rect x="50" y="64" width="118" height="6" rx="3" class="art-bar dim" />
                    <rect x="50" y="74" width="96" height="6" rx="3" class="art-bar dim" />
                    <rect x="40" y="98" width="120" height="8" rx="4" class="art-toolbar" />
                    <text x="176" y="106" class="art-caption">Chrome</text>
                  </svg>

                  <!-- Android 菜单 -->
                  <svg v-else-if="step.illustration === 'android-menu'" viewBox="0 0 260 118">
                    <rect x="70" y="6" width="160" height="106" rx="14" class="art-phone" />
                    <rect x="80" y="16" width="140" height="86" rx="10" class="art-sheet" />
                    <rect x="90" y="24" width="120" height="16" rx="8" class="art-page" />
                    <rect
                      x="90"
                      y="46"
                      width="120"
                      height="18"
                      rx="9"
                      class="art-highlight"
                      stroke-dasharray="4 3"
                    />
                    <circle cx="102" cy="55" r="5" class="art-icon" />
                    <text x="112" y="59" class="art-caption strong">安装应用</text>
                    <rect x="90" y="70" width="120" height="14" rx="7" class="art-page" />
                    <circle cx="102" cy="77" r="4" class="art-bar" />
                    <text x="112" y="80" class="art-caption">添加到主屏幕</text>
                    <text x="90" y="100" class="art-caption">右上角 ⋮ 菜单</text>
                    <text x="20" y="30" class="art-caption strong">⋮</text>
                    <path
                      d="M36 34l14 28"
                      class="art-arrow"
                      fill="none"
                      stroke-width="2"
                      stroke-linecap="round"
                      stroke-dasharray="3 2"
                    />
                  </svg>

                  <!-- Android 安装应用 -->
                  <svg v-else-if="step.illustration === 'android-add'" viewBox="0 0 260 118">
                    <rect x="30" y="6" width="200" height="106" rx="12" class="art-phone" />
                    <rect x="40" y="16" width="180" height="86" rx="10" class="art-page" />
                    <rect
                      x="52"
                      y="26"
                      width="156"
                      height="18"
                      rx="9"
                      class="art-highlight"
                      stroke-dasharray="4 3"
                    />
                    <circle cx="66" cy="35" r="5" class="art-icon" />
                    <text x="78" y="39" class="art-caption strong">安装应用</text>
                    <rect x="62" y="52" width="120" height="8" rx="4" class="art-bar dim" />
                    <rect x="52" y="68" width="156" height="16" rx="8" class="art-toolbar" />
                    <circle cx="66" cy="76" r="4" class="art-bar" />
                    <text x="78" y="80" class="art-caption">添加到主屏幕</text>
                    <text x="52" y="98" class="art-caption">部分浏览器菜单名称不同</text>
                  </svg>

                  <!-- Android 确认安装 -->
                  <svg v-else-if="step.illustration === 'android-confirm'" viewBox="0 0 260 118">
                    <rect x="30" y="6" width="200" height="106" rx="12" class="art-phone" />
                    <rect x="52" y="22" width="156" height="74" rx="12" class="art-sheet" />
                    <rect x="64" y="34" width="26" height="26" rx="7" class="art-icon" />
                    <text x="100" y="46" class="art-caption strong">Omni-Tune</text>
                    <rect x="100" y="54" width="80" height="8" rx="4" class="art-bar dim" />
                    <rect x="64" y="70" width="60" height="18" rx="9" class="art-toolbar" />
                    <text x="94" y="82" text-anchor="middle" class="art-caption">取消</text>
                    <rect
                      x="132"
                      y="70"
                      width="64"
                      height="18"
                      rx="9"
                      class="art-highlight"
                      stroke-dasharray="4 3"
                    />
                    <text x="164" y="82" text-anchor="middle" class="art-caption strong">安装</text>
                  </svg>

                  <!-- 完成 -->
                  <svg v-else viewBox="0 0 260 118">
                    <rect x="30" y="6" width="200" height="106" rx="12" class="art-phone" />
                    <rect x="52" y="22" width="66" height="58" rx="14" class="art-sheet" />
                    <text x="86" y="42" text-anchor="middle" class="art-caption">12:00</text>
                    <circle cx="86" cy="56" r="13" class="art-icon" />
                    <text x="86" y="60" text-anchor="middle" class="art-letter">M</text>
                    <rect x="70" y="73" width="32" height="5" rx="2.5" class="art-bar" />
                    <text x="132" y="48" class="art-caption strong">Omni-Tune</text>
                    <rect x="132" y="56" width="82" height="7" rx="3.5" class="art-bar dim" />
                    <rect x="132" y="68" width="64" height="7" rx="3.5" class="art-bar dim" />
                    <text x="132" y="88" class="art-caption">全屏窗口 · 无地址栏</text>
                  </svg>
                </div>
              </div>
            </li>
          </ol>

          <div class="install-guide-tips">
            <div class="install-guide-tips-title">
              <Icon icon="mdi:information" width="16" height="16" />
              <span>注意事项</span>
            </div>
            <ul>
              <li v-for="tip in tips" :key="tip">{{ tip }}</li>
            </ul>
          </div>
        </div>

        <div class="install-guide-footer">
          <button class="install-guide-done" type="button" @click="close">知道了</button>
        </div>
      </div>

      <div
        v-if="previewShot"
        class="install-guide-preview"
        role="dialog"
        aria-modal="true"
        aria-label="放大查看操作截图"
        @click="closePreview"
      >
        <div class="install-guide-preview-inner" @click.stop>
          <img :src="previewShot.src" :alt="previewShot.alt" />
          <div class="install-guide-preview-bar">
            <span class="install-guide-preview-caption">{{ previewShot.alt }}</span>
            <button class="install-guide-preview-close" type="button" @click="closePreview">
              关闭
            </button>
          </div>
        </div>
      </div>
    </div>
  </Teleport>
</template>

<script setup>
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { Icon } from '@iconify/vue/offline'
import { isIOSDevice, isMobileDevice } from '../config/api'
import { PWA_ANDROID_STEPS, PWA_GUIDE_TIPS, PWA_IOS_STEPS } from '../utils/pwaInstallGuide'

const props = defineProps({
  visible: { type: Boolean, default: false },
})

const emit = defineEmits(['close'])

const detectedPlatform = () => {
  if (typeof navigator === 'undefined') return 'ios'
  if (isIOSDevice()) return 'ios'
  if (isMobileDevice()) return 'android'
  // 桌面浏览器：按 UA 关键词粗略判断，默认 iOS（Safari 分享菜单最不直观）
  const ua = String(navigator.userAgent || '')
  if (/Android/i.test(ua)) return 'android'
  return 'ios'
}

const activePlatform = ref(detectedPlatform())

watch(
  () => props.visible,
  (value) => {
    if (value) activePlatform.value = detectedPlatform()
  }
)

const platformTabs = [
  { key: 'ios', label: 'iPhone / iPad', icon: 'mdi:apple' },
  { key: 'android', label: 'Android', icon: 'mdi:android' },
]

const steps = computed(() =>
  activePlatform.value === 'android' ? PWA_ANDROID_STEPS : PWA_IOS_STEPS
)

const tips = PWA_GUIDE_TIPS

const previewShot = ref(null)

const openScreenshot = (step) => {
  if (!step?.screenshot) return
  previewShot.value = { src: step.screenshot, alt: step.screenshotAlt || step.title }
}

const closePreview = () => {
  previewShot.value = null
}

const close = () => {
  previewShot.value = null
  emit('close')
}

const handleKeydown = (event) => {
  if (event.key !== 'Escape') return
  if (previewShot.value) {
    closePreview()
    return
  }
  close()
}

watch(
  () => props.visible,
  (value) => {
    if (value) {
      previewShot.value = null
      if (typeof window !== 'undefined') window.addEventListener('keydown', handleKeydown)
    } else if (typeof window !== 'undefined') {
      window.removeEventListener('keydown', handleKeydown)
    }
  },
  { immediate: true }
)

onBeforeUnmount(() => {
  if (typeof window !== 'undefined') window.removeEventListener('keydown', handleKeydown)
})
</script>

<style scoped>
.install-guide-overlay {
  position: fixed;
  inset: 0;
  z-index: 10000;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 16px;
  background: var(--overlay-backdrop);
  backdrop-filter: blur(6px);
}

.install-guide-modal {
  width: 100%;
  max-width: 520px;
  max-height: min(86vh, 760px);
  display: flex;
  flex-direction: column;
  border-radius: 18px;
  border: 1px solid var(--border-default);
  background: var(--panel-bg-strong);
  box-shadow: 0 24px 60px rgba(0, 0, 0, 0.45);
  color: var(--text-primary);
  overflow: hidden;
}

.install-guide-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 16px 18px 12px;
  border-bottom: 1px solid var(--border-subtle);
}

.install-guide-heading {
  display: flex;
  align-items: center;
  gap: 8px;
  color: var(--primary);
}

.install-guide-heading h3 {
  margin: 0;
  font-size: 17px;
  font-weight: 700;
  color: var(--text-primary);
}

.install-guide-close {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 34px;
  height: 34px;
  border-radius: 10px;
  border: 1px solid var(--border-subtle);
  background: var(--surface-2);
  color: var(--text-secondary);
  cursor: pointer;
}

.install-guide-close:hover {
  background: var(--surface-hover);
  color: var(--text-primary);
}

.install-guide-tabs {
  display: flex;
  gap: 10px;
  padding: 12px 18px 0;
}

.install-guide-tab {
  flex: 1 1 0;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  min-height: 40px;
  padding: 8px 12px;
  border-radius: 12px;
  border: 1px solid var(--border-subtle);
  background: var(--surface-1);
  color: var(--text-secondary);
  font-size: 14px;
  cursor: pointer;
  transition:
    border-color 0.18s ease,
    background 0.18s ease,
    color 0.18s ease;
}

.install-guide-tab:hover {
  background: var(--surface-hover);
  color: var(--text-primary);
}

.install-guide-tab.active {
  border-color: var(--primary);
  background: rgba(14, 165, 233, 0.12);
  color: var(--primary);
  font-weight: 600;
}

.install-guide-body {
  flex: 1 1 auto;
  min-height: 0;
  overflow-y: auto;
  padding: 14px 18px 6px;
  overscroll-behavior: contain;
}

.install-guide-steps {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.install-guide-step {
  border: 1px solid var(--border-subtle);
  border-radius: 14px;
  background: var(--surface-1);
  padding: 12px 12px 10px;
}

.install-guide-step-head {
  display: flex;
  align-items: flex-start;
  gap: 10px;
}

.install-guide-step-no {
  flex: 0 0 auto;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 24px;
  height: 24px;
  border-radius: 50%;
  background: var(--primary);
  color: var(--text-on-accent);
  font-size: 13px;
  font-weight: 700;
  margin-top: 1px;
}

.install-guide-step-text {
  min-width: 0;
}

.install-guide-step-title {
  font-size: 14.5px;
  font-weight: 700;
  color: var(--text-primary);
  line-height: 1.35;
}

.install-guide-step-desc {
  margin-top: 4px;
  font-size: 13px;
  line-height: 1.55;
  color: var(--text-secondary);
  overflow-wrap: anywhere;
}

.install-guide-art {
  margin-top: 10px;
  border-radius: 10px;
  border: 1px solid var(--border-subtle);
  background: var(--surface-2);
  padding: 6px;
}

.install-guide-art-svg svg {
  display: block;
  width: 100%;
  height: auto;
}

.install-guide-shot-btn {
  position: relative;
  display: block;
  width: 100%;
  padding: 0;
  border: none;
  border-radius: 8px;
  background: transparent;
  cursor: zoom-in;
  overflow: hidden;
}

.install-guide-shot {
  display: block;
  width: 100%;
  height: auto;
  border-radius: 8px;
  border: 1px solid var(--border-subtle);
  background: var(--surface-1);
}

.install-guide-shot-btn:hover .install-guide-shot {
  border-color: var(--primary);
}

.install-guide-shot-zoom {
  position: absolute;
  right: 6px;
  bottom: 6px;
  display: inline-flex;
  align-items: center;
  gap: 3px;
  padding: 3px 8px;
  border-radius: 999px;
  background: rgba(15, 23, 42, 0.72);
  color: #fff;
  font-size: 11px;
  line-height: 1.2;
  pointer-events: none;
}

.install-guide-preview {
  position: fixed;
  inset: 0;
  z-index: 10001;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 16px;
  background: rgba(2, 6, 23, 0.82);
}

.install-guide-preview-inner {
  width: 100%;
  max-width: 560px;
  max-height: 88vh;
  display: flex;
  flex-direction: column;
  gap: 10px;
  border-radius: 14px;
  border: 1px solid var(--border-default);
  background: var(--panel-bg-strong);
  padding: 10px;
}

.install-guide-preview-inner img {
  display: block;
  width: 100%;
  height: auto;
  max-height: 70vh;
  object-fit: contain;
  border-radius: 10px;
  background: var(--surface-1);
}

.install-guide-preview-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.install-guide-preview-caption {
  font-size: 12.5px;
  line-height: 1.5;
  color: var(--text-secondary);
}

.install-guide-preview-close {
  flex: 0 0 auto;
  min-height: 32px;
  padding: 6px 14px;
  border-radius: 8px;
  border: 1px solid var(--border-default);
  background: var(--surface-2);
  color: var(--text-primary);
  font-size: 13px;
  cursor: pointer;
}

.install-guide-preview-close:hover {
  background: var(--surface-hover);
}

.art-frame {
  fill: var(--surface-1);
  stroke: var(--border-default);
}

.art-phone {
  fill: var(--surface-1);
  stroke: var(--border-default);
}

.art-notch {
  fill: var(--border-strong);
}

.art-page {
  fill: var(--panel-bg-strong);
  stroke: var(--border-subtle);
}

.art-toolbar {
  fill: var(--surface-3);
  stroke: var(--border-subtle);
}

.art-sheet {
  fill: var(--surface-2);
  stroke: var(--border-subtle);
}

.art-bar {
  fill: var(--text-muted);
  opacity: 0.55;
}

.art-bar.dim {
  opacity: 0.28;
}

.art-icon {
  fill: var(--primary);
}

.art-letter {
  fill: var(--text-on-accent);
  font-size: 11px;
  font-weight: 700;
  font-family:
    system-ui,
    -apple-system,
    'Segoe UI',
    sans-serif;
}

.art-caption {
  fill: var(--text-secondary);
  font-size: 10px;
  font-family:
    system-ui,
    -apple-system,
    'Segoe UI',
    sans-serif;
}

.art-caption.strong {
  fill: var(--primary);
  font-weight: 700;
  font-size: 11px;
}

.art-highlight {
  fill: rgba(14, 165, 233, 0.14);
  stroke: var(--primary);
  stroke-width: 1.5;
}

.art-arrow {
  stroke: var(--primary);
}

.art-dot {
  fill: var(--primary);
}

.install-guide-tips {
  margin-top: 14px;
  border-radius: 14px;
  border: 1px dashed var(--border-default);
  background: var(--surface-1);
  padding: 10px 12px 12px;
}

.install-guide-tips-title {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 13px;
  font-weight: 700;
  color: var(--text-primary);
  margin-bottom: 6px;
}

.install-guide-tips ul {
  margin: 0;
  padding-left: 18px;
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.install-guide-tips li {
  font-size: 12.5px;
  line-height: 1.55;
  color: var(--text-secondary);
  overflow-wrap: anywhere;
}

.install-guide-footer {
  padding: 12px 18px 16px;
  border-top: 1px solid var(--border-subtle);
  display: flex;
  justify-content: flex-end;
}

.install-guide-done {
  min-height: 40px;
  padding: 9px 22px;
  border-radius: 10px;
  border: 1px solid transparent;
  background: linear-gradient(135deg, var(--primary) 0%, #60a5fa 100%);
  color: var(--text-on-accent);
  font-size: 14px;
  font-weight: 600;
  cursor: pointer;
}

.install-guide-done:active {
  transform: scale(0.97);
}

@media (max-width: 480px) {
  .install-guide-overlay {
    padding: 10px;
    align-items: flex-end;
  }

  .install-guide-modal {
    max-height: 92vh;
    border-radius: 18px 18px 14px 14px;
  }

  .install-guide-header {
    padding: 14px 14px 10px;
  }

  .install-guide-tabs {
    padding: 10px 14px 0;
  }

  .install-guide-body {
    padding: 12px 14px 6px;
  }

  .install-guide-footer {
    padding: 10px 14px 14px;
  }
}

@media (prefers-reduced-motion: reduce) {
  .install-guide-tab,
  .install-guide-done {
    transition: none;
  }
}
</style>
