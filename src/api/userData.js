import axios from 'axios'
import { API_BASE_URL } from '../config/api'
import {
  getSyncPayload,
  getSyncState,
  mergeSyncState,
  normalizeSyncStateData,
  writeSyncState,
} from '../utils/syncData'
import { getStoredUserId } from '../utils/userInfoStorage'

const getUserId = () => getStoredUserId() || null

const retryRequest = async (requestFn, maxRetries = 3, delay = 1000) => {
  for (let attempt = 0; attempt < maxRetries; attempt++) {
    try {
      return await requestFn()
    } catch (error) {
      if (attempt === maxRetries - 1) {
        throw error
      }

      await new Promise((resolve) => setTimeout(resolve, delay))
    }
  }
}

const getRequestConfig = (userId) => ({
  withCredentials: true,
  headers: {
    'x-user-id': userId,
  },
})

const fetchCloudData = async (userId) =>
  retryRequest(async () => {
    const response = await axios.get(
      `${API_BASE_URL}/user-data/sync`,
      getRequestConfig(userId)
    )

    return response.data
  })

const mergeWithCloudState = async (userId, localState) => {
  try {
    const remoteResponse = await fetchCloudData(userId)
    if (remoteResponse?.success && remoteResponse.data) {
      return mergeSyncState(localState, remoteResponse.data)
    }
  } catch {
  }

  return normalizeSyncStateData(localState)
}

const resolveNextState = async (userId, localState, options = {}) =>
  options.mergeWithCloud === false
    ? normalizeSyncStateData(localState)
    : await mergeWithCloudState(userId, localState)

const ensureLoggedInUser = (throwOnMissing = false) => {
  const userId = getUserId()

  if (!userId && throwOnMissing) {
    throw new Error('请先登录B站账号！')
  }

  return userId
}

export default {
  async syncData(
    playHistory,
    playlists,
    favorites,
    downloads,
    options = {}
  ) {
    const userId = ensureLoggedInUser(true)
    const currentState = getSyncState()
    const localState = normalizeSyncStateData({
      ...currentState,
      playHistory,
      playlists,
      favorites,
      downloads,
    })
    const nextState = await resolveNextState(userId, localState, options)
    const payload = getSyncPayload(nextState)

    const response = await axios.post(
      `${API_BASE_URL}/user-data/sync`,
      payload,
      getRequestConfig(userId)
    )

    return response.data
  },

  async getData() {
    const userId = ensureLoggedInUser(true)
    return fetchCloudData(userId)
  },

  async addPlayHistory(audio) {
    const userId = ensureLoggedInUser()
    if (!userId) {
      return { success: false, message: '未登录，数据仅保存在本地' }
    }

    const response = await axios.post(
      `${API_BASE_URL}/user-data/play-history`,
      { audio },
      getRequestConfig(userId)
    )

    return response.data
  },

  async updatePlaylists(playlists, options = {}) {
    const userId = ensureLoggedInUser()
    if (!userId) {
      return { success: false, message: '未登录，数据仅保存在本地' }
    }

    const localState = normalizeSyncStateData({
      ...getSyncState(),
      playlists,
    })
    const nextState = await resolveNextState(userId, localState, options)
    const payload = getSyncPayload(nextState)
    writeSyncState(nextState)

    return retryRequest(async () => {
      const response = await axios.post(
        `${API_BASE_URL}/user-data/playlists`,
        {
          playlists: payload.playlists,
          syncMeta: payload.syncMeta,
        },
        getRequestConfig(userId)
      )

      return response.data
    })
  },

  async updateFavorites(favorites, options = {}) {
    const userId = ensureLoggedInUser()
    if (!userId) {
      return { success: false, message: '未登录，数据仅保存在本地' }
    }

    const localState = normalizeSyncStateData({
      ...getSyncState(),
      favorites,
    })
    const nextState = await resolveNextState(userId, localState, options)
    const payload = getSyncPayload(nextState)
    writeSyncState(nextState)

    return retryRequest(async () => {
      const response = await axios.post(
        `${API_BASE_URL}/user-data/favorites`,
        {
          favorites: payload.favorites,
          syncMeta: payload.syncMeta,
        },
        getRequestConfig(userId)
      )

      return response.data
    })
  },

  async updateDownloads(downloads, options = {}) {
    const userId = ensureLoggedInUser()
    if (!userId) {
      return { success: false, message: '未登录，数据仅保存在本地' }
    }

    const localState = normalizeSyncStateData({
      ...getSyncState(),
      downloads,
    })
    const nextState = await resolveNextState(userId, localState, options)
    const payload = getSyncPayload(nextState)
    writeSyncState(nextState)

    const response = await axios.post(
      `${API_BASE_URL}/user-data/downloads`,
      {
        downloads: payload.downloads,
        syncMeta: payload.syncMeta,
      },
      getRequestConfig(userId)
    )

    return response.data
  },

  async removePlaylist(playlistId) {
    const userId = ensureLoggedInUser()
    if (!userId) {
      return { success: false, message: '未登录' }
    }
    const currentState = getSyncState()

    try {
      // Some reverse proxies reject or strip DELETE requests, while playlist updates
      // already sync reliably through POST. Reuse the existing POST-based sync path
      // so playlist removal works consistently across desktop and mobile clients.
      return await this.updatePlaylists(currentState.playlists, {
        mergeWithCloud: false,
      })
    } catch (playlistsError) {
      try {
        return await this.saveAllData(currentState, {
          mergeWithCloud: false,
        })
      } catch (syncError) {
        const primaryMessage =
          syncError?.response?.data?.message ||
          syncError?.response?.data?.error ||
          syncError?.message
        const fallbackMessage =
          playlistsError?.response?.data?.message ||
          playlistsError?.response?.data?.error ||
          playlistsError?.message

        throw new Error(
          [primaryMessage, fallbackMessage]
            .filter(Boolean)
            .join('；备用同步失败：') || '歌单删除同步失败'
        )
      }
    }
  },

  async removePlayHistory(audioId) {
    const userId = ensureLoggedInUser()
    if (!userId) {
      return { success: false, message: '未登录' }
    }

    return this.saveAllData(getSyncState(), { mergeWithCloud: true })
  },

  async clearPlayHistory() {
    const userId = ensureLoggedInUser()
    if (!userId) {
      return { success: false, message: '未登录' }
    }

    return this.saveAllData(getSyncState(), { mergeWithCloud: true })
  },

  async removeFavorite(audioId) {
    const userId = ensureLoggedInUser()
    if (!userId) {
      return { success: false, message: '未登录' }
    }

    return this.saveAllData(getSyncState(), { mergeWithCloud: true })
  },

  async clearFavorites() {
    const userId = ensureLoggedInUser()
    if (!userId) {
      return { success: false, message: '未登录' }
    }

    return this.saveAllData(getSyncState(), { mergeWithCloud: true })
  },

  async saveAllData(data, options = {}) {
    const userId = ensureLoggedInUser(true)
    const localState = normalizeSyncStateData(data)
    const nextState = await resolveNextState(userId, localState, options)
    const payload = getSyncPayload(nextState)
    writeSyncState(nextState)

    return retryRequest(async () => {
      const response = await axios.post(
        `${API_BASE_URL}/user-data/sync`,
        payload,
        getRequestConfig(userId)
      )

      return response.data
    })
  },
}
