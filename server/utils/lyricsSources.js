// 歌词来源相关的纯函数：网易云搜索结果/歌词响应归一化、LRC 翻译合并。
// 路由层只负责发请求，这里保证可以单独写单测。

const TIME_TAG_REGEX = /\[(\d{1,2}):(\d{1,2})(?:\.(\d{1,3}))?\]/g
const TRANSLATION_MARK_PREFIX = '[译]'

const getTimeTags = (line = '') => {
  const tags = []
  TIME_TAG_REGEX.lastIndex = 0
  let match
  while ((match = TIME_TAG_REGEX.exec(line)) !== null) {
    tags.push(match[0])
  }
  return tags
}

const stripTimeTags = (line = '') => String(line).replace(TIME_TAG_REGEX, '').trim()

// 把 `[00:12.34]译文` 这种纯译文 LRC 转成带 `[译]` 标记的行，供前端 parseLrcWithTranslation 对齐
const markTranslationLrc = (translationLrc = '') => {
  const marked = []
  String(translationLrc || '')
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)
    .forEach((line) => {
      const tags = getTimeTags(line)
      const text = stripTimeTags(line)
      if (!tags.length || !text) return
      marked.push(`${tags.join('')}${TRANSLATION_MARK_PREFIX}${text}`)
    })
  return marked.join('\n')
}

const mergeTranslationIntoLrc = (primaryLrc = '', translationLrc = '') => {
  const primary = String(primaryLrc || '').trim()
  const marked = markTranslationLrc(translationLrc)
  if (!marked) return primary
  return primary ? `${primary}\n${marked}` : marked
}

const lrcToPlainText = (lrcContent = '') =>
  String(lrcContent || '')
    .split('\n')
    .map((line) => stripTimeTags(line))
    .filter(Boolean)
    .join('\n')

const normalizeNeteaseSearchResponse = (payload = {}, fallback = {}) => {
  const songs = payload && payload.result && payload.result.songs
  if (!Array.isArray(songs)) return []
  return songs.map((song) => ({
    id: song.id,
    source: 'netease',
    title: song.name || fallback.title || '',
    artist: Array.isArray(song.artists)
      ? song.artists
          .map((artistInfo) => artistInfo && artistInfo.name)
          .filter(Boolean)
          .join(' / ')
      : fallback.artist || '',
    album: (song.album && song.album.name) || '',
    duration: Number.isFinite(Number(song.duration)) ? Math.round(Number(song.duration) / 1000) : 0,
    plainLyrics: '',
    syncedLyrics: '',
    hasTranslation: false,
  }))
}

const normalizeNeteaseLyricResponse = (payload = {}) => {
  const rawLrc = String((payload && payload.lrc && payload.lrc.lyric) || '')
  if (!rawLrc.trim()) {
    return { syncedLyrics: '', plainLyrics: '', hasTranslation: false }
  }
  const translationLrc = String((payload && payload.tlyric && payload.tlyric.lyric) || '')
  const syncedLyrics = mergeTranslationIntoLrc(rawLrc, translationLrc)
  return {
    syncedLyrics,
    plainLyrics: lrcToPlainText(rawLrc),
    hasTranslation: Boolean(translationLrc.trim()) && syncedLyrics !== rawLrc.trim(),
  }
}

const normalizeLrclibSearchResponse = (data = [], fallback = {}) => {
  if (!Array.isArray(data)) return []
  return data.map((item) => ({
    id: item.id,
    source: 'lrclib',
    title: item.trackName || fallback.title || '',
    artist: item.artistName || fallback.artist || '',
    album: item.albumName || '',
    duration: item.duration || 0,
    plainLyrics: item.plainLyrics || '',
    syncedLyrics: item.syncedLyrics || '',
    hasTranslation: false,
  }))
}

module.exports = {
  markTranslationLrc,
  mergeTranslationIntoLrc,
  lrcToPlainText,
  normalizeNeteaseSearchResponse,
  normalizeNeteaseLyricResponse,
  normalizeLrclibSearchResponse,
}
