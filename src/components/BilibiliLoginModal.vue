<template>
  <div v-if="visible"
       class="modal-overlay"
       @click="close">
    <div class="modal-content"
         @click.stop>
      <div class="modal-header">
        <h3>B站扫码登录</h3>
        <button class="close-button"
                @click="close">×</button>
      </div>
      <div class="modal-body">
        <div v-if="loading"
             class="loading">
          <p>正在获取二维码...</p>
        </div>
        <div v-else-if="qrCodeUrl"
             class="qrcode-container">
          <qrcode :value="qrCodeUrl"
                  :size="200"
                  level="H" />
          <p class="login-tip">{{ loginStatusText }}</p>
          <button v-if="showRefreshButton"
                  class="refresh-button"
                  @click="getQrCode">
            刷新二维码
          </button>
        </div>
        <div v-else
             class="initial-state">
          <p>点击下方按钮获取登录二维码</p>
          <button class="login-button"
                  @click="getQrCode">获取二维码</button>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup>
import { ref, onMounted, onUnmounted } from 'vue'
import Qrcode from 'qrcode.vue'
import axios from 'axios'
import { API_BASE_URL } from '../config/api'

const props = defineProps({
  visible: {
    type: Boolean,
    default: false,
  },
})

const emit = defineEmits(['close', 'login-success'])

const qrCodeUrl = ref('')
const oauthKey = ref('')
const loading = ref(false)
const loginStatusText = ref('请使用B站App扫码')
const showRefreshButton = ref(false)
let pollingInterval = null
// 获取二维码
const getQrCode = async () => {
  loading.value = true
  loginStatusText.value = '请使用B站App扫码'
  showRefreshButton.value = false

  try {
    const response = await axios.get(`${API_BASE_URL}/bilibili/qrcode`, {
      withCredentials: true,
    })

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
      const response = await axios.get(`${API_BASE_URL}/bilibili/check-login`, {
        params: {
          oauthKey: oauthKey.value,
        },
        withCredentials: true,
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
  }

  // 重置状态
  qrCodeUrl.value = ''
  oauthKey.value = ''
  loading.value = false
  loginStatusText.value = '等待扫码登录...'
  showRefreshButton.value = false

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
  background-color: rgba(0, 0, 0, 0.5);
  display: flex;
  justify-content: center;
  align-items: center;
  z-index: 1000;
}

.modal-content {
  background-color: white;
  border-radius: 8px;
  padding: 20px;
  width: 90%;
  max-width: 400px;
  box-shadow: 0 4px 12px rgba(0, 0, 0, 0.15);
}

.modal-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 20px;
  padding-bottom: 10px;
  border-bottom: 1px solid #e8e8e8;
}

.modal-header h3 {
  margin: 0;
  font-size: 18px;
  font-weight: 600;
  color: #333;
}

.close-button {
  background: none;
  border: none;
  font-size: 24px;
  cursor: pointer;
  color: #999;
  padding: 0;
  width: 30px;
  height: 30px;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: 4px;
  transition: all 0.3s;
}

.close-button:hover {
  background-color: #f0f0f0;
  color: #333;
}

.modal-body {
  text-align: center;
}

.loading {
  padding: 40px 0;
}

.loading p {
  color: #666;
  font-size: 14px;
}

.qrcode-container {
  padding: 20px 0;
}

.login-tip {
  margin-top: 20px;
  font-size: 14px;
  color: #666;
  line-height: 1.5;
}

.refresh-button {
  margin-top: 20px;
  padding: 8px 20px;
  background-color: #1890ff;
  color: white;
  border: none;
  border-radius: 4px;
  cursor: pointer;
  font-size: 14px;
  transition: all 0.3s;
}

.refresh-button:hover {
  background-color: #40a9ff;
}

.initial-state {
  padding: 40px 0;
}

.initial-state p {
  margin-bottom: 20px;
  color: #666;
  font-size: 14px;
}

.login-button {
  padding: 10px 30px;
  background-color: #1890ff;
  color: white;
  border: none;
  border-radius: 4px;
  cursor: pointer;
  font-size: 16px;
  transition: all 0.3s;
}

.login-button:hover {
  background-color: #40a9ff;
}
</style>
