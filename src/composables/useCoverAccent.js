import { watch } from 'vue'
import { getProxyUrl } from '../utils/media'
import { extractAccentFromImage } from '../utils/coverColor'
import { applyAccentPalette, getFollowCoverAccent } from '../utils/theme'
import { API_BASE_URL } from '../config/api'

// 当开启「封面跟随」时，跟随当前曲目封面自动切换主题强调色；
// 关闭时不做任何事（主题色由预设/设置页控制）。
const buildAccentUrlCandidates = (coverUrl) => {
  const candidates = []
  const direct = getProxyUrl(coverUrl)
  if (direct) candidates.push(direct)
  // 跨域图片可能污染 canvas：再试一次同源图片代理（服务端带 CORS 头）
  const absolute = coverUrl.startsWith('//') ? `https:${coverUrl}` : coverUrl
  if (
    /^https?:\/\//i.test(absolute) &&
    direct !== `${API_BASE_URL}/proxy/image?url=${encodeURIComponent(absolute)}`
  ) {
    candidates.push(`${API_BASE_URL}/proxy/image?url=${encodeURIComponent(absolute)}`)
  }
  return candidates
}

export const useCoverAccent = (audioStore) => {
  let requestToken = 0
  let lastUrl = ''

  const applyFromTrack = async (track) => {
    if (!getFollowCoverAccent()) {
      return
    }
    const coverUrl = track?.cover
    if (!coverUrl || coverUrl === lastUrl) {
      return
    }
    lastUrl = coverUrl
    const token = ++requestToken
    let palette = null
    for (const candidate of buildAccentUrlCandidates(coverUrl)) {
      palette = await extractAccentFromImage(candidate)
      if (token !== requestToken) return
      if (palette) break
    }
    if (token !== requestToken) return
    applyAccentPalette(palette)
  }

  watch(
    () => audioStore.currentAudio,
    (track) => {
      if (!track) return
      if (!getFollowCoverAccent()) {
        lastUrl = ''
        return
      }
      void applyFromTrack(track)
    },
    { immediate: true }
  )
}
