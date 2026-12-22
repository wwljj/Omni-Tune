const DB_NAME = 'BiliAudioLocalMusic'
const STORE_NAME = 'musicFiles'
const META_STORAGE_KEY = 'local-music-meta'

let db = null

const initDB = () => {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1)

    request.onerror = () => reject(request.error)

    request.onsuccess = () => {
      db = request.result
      resolve(db)
    }

    request.onupgradeneeded = (event) => {
      const database = event.target.result
      if (!database.objectStoreNames.contains(STORE_NAME)) {
        database.createObjectStore(STORE_NAME, { keyPath: 'id' })
      }
    }
  })
}

const getDB = async () => {
  if (!db) {
    await initDB()
  }
  return db
}

const loadLocalMusicMeta = () => {
  try {
    const saved = localStorage.getItem(META_STORAGE_KEY)
    if (!saved) {
      return []
    }

    const parsed = JSON.parse(saved)
    return Array.isArray(parsed) ? parsed : []
  } catch {
    return []
  }
}

const saveLocalMusicMeta = (tracks) => {
  try {
    localStorage.setItem(META_STORAGE_KEY, JSON.stringify(tracks))
  } catch {
  }
}

const upsertLocalMusicMeta = (trackMeta) => {
  const nextTracks = [
    trackMeta,
    ...loadLocalMusicMeta().filter((item) => item?.id !== trackMeta.id),
  ]
  saveLocalMusicMeta(nextTracks)
  return nextTracks
}

export const getLocalMusicFile = async (trackId) => {
  try {
    const database = await getDB()
    return new Promise((resolve, reject) => {
      const transaction = database.transaction([STORE_NAME], 'readonly')
      const store = transaction.objectStore(STORE_NAME)
      const request = store.get(trackId)

      request.onsuccess = () => {
        if (request.result) {
          resolve(request.result.file)
        } else {
          resolve(null)
        }
      }
      request.onerror = () => reject(request.error)
    })
  } catch {
    return null
  }
}

export const saveLocalMusicFile = async (trackId, file) => {
  const database = await getDB()
  return new Promise((resolve, reject) => {
    const transaction = database.transaction([STORE_NAME], 'readwrite')
    const store = transaction.objectStore(STORE_NAME)
    const request = store.put({
      id: trackId,
      file,
    })

    request.onsuccess = () => resolve()
    request.onerror = () => reject(request.error)
  })
}

export const deleteLocalMusicFile = async (trackId) => {
  const database = await getDB()
  return new Promise((resolve, reject) => {
    const transaction = database.transaction([STORE_NAME], 'readwrite')
    const store = transaction.objectStore(STORE_NAME)
    const request = store.delete(trackId)

    request.onsuccess = () => resolve()
    request.onerror = () => reject(request.error)
  })
}

export const createLocalAudioUrl = (file) => {
  return URL.createObjectURL(file)
}

export const rebuildLocalAudioUrl = async (track) => {
  if (!track) {
    return null
  }

  const isLocalTrack = track.isLocal || (track.id && track.id.startsWith('local-'))

  if (!isLocalTrack) {
    return null
  }

  if (track.localFileUrl) {
    try {
      const testAudio = new Audio()
      testAudio.src = track.localFileUrl

      const isValid = await new Promise((resolve) => {
        testAudio.onloadedmetadata = () => resolve(true)
        testAudio.onerror = () => resolve(false)

        setTimeout(() => resolve(false), 3000)
      })

      if (isValid) {
        return track.localFileUrl
      }
    } catch {
    }
  }

  const file = await getLocalMusicFile(track.id)
  if (file) {
    return createLocalAudioUrl(file)
  }

  return null
}

export const createGeneratedTrackTitle = (title = '未命名歌曲') => {
  const safeTitle = String(title || '未命名歌曲').trim() || '未命名歌曲'
  return `作品 - ${safeTitle}`
}

export const saveGeneratedLocalTrack = async ({
  title,
  artist = 'K歌作品',
  duration = 0,
  file,
  cover = '',
}) => {
  if (!file) {
    throw new Error('缺少作品文件')
  }

  const trackId = `local-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`
  const trackMeta = {
    id: trackId,
    title: title || createGeneratedTrackTitle(),
    artist,
    cover,
    duration,
    isLocal: true,
    fileName: file.name,
    fileSize: file.size,
    fileType: file.type,
    createdAt: new Date().toISOString(),
  }

  await saveLocalMusicFile(trackId, file)
  upsertLocalMusicMeta(trackMeta)
  return trackMeta
}

export { DB_NAME, META_STORAGE_KEY, STORE_NAME, initDB, loadLocalMusicMeta, saveLocalMusicMeta }

export default {
  createGeneratedTrackTitle,
  createLocalAudioUrl,
  deleteLocalMusicFile,
  getLocalMusicFile,
  initDB,
  loadLocalMusicMeta,
  rebuildLocalAudioUrl,
  saveGeneratedLocalTrack,
  saveLocalMusicFile,
  saveLocalMusicMeta,
}
