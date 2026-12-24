import http from './http'
import { API_BASE_URL } from '../config/api'

const lyricsApi = {
  BASE_URL: `${API_BASE_URL}/lyrics`,
  SOURCES: [
    { value: 'lrclib', label: 'LRCLIB' },
    { value: 'netease', label: '网易云' },
  ],

  async searchLyrics(title, artist, source = 'lrclib', duration = 0) {
    try {
      const response = await http.get(`${this.BASE_URL}/search`, {
        params: { title, artist, source, duration },
      })
      return response.data
    } catch (error) {
      return { success: false, message: error.message }
    }
  },

  async getLyrics(id, source = 'lrclib', meta = {}) {
    try {
      const response = await http.get(`${this.BASE_URL}/get`, {
        params: { id, source, ...meta },
      })
      return response.data
    } catch (error) {
      return { success: false, message: error.message }
    }
  },

  async parseLyrics(lrcContent) {
    try {
      const response = await http.post(`${this.BASE_URL}/parse`, {
        lrcContent,
      })
      return response.data
    } catch (error) {
      return { success: false, message: error.message }
    }
  },
}

export default lyricsApi
