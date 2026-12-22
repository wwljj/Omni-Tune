import axios from 'axios';
import { API_BASE_URL } from '../config/api';

const lyricsApi = {
  BASE_URL: `${API_BASE_URL}/lyrics`,

  async searchLyrics(title, artist) {
    try {
      const response = await axios.get(`${this.BASE_URL}/search`, {
        params: { title, artist }
      });
      return response.data;
    } catch (error) {

      return { success: false, message: error.message };
    }
  },

  async getLyrics(id) {
    try {
      const response = await axios.get(`${this.BASE_URL}/get`, {
        params: { id }
      });
      return response.data;
    } catch (error) {

      return { success: false, message: error.message };
    }
  },

  async parseLyrics(lrcContent) {
    try {
      const response = await axios.post(`${this.BASE_URL}/parse`, {
        lrcContent
      });
      return response.data;
    } catch (error) {

      return { success: false, message: error.message };
    }
  }
};

export default lyricsApi;
