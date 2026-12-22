import axios from 'axios'
import { API_BASE_URL } from '../config/api'
import { getStoredUserId } from '../utils/userInfoStorage'

const getRequestConfig = () => {
  const userId = getStoredUserId()

  return {
    withCredentials: true,
    headers: userId
      ? {
          'x-user-id': userId,
        }
      : {},
  }
}

const playbackCacheApi = {
  BASE_URL: `${API_BASE_URL}/playback-cache`,

  async prepare(track) {
    try {
      const response = await axios.post(
        `${this.BASE_URL}/prepare`,
        track,
        getRequestConfig()
      )
      return response.data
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
      const response = await axios.get(
        `${this.BASE_URL}/status/${encodeURIComponent(cacheId)}`,
        getRequestConfig()
      )
      return response.data
    } catch (error) {
      return {
        success: false,
        message: error.response?.data?.message || error.message,
      }
    }
  },
}

export default playbackCacheApi
