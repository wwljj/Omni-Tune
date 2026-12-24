import { normalizeTrackSort } from '../utils/trackSort'

// 列表排序模式切换时，同步当前播放上下文的曲目顺序：
// 仅当播放上下文恰好是同一批曲目（id 集合一致）时原地重排，
// 这样按歌名/作者/时长排序后「下一首/上一首」也会跟着新顺序走。
export const usePlaybackSortOrder = (sortMode, getSortedTracks, audioStore) => {
  const handleSortModeChange = (nextSort) => {
    const normalized = normalizeTrackSort(nextSort)
    sortMode.value = normalized

    if (
      typeof getSortedTracks === 'function' &&
      typeof audioStore?.syncPlaybackContextOrder === 'function'
    ) {
      const tracks = getSortedTracks(normalized)
      if (Array.isArray(tracks) && tracks.length > 0) {
        audioStore.syncPlaybackContextOrder(tracks)
      }
    }
  }

  return { handleSortModeChange }
}
