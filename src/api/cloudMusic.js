import axios from 'axios'
import { API_BASE_URL, getCloudMusicStreamUrl } from '../config/api'
import { getStoredUserId } from '../utils/userInfoStorage'

const CLOUD_MUSIC_LIST_CACHE_MS = 20 * 1000
let cachedListResponse = null
let cachedListAt = 0
let cachedListUserId = ''
let pendingListRequest = null
let pendingListUserId = ''

const getCurrentUserId = () => getStoredUserId()

const getRequestConfig = () => {
  const userId = getCurrentUserId()

  return {
    withCredentials: true,
    headers: userId
      ? {
          'x-user-id': userId,
        }
      : {},
  }
}

const normalizeCloudTrack = (track) => {
  if (!track || typeof track !== 'object') {
    return track
  }

  const cloudTrackId = track.cloudTrackId || track.id

  return {
    ...track,
    cloudTrackId,
    isCloud: true,
    audioUrl: getCloudMusicStreamUrl(cloudTrackId),
  }
}

const normalizeCloudTrackList = (tracks = []) =>
  Array.isArray(tracks) ? tracks.map((track) => normalizeCloudTrack(track)) : []

const getCachedListResponse = (userId) => {
  if (
    cachedListResponse &&
    cachedListUserId === String(userId || '') &&
    Date.now() - cachedListAt < CLOUD_MUSIC_LIST_CACHE_MS
  ) {
    return cachedListResponse
  }

  return null
}

const setCachedListResponse = (response, userId) => {
  cachedListResponse = response
  cachedListAt = Date.now()
  cachedListUserId = String(userId || '')
}

const getCachedTrackResponse = (trackId, userId = getCurrentUserId()) => {
  const cachedResponse = getCachedListResponse(userId)
  if (!cachedResponse?.success || !Array.isArray(cachedResponse.data)) {
    return null
  }

  const normalizedTrackId = String(trackId || '')
  if (!normalizedTrackId) {
    return null
  }

  return (
    cachedResponse.data.find(
      (track) =>
        String(track?.id || '') === normalizedTrackId ||
        String(track?.cloudTrackId || '') === normalizedTrackId
    ) || null
  )
}

const cloudMusicApi = {
  BASE_URL: `${API_BASE_URL}/cloud-music`,

  invalidateListCache() {
    cachedListResponse = null
    cachedListAt = 0
    cachedListUserId = ''
    pendingListRequest = null
    pendingListUserId = ''
  },

  setListCache(data, userId = getCurrentUserId()) {
    const normalizedData = normalizeCloudTrackList(data)
    setCachedListResponse(
      {
        success: true,
        data: normalizedData,
      },
      userId
    )
  },

  getCachedTrack(trackId, userId = getCurrentUserId()) {
    return getCachedTrackResponse(trackId, userId)
  },

  async getList(options = {}) {
    const { force = false } = options
    const userId = getCurrentUserId()

    if (!force) {
      const cachedResponse = getCachedListResponse(userId)
      if (cachedResponse) {
        return cachedResponse
      }

      if (pendingListRequest && pendingListUserId === String(userId || '')) {
        return pendingListRequest
      }
    }

    const requestPromise = (async () => {
      try {
        const response = await axios.get(`${this.BASE_URL}/list`, getRequestConfig())
        const normalizedResponse = {
          ...response.data,
          data: normalizeCloudTrackList(response.data?.data),
        }
        setCachedListResponse(normalizedResponse, userId)
        return normalizedResponse
      } catch (error) {
        return {
          success: false,
          message: error.response?.data?.error || error.message || '获取云端音乐失败',
        }
      } finally {
        if (pendingListRequest === requestPromise) {
          pendingListRequest = null
          pendingListUserId = ''
        }
      }
    })()

    pendingListRequest = requestPromise
    pendingListUserId = String(userId || '')

    return requestPromise
  },

  async upload(file, metadata = {}, onProgress = null) {
    const userId = getCurrentUserId()
    const requestConfig = getRequestConfig()
    const formData = new FormData()
    formData.append('file', file)
    formData.append('title', metadata.title || '')
    formData.append('artist', metadata.artist || '')
    formData.append('duration', String(metadata.duration || 0))
    formData.append('cover', metadata.cover || '')

    try {
      const response = await axios.post(`${this.BASE_URL}/upload`, formData, {
        ...requestConfig,
        headers: {
          ...(requestConfig.headers || {}),
          'Content-Type': 'multipart/form-data',
        },
        onUploadProgress: typeof onProgress === 'function'
          ? (event) => {
              if (!event.total) {
                return
              }
              onProgress(Math.round((event.loaded / event.total) * 100))
            }
          : undefined,
      })

      const normalizedTrack = normalizeCloudTrack(response.data?.data)

      if (!response.data?.skipped && normalizedTrack) {
        const cachedResponse = getCachedListResponse(userId)
        if (cachedResponse?.success) {
          this.setListCache(
            [...cachedResponse.data, normalizedTrack],
            userId
          )
        } else {
          this.invalidateListCache()
        }
      }

      return {
        ...response.data,
        data: normalizedTrack,
      }
    } catch (error) {
      return {
        success: false,
        message: error.response?.data?.error || error.message || '上传云端音乐失败',
      }
    }
  },

  async remove(trackId) {
    const userId = getCurrentUserId()
    try {
      const response = await axios.delete(`${this.BASE_URL}/${encodeURIComponent(trackId)}`, getRequestConfig())
      if (response.data?.success) {
        const cachedResponse = getCachedListResponse(userId)
        if (cachedResponse?.success) {
          this.setListCache(
            cachedResponse.data.filter((track) => track.id !== trackId),
            userId
          )
        } else {
          this.invalidateListCache()
        }
      }
      return response.data
    } catch (error) {
      return {
        success: false,
        message: error.response?.data?.error || error.message || '删除云端音乐失败',
      }
    }
  },

  async repair(trackId) {
    const userId = getCurrentUserId()
    try {
      const response = await axios.post(
        `${this.BASE_URL}/repair/${encodeURIComponent(trackId)}`,
        {},
        getRequestConfig()
      )

      const normalizedTrack = normalizeCloudTrack(response.data?.data)
      const cachedResponse = getCachedListResponse(userId)
      if (cachedResponse?.success && normalizedTrack) {
        this.setListCache(
          cachedResponse.data.map((track) =>
            track.id === normalizedTrack.id ? normalizedTrack : track
          ),
          userId
        )
      }

      return {
        ...response.data,
        data: normalizedTrack,
      }
    } catch (error) {
      return {
        success: false,
        message: error.response?.data?.error || error.message || '修复云端音乐失败',
      }
    }
  },

  async prepare(trackId) {
    const userId = getCurrentUserId()
    try {
      const response = await axios.post(
        `${this.BASE_URL}/prepare/${encodeURIComponent(trackId)}`,
        {},
        getRequestConfig()
      )

      const normalizedTrack = normalizeCloudTrack(response.data?.data)
      const cachedResponse = getCachedListResponse(userId)
      if (cachedResponse?.success && normalizedTrack) {
        this.setListCache(
          cachedResponse.data.map((track) =>
            track.id === normalizedTrack.id ? normalizedTrack : track
          ),
          userId
        )
      }

      return {
        ...response.data,
        data: normalizedTrack,
      }
    } catch (error) {
      return {
        success: false,
        message: error.response?.data?.error || error.message || '准备云端播放文件失败',
      }
    }
  },
}

export default cloudMusicApi
