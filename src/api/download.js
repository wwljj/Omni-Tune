import axios from 'axios';
import { API_BASE_URL, normalizeDownloadUrl } from '../config/api';
import bilibiliApi from './bilibili';
import { getTrackBvid, normalizeTrack } from '../utils/track';
import { getStoredUserId } from '../utils/userInfoStorage';

const normalizeDownloadTask = (task) => {
  if (!task || typeof task !== 'object') {
    return task
  }

  const normalizedDownloadUrl = normalizeDownloadUrl(task.downloadUrl, task.filename)

  return {
    ...task,
    downloadUrl: normalizedDownloadUrl,
  }
}

const normalizeDownloadResponse = (payload) => {
  if (!payload || typeof payload !== 'object' || !('data' in payload)) {
    return payload
  }

  if (Array.isArray(payload.data)) {
    return {
      ...payload,
      data: payload.data.map((task) => normalizeDownloadTask(task)),
    }
  }

  return {
    ...payload,
    data: normalizeDownloadTask(payload.data),
  }
}

const downloadApi = {
  BASE_URL: `${API_BASE_URL}/download`,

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

  async addDownload(audioData) {
    try {
      const response = await axios.post(
        `${this.BASE_URL}/add`,
        audioData,
        this.getRequestConfig()
      );
      return response.data;
    } catch (error) {

      return { success: false, message: error.message };
    }
  },

  async downloadAudio(track) {
    const normalizedTrack = normalizeTrack(track)
    const bvid = getTrackBvid(track)
    const audioUrl =
      track.audioUrl ||
      track.downloadUrl ||
      (bvid ? await bilibiliApi.getAudioUrl(bvid) : null)

    if (!audioUrl) {
      throw new Error('无法获取音频链接')
    }

    return this.addDownload({
      id: normalizedTrack.id,
      title: normalizedTrack.title,
      artist: normalizedTrack.artist,
      cover: normalizedTrack.cover,
      audioUrl,
      bvid,
    })
  },

  async getDownloadStatus(taskId) {
    try {
      const response = await axios.get(
        `${this.BASE_URL}/status/${taskId}`,
        this.getRequestConfig()
      );
      return normalizeDownloadResponse(response.data);
    } catch (error) {

      return { success: false, message: error.message };
    }
  },

  async getDownloadList() {
    try {
      const response = await axios.get(`${this.BASE_URL}/list`, this.getRequestConfig());
      return normalizeDownloadResponse(response.data);
    } catch (error) {

      return { success: false, message: error.message };
    }
  },

  async cancelDownload(taskId) {
    try {
      const response = await axios.delete(
        `${this.BASE_URL}/cancel/${taskId}`,
        this.getRequestConfig()
      );
      return response.data;
    } catch (error) {

      return { success: false, message: error.message };
    }
  },

  async clearDownloads() {
    try {
      const response = await axios.delete(`${this.BASE_URL}/clear`, this.getRequestConfig());
      return response.data;
    } catch (error) {

      return { success: false, message: error.message };
    }
  },

  async getDownloadedFiles() {
    try {
      const response = await axios.get(`${this.BASE_URL}/files`, this.getRequestConfig());
      return response.data;
    } catch (error) {

      return { success: false, message: error.message };
    }
  },

  async updateDownloadTitle(taskId, newTitle) {
    try {
      const response = await axios.put(
        `${this.BASE_URL}/title/${taskId}`,
        { title: newTitle },
        this.getRequestConfig()
      );
      return normalizeDownloadResponse(response.data);
    } catch (error) {

      return { success: false, message: error.message };
    }
  },

  async deleteDownload(taskId) {
    try {
      const response = await axios.delete(
        `${this.BASE_URL}/delete/${taskId}`,
        this.getRequestConfig()
      );
      return response.data;
    } catch (error) {

      return { success: false, message: error.message };
    }
  },

  async repairDownload(taskId) {
    try {
      const response = await axios.post(
        `${this.BASE_URL}/repair/${taskId}`,
        {},
        this.getRequestConfig()
      );
      return normalizeDownloadResponse(response.data);
    } catch (error) {
      return {
        success: false,
        message: error.response?.data?.message || error.message,
      };
    }
  },

  async prepareDownload(taskId) {
    try {
      const response = await axios.post(
        `${this.BASE_URL}/prepare/${taskId}`,
        {},
        this.getRequestConfig()
      );
      return normalizeDownloadResponse(response.data);
    } catch (error) {
      return {
        success: false,
        message: error.response?.data?.message || error.message,
      };
    }
  }
};

export default downloadApi;
