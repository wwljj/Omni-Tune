<template>
  <div v-if="visible" class="modal-overlay" @click="close">
    <div class="modal-content" role="dialog" aria-modal="true" aria-label="登录账号" @click.stop>
      <div class="modal-header">
        <h3>登录 Omni-Tune</h3>
        <button class="close-button" @click="close" aria-label="关闭">×</button>
      </div>

      <div class="login-tabs" role="tablist" aria-label="登录方式">
        <button
          class="login-tab"
          :class="{ active: activeTab === 'bilibili' }"
          role="tab"
          :aria-selected="activeTab === 'bilibili'"
          @click="switchTab('bilibili')"
        >
          <Icon icon="mdi:account-music" width="18" height="18" />
          B 站扫码
          <span class="tab-badge">推荐</span>
        </button>
        <button
          class="login-tab"
          :class="{ active: activeTab === 'account' }"
          role="tab"
          :aria-selected="activeTab === 'account'"
          @click="switchTab('account')"
        >
          <Icon icon="mdi:account-outline" width="18" height="18" />
          邮箱密码
        </button>
      </div>

      <div class="modal-body">
        <template v-if="activeTab === 'bilibili'">
          <div v-if="loading" class="loading">
            <p>正在获取二维码...</p>
          </div>
          <div v-else-if="qrCodeUrl" class="qrcode-container">
            <qrcode :value="qrCodeUrl" :size="200" level="H" />
            <p class="login-tip">{{ loginStatusText }}</p>
            <button v-if="showRefreshButton" class="refresh-button" @click="getQrCode">
              刷新二维码
            </button>
          </div>
          <div v-else class="initial-state">
            <p>点击下方按钮获取登录二维码</p>
            <button class="login-button" @click="getQrCode">获取二维码</button>
          </div>
        </template>

        <template v-else>
          <div class="account-panel">
            <div class="account-intro">
              <Icon icon="mdi:account-outline" width="40" height="40" class="account-icon" />
              <p class="account-title">用邮箱和密码创建自己的账号</p>
              <p class="account-tip">
                账号只保存在本站，用于跨设备同步歌单、收藏、播放历史等数据。首次使用请先注册。
              </p>
            </div>

            <div class="account-fields">
              <label class="field-label" for="account-email">邮箱</label>
              <input
                id="account-email"
                v-model="accountEmail"
                class="field-input"
                type="email"
                placeholder="name@example.com"
                autocomplete="email"
                :disabled="accountBusy"
              />
              <label class="field-label" for="account-password">密码（至少 8 位）</label>
              <input
                id="account-password"
                v-model="accountPassword"
                class="field-input"
                type="password"
                placeholder="至少 8 位"
                autocomplete="current-password"
                :disabled="accountBusy"
                @keyup.enter="handleAccountLogin"
              />
              <label class="field-label" for="account-username">昵称（可选，仅注册时使用）</label>
              <input
                id="account-username"
                v-model="accountUsername"
                class="field-input"
                type="text"
                maxlength="24"
                placeholder="例如：小明"
                autocomplete="nickname"
                :disabled="accountBusy"
              />
            </div>

            <p v-if="accountMessage" class="account-message" :class="accountMessageTone">
              {{ accountMessage }}
            </p>

            <div class="account-actions">
              <button class="login-button" :disabled="accountBusy" @click="handleAccountLogin">
                <Icon icon="mdi:login" width="18" height="18" />
                {{ accountBusy ? '请稍候…' : '登录' }}
              </button>
              <button
                class="register-button"
                :disabled="accountBusy"
                @click="handleAccountRegister"
              >
                <Icon icon="mdi:account-plus-outline" width="18" height="18" />
                {{ accountBusy ? '请稍候…' : '注册新账号' }}
              </button>
            </div>
          </div>
        </template>
      </div>
    </div>
  </div>
</template>

<script setup>
import { ref, onUnmounted } from 'vue'
import Qrcode from 'qrcode.vue'
import { Icon } from '@iconify/vue/offline'
import http from '../api/http'
import authApi from '../api/auth'
import { API_BASE_URL } from '../config/api'

defineProps({
  visible: {
    type: Boolean,
    default: false,
  },
})

const emit = defineEmits(['close', 'login-success'])

const activeTab = ref('bilibili')

const qrCodeUrl = ref('')
const oauthKey = ref('')
const loading = ref(false)
const loginStatusText = ref('请使用B站App扫码')
const showRefreshButton = ref(false)
let pollingInterval = null

const accountBusy = ref(false)
const accountEmail = ref('')
const accountPassword = ref('')
const accountUsername = ref('')
const accountMessage = ref('')
const accountMessageTone = ref('info')

const setAccountMessage = (text, tone = 'info') => {
  accountMessage.value = text
  accountMessageTone.value = tone
}

const switchTab = (tab) => {
  if (activeTab.value === tab) {
    return
  }
  activeTab.value = tab
  if (tab !== 'bilibili' && pollingInterval) {
    clearInterval(pollingInterval)
    pollingInterval = null
  }
}

const getRequestErrorMessage = (error, fallback) =>
  error?.response?.data?.message || error?.response?.data?.error || error?.message || fallback

const handleAccountLogin = async () => {
  if (accountBusy.value) return
  const email = accountEmail.value.trim()
  const password = accountPassword.value
  if (!email) {
    setAccountMessage('请输入邮箱地址', 'error')
    return
  }
  if (!password) {
    setAccountMessage('请输入密码', 'error')
    return
  }
  accountBusy.value = true
  setAccountMessage('', 'info')
  try {
    const result = await authApi.login({ email, password })
    if (result?.success) {
      accountBusy.value = false
      setAccountMessage(result.message || '登录成功', 'success')
      emit('login-success', result.data)
      close()
      return
    }
    setAccountMessage(result?.message || '登录失败', 'error')
  } catch (error) {
    setAccountMessage(getRequestErrorMessage(error, '登录失败，请重试'), 'error')
  } finally {
    accountBusy.value = false
  }
}

const handleAccountRegister = async () => {
  if (accountBusy.value) return
  const email = accountEmail.value.trim()
  const password = accountPassword.value
  if (!email) {
    setAccountMessage('请输入邮箱地址', 'error')
    return
  }
  if (!password) {
    setAccountMessage('请输入密码', 'error')
    return
  }
  accountBusy.value = true
  setAccountMessage('', 'info')
  try {
    const result = await authApi.register({
      email,
      password,
      username: accountUsername.value.trim(),
    })
    if (result?.success) {
      accountBusy.value = false
      setAccountMessage(result.message || '注册成功', 'success')
      emit('login-success', result.data)
      close()
      return
    }
    setAccountMessage(result?.message || '注册失败', 'error')
  } catch (error) {
    setAccountMessage(getRequestErrorMessage(error, '注册失败，请重试'), 'error')
  } finally {
    accountBusy.value = false
  }
}

// 获取二维码
const getQrCode = async () => {
  loading.value = true
  loginStatusText.value = '请使用B站App扫码'
  showRefreshButton.value = false

  try {
    const response = await http.get(`${API_BASE_URL}/bilibili/qrcode`)

    if (response.data.success) {
      qrCodeUrl.value = response.data.url
      oauthKey.value = response.data.oauthKey
      startPolling()
    } else {
      loginStatusText.value = '获取二维码失败，请重试！'
      showRefreshButton.value = true
    }
  } catch (error) {
    loginStatusText.value = '网络错误，请重试'
    showRefreshButton.value = true
  } finally {
    loading.value = false
  }
}

// 开始轮询登录状态
const startPolling = () => {
  // 清除之前的轮询
  if (pollingInterval) {
    clearInterval(pollingInterval)
  }

  // 2秒轮询一次
  pollingInterval = setInterval(async () => {
    try {
      const response = await http.get(`${API_BASE_URL}/bilibili/check-login`, {
        params: {
          oauthKey: oauthKey.value,
        },
      })

      if (response.data.success) {
        // 登录成功
        loginStatusText.value = '登录成功！'
        clearInterval(pollingInterval)

        // 延迟关闭弹窗，让用户看到成功提示
        setTimeout(() => {
          emit('login-success')
          close()
        }, 1500)
      } else {
        // 更新状态提示
        loginStatusText.value = response.data.message

        // 如果二维码过期，显示刷新按钮
        if (response.data.message === '二维码过期') {
          clearInterval(pollingInterval)
          showRefreshButton.value = true
        }
      }
    } catch (error) {
      clearInterval(pollingInterval)
      loginStatusText.value = '网络错误，请重试'
      showRefreshButton.value = true
    }
  }, 2000)
}

// 关闭弹窗
const close = () => {
  // 清除轮询
  if (pollingInterval) {
    clearInterval(pollingInterval)
    pollingInterval = null
  }

  // 重置状态
  qrCodeUrl.value = ''
  oauthKey.value = ''
  loading.value = false
  loginStatusText.value = '等待扫码登录...'
  showRefreshButton.value = false
  accountBusy.value = false
  accountMessage.value = ''

  emit('close')
}

// 组件卸载时清除轮询
onUnmounted(() => {
  if (pollingInterval) {
    clearInterval(pollingInterval)
  }
})
</script>

<style scoped>
.modal-overlay {
  position: fixed;
  top: 0;
  left: 0;
  right: 0;
  bottom: 0;
  background-color: var(--overlay-backdrop);
  display: flex;
  justify-content: center;
  align-items: center;
  z-index: 1000;
  padding: 16px;
}

.modal-content {
  background-color: var(--panel-bg-strong);
  color: var(--text-primary);
  border: 1px solid var(--border-default);
  border-radius: 16px;
  padding: 20px;
  width: 100%;
  max-width: 420px;
  max-height: 90vh;
  overflow-y: auto;
  box-shadow: 0 12px 32px rgba(0, 0, 0, 0.25);
}

.modal-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 14px;
  padding-bottom: 10px;
  border-bottom: 1px solid var(--border-subtle);
}

.modal-header h3 {
  margin: 0;
  font-size: 18px;
  font-weight: 600;
  color: var(--text-primary);
}

.close-button {
  background: none;
  border: none;
  font-size: 24px;
  cursor: pointer;
  color: var(--text-muted);
  padding: 0;
  width: 30px;
  height: 30px;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: 6px;
  transition: all 0.2s;
}

.close-button:hover {
  background-color: var(--surface-2);
  color: var(--text-primary);
}

.login-tabs {
  display: flex;
  gap: 8px;
  margin-bottom: 16px;
}

.login-tab {
  flex: 1 1 0;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  min-height: 40px;
  padding: 8px 10px;
  border-radius: 10px;
  border: 1px solid var(--border-subtle);
  background: var(--surface-1);
  color: var(--text-secondary);
  font-size: 14px;
  cursor: pointer;
  transition:
    background 0.2s ease,
    border-color 0.2s ease,
    color 0.2s ease;
}

.login-tab:hover {
  background: var(--surface-hover);
  color: var(--text-primary);
}

.login-tab.active {
  border-color: var(--primary);
  background: rgba(14, 165, 233, 0.12);
  color: var(--primary);
  font-weight: 600;
}

.tab-badge {
  display: inline-flex;
  align-items: center;
  padding: 1px 6px;
  border-radius: 999px;
  background: rgba(14, 165, 233, 0.16);
  color: var(--primary);
  font-size: 11px;
  font-weight: 600;
  line-height: 1.5;
}

.modal-body {
  text-align: center;
}

.account-panel {
  text-align: left;
}

.account-intro {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 6px;
  padding: 6px 0 14px;
  text-align: center;
}

.account-icon {
  color: var(--primary);
}

.account-title {
  margin: 0;
  font-size: 15px;
  font-weight: 600;
  color: var(--text-primary);
}

.account-tip {
  margin: 0;
  font-size: 12px;
  line-height: 1.6;
  color: var(--text-muted);
}

.account-fields {
  display: flex;
  flex-direction: column;
  gap: 6px;
  margin-bottom: 12px;
}

.field-label {
  font-size: 12px;
  color: var(--text-muted);
}

.field-input {
  width: 100%;
  min-height: 40px;
  padding: 9px 12px;
  margin-bottom: 6px;
  border-radius: 10px;
  border: 1px solid var(--border-default);
  background: var(--surface-1);
  color: var(--text-primary);
  font-size: 14px;
  box-sizing: border-box;
}

.field-input:focus {
  outline: none;
  border-color: var(--primary);
}

.account-message {
  margin: 0 0 12px;
  font-size: 13px;
  line-height: 1.5;
  padding: 8px 12px;
  border-radius: 8px;
}

.account-message.info {
  background: var(--surface-2);
  color: var(--text-secondary);
}

.account-message.error {
  background: rgba(239, 68, 68, 0.12);
  color: #dc2626;
}

.account-message.success {
  background: rgba(22, 163, 74, 0.12);
  color: #16a34a;
}

.account-actions {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.login-button,
.register-button {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  min-height: 42px;
  padding: 10px 18px;
  border-radius: 10px;
  border: none;
  cursor: pointer;
  font-size: 14px;
  font-weight: 600;
  transition:
    background 0.2s ease,
    transform 0.12s ease;
}

.login-button {
  background: linear-gradient(135deg, var(--primary), #60a5fa);
  color: var(--text-on-accent);
}

.login-button:hover:not(:disabled) {
  filter: brightness(1.05);
}

.register-button {
  background: var(--surface-2);
  border: 1px solid var(--border-default);
  color: var(--text-primary);
}

.register-button:hover:not(:disabled) {
  background: var(--surface-hover);
}

.login-button:active:not(:disabled),
.register-button:active:not(:disabled) {
  transform: scale(0.98);
}

.login-button:disabled,
.register-button:disabled {
  opacity: 0.55;
  cursor: not-allowed;
}

.loading {
  padding: 40px 0;
}

.loading p {
  color: var(--text-secondary);
  font-size: 14px;
}

.qrcode-container {
  padding: 20px 0;
}

.qrcode-container :deep(canvas),
.qrcode-container :deep(img) {
  background: #ffffff;
  padding: 8px;
  border-radius: 8px;
}

.login-tip {
  margin-top: 20px;
  font-size: 14px;
  color: var(--text-secondary);
  line-height: 1.5;
}

.refresh-button {
  margin-top: 20px;
  padding: 8px 20px;
  background-color: var(--primary);
  color: var(--text-on-accent);
  border: none;
  border-radius: 6px;
  cursor: pointer;
  font-size: 14px;
  transition: all 0.3s;
}

.refresh-button:hover {
  background-color: var(--primary-dark);
}

.initial-state {
  padding: 40px 0;
}

.initial-state p {
  margin-bottom: 20px;
  color: var(--text-secondary);
  font-size: 14px;
}
</style>
