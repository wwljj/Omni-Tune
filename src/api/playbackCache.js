import http from './http'
import { API_BASE_URL } from '../config/api'
import { resolveServerStreamUrl } from '../utils/streamUrl'
import { getStoredUserId } from '../utils/userInfoStorage'

const normalizePlaybackCacheResponse = (payload) => {
  if (!payload || typeof payload !== 'object') {
    return payload
  }

  const data = payload.data
  if (!data || typeof data !== 'object' || !data.streamUrl) {
    return payload
  }

  return {
    ...payload,
    data: {
      ...data,
      streamUrl: resolveServerStreamUrl(data.streamUrl, API_BASE_URL),
    },
  }
}

const getRequestConfig = () => ({
  withCredentials: true,
})

const playbackCacheApi = {
  BASE_URL: `${API_BASE_URL}/playback-cache`,

  async prepare(track) {
    try {
      const response = await http.post(`${this.BASE_URL}/prepare`, track, getRequestConfig())
      return normalizePlaybackCacheResponse(response.data)
    } catch (error) {
      return {
        success: false,
        message: error.response?.data?.message || error.message,
      }
    }
  },

  async getStatus(cacheId) {
    if (!cacheId) {
      return {
        success: false,
        message: '缺少播放缓存ID',
      }
    }

    try {
      const response = await http.get(
        `${this.BASE_URL}/status/${encodeURIComponent(cacheId)}`,
        getRequestConfig()
      )
      return normalizePlaybackCacheResponse(response.data)
    } catch (error) {
      return {
        success: false,
        message: error.response?.data?.message || error.message,
      }
    }
  },
  async clear() {
    if (!getStoredUserId()) {
      return {
        success: false,
        message: '请先登录后再清空服务端播放缓存',
      }
    }

    try {
      const response = await http.delete(this.BASE_URL, getRequestConfig())
      return response.data || { success: false }
    } catch (error) {
      return {
        success: false,
        message: error.response?.data?.message || error.message,
      }
    }
  },
}

export default playbackCacheApi
