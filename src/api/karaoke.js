import axios from 'axios'
import { API_BASE_URL, normalizeDownloadUrl } from '../config/api'
import { getStoredUserId } from '../utils/userInfoStorage'

const normalizeKaraokeTask = (task) => {
  if (!task || typeof task !== 'object') {
    return task
  }

  return {
    ...task,
    assets: task.assets
      ? {
          ...task.assets,
          instrumentalUrl: normalizeDownloadUrl(task.assets.instrumentalUrl),
          vocalsUrl: normalizeDownloadUrl(task.assets.vocalsUrl),
          guideUrl: normalizeDownloadUrl(task.assets.guideUrl),
        }
      : null,
  }
}

const karaokeApi = {
  BASE_URL: `${API_BASE_URL}/karaoke`,

  getRequestConfig() {
    const userId = getStoredUserId()

    return {
      withCredentials: true,
      headers: userId
        ? {
            'x-user-id': userId,
          }
        : {},
    }
  },

  async getProviders() {
    try {
      const response = await axios.get(
        `${this.BASE_URL}/providers`,
        this.getRequestConfig()
      )
      return {
        ...response.data,
        providers: response.data?.providers || null,
      }
    } catch (error) {
      return { success: false, message: error.message }
    }
  },

  async getPitchTemplate(payload = {}) {
    try {
      const response = await axios.post(
        `${this.BASE_URL}/pitch-template`,
        payload,
        this.getRequestConfig()
      )
      return response.data
    } catch (error) {
      return { success: false, message: error.message }
    }
  },

  async getDownloadKaraokeStatus(downloadTaskId) {
    try {
      const response = await axios.get(
        `${this.BASE_URL}/download/${downloadTaskId}`,
        this.getRequestConfig()
      )
      return {
        ...response.data,
        data: normalizeKaraokeTask(response.data?.data),
        providers: response.data?.providers || null,
      }
    } catch (error) {
      return { success: false, message: error.message }
    }
  },

  async generateDownloadKaraoke(downloadTaskId, options = {}) {
    try {
      const response = await axios.post(
        `${this.BASE_URL}/download/${downloadTaskId}/generate`,
        options,
        this.getRequestConfig()
      )

      return {
        ...response.data,
        data: normalizeKaraokeTask(response.data?.data),
        providers: response.data?.providers || null,
      }
    } catch (error) {
      return { success: false, message: error.message }
    }
  },
}

export default karaokeApi
