import { useAudioStore } from '../stores/audio'
import downloadApi from '../api/download'
import { getTrackLink, normalizeTrack } from '../utils/track'
import { showErrorToast } from '../utils/error'
import { toastInfo, toastSuccess, toastWarning } from '../utils/toast'
import { copyTextToClipboard } from '../utils/clipboard'

export function useTrackActions(options = {}) {
  const audioStore = useAudioStore()
  const { openAddToPlaylistMenu } = options

  const toPlayableTrack = (track, normalizeOptions = {}) =>
    normalizeTrack(track, normalizeOptions)

  const addToQueue = (track, normalizeOptions = {}) => {
    audioStore.addToQueue(toPlayableTrack(track, normalizeOptions))
    toastSuccess('已添加到播放队列')
  }

  const addToQueueNext = (track, normalizeOptions = {}) => {
    audioStore.addToQueueNext(toPlayableTrack(track, normalizeOptions))
    toastSuccess('已设为下一首播放')
  }

  const addToPlaylist = (track, normalizeOptions = {}) => {
    if (!openAddToPlaylistMenu) {
      toastWarning('当前页面暂不支持添加到歌单')
      return
    }

    if (Array.isArray(track)) {
      const normalizedTracks = track
        .filter(Boolean)
        .map((item) => toPlayableTrack(item, normalizeOptions))

      if (normalizedTracks.length === 0) {
        toastWarning('没有可添加的歌曲')
        return
      }

      openAddToPlaylistMenu(normalizedTracks)
      return
    }

    openAddToPlaylistMenu(toPlayableTrack(track, normalizeOptions))
  }

  const toggleFavorite = (track, normalizeOptions = {}) => {
    return audioStore.toggleFavorite(toPlayableTrack(track, normalizeOptions))
  }

  const copyLink = async (track) => {
    const url = getTrackLink(track)

    if (!url) {
      toastWarning('该歌曲没有 BV 号，无法复制链接')
      return false
    }

    try {
      await copyTextToClipboard(url)
      toastSuccess('链接已复制到剪贴板')
      return true
    } catch (error) {
      showErrorToast(error, `复制失败，请手动复制: ${url}`)
      return false
    }
  }

  const downloadTrack = async (track) => {
    if (track.isLocal) {
      toastInfo('本地音乐无需再次下载')
      return { success: false, message: '本地音乐无需下载' }
    }

    try {
      const result = await downloadApi.downloadAudio(track)

      if (result.success) {
        toastSuccess('已添加到下载队列')
        return result
      }

      throw new Error(result.message || '添加下载任务失败')
    } catch (error) {
      showErrorToast(error, '下载失败')
      return { success: false, message: error.message }
    }
  }

  return {
    addToQueue,
    addToQueueNext,
    addToPlaylist,
    toggleFavorite,
    copyLink,
    downloadTrack,
    toPlayableTrack,
  }
}
