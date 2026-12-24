import http from './http'
import { API_BASE_URL } from '../config/api'

export const DEFAULT_LYRICS_SOURCE = 'netease'

const lyricsApi = {
  BASE_URL: `${API_BASE_URL}/lyrics`,
  DEFAULT_SOURCE: DEFAULT_LYRICS_SOURCE,
  SOURCES: [
    { value: 'netease', label: '网易云' },
    { value: 'lrclib', label: 'LRCLIB' },
  ],

  async searchLyrics(title, artist, source = DEFAULT_LYRICS_SOURCE, duration = 0) {
    try {
      const response = await http.get(`${this.BASE_URL}/search`, {
        params: { title, artist, source, duration },
      })
      return response.data
    } catch (error) {
      return { success: false, message: error.message }
    }
  },

  async getLyrics(id, source = DEFAULT_LYRICS_SOURCE, meta = {}) {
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
