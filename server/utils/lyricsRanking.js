// 歌词搜索结果相关性排序（纯函数，便于单测）。
// 目标：同名歌曲优先匹配标题，其次时长接近的版本，再次带翻译/同步歌词的结果。

const normalizeText = (value = '') =>
  String(value || '')
    .toLowerCase()
    .replace(/[\s\u3000]+/g, '')
    .replace(/[^\u4e00-\u9fa5a-z0-9]/g, '')

const buildBigrams = (text = '') => {
  const grams = new Map()
  for (let index = 0; index < text.length - 1; index += 1) {
    const gram = text.slice(index, index + 2)
    grams.set(gram, (grams.get(gram) || 0) + 1)
  }
  return grams
}

const diceSimilarity = (left, right) => {
  if (!left || !right) return 0
  if (left === right) return 1
  if (left.length < 2 || right.length < 2) return 0
  const leftGrams = buildBigrams(left)
  const rightGrams = buildBigrams(right)
  let overlap = 0
  let leftTotal = 0
  let rightTotal = 0
  leftGrams.forEach((count, gram) => {
    leftTotal += count
    const other = rightGrams.get(gram)
    if (other) overlap += Math.min(count, other)
  })
  rightGrams.forEach((count) => {
    rightTotal += count
  })
  return (2 * overlap) / (leftTotal + rightTotal)
}

const scoreTitle = (resultTitle, expectedTitle) => {
  const actual = normalizeText(resultTitle)
  const expected = normalizeText(expectedTitle)
  if (!actual || !expected) return 0
  if (actual === expected) return 100
  if (actual.includes(expected) || expected.includes(actual)) return 60
  return Math.round(diceSimilarity(actual, expected) * 40)
}

const scoreArtist = (resultArtist, expectedArtist) => {
  const actual = normalizeText(resultArtist)
  const expected = normalizeText(expectedArtist)
  if (!actual || !expected) return 0
  if (actual === expected) return 20
  if (actual.includes(expected) || expected.includes(actual)) return 14
  const tokens = String(expectedArtist || '')
    .split(/[\s,/&、]+/)
    .map(normalizeText)
    .filter(Boolean)
  if (tokens.some((token) => actual.includes(token))) return 10
  return 0
}

const scoreDuration = (resultDuration, expectedDuration) => {
  const actual = Number(resultDuration)
  const expected = Number(expectedDuration)
  if (!Number.isFinite(actual) || !Number.isFinite(expected) || actual <= 0 || expected <= 0) {
    return 0
  }
  const diff = Math.abs(actual - expected)
  if (diff <= 2) return 30
  if (diff <= 5) return 20
  if (diff <= 10) return 10
  if (diff <= 30) return 0
  return -15
}

const scoreResult = (item, { title = '', artist = '', duration = 0 } = {}) => {
  let score = scoreTitle(item?.title, title)
  score += scoreArtist(item?.artist, artist)
  score += scoreDuration(item?.duration, duration)
  if (item?.syncedLyrics) score += 5
  if (item?.hasTranslation) score += 3
  return score
}

// 返回新数组（不改原数组、稳定排序，同分保持原有顺序）
const rankLyricsResults = (results = [], criteria = {}) => {
  if (!Array.isArray(results)) return []
  if (results.length < 2) return [...results]
  return results
    .map((item, index) => ({ item, index, score: scoreResult(item, criteria) }))
    .sort((left, right) => {
      if (right.score !== left.score) return right.score - left.score
      return left.index - right.index
    })
    .map((entry) => entry.item)
}

module.exports = {
  rankLyricsResults,
  scoreResult,
  normalizeText,
  diceSimilarity,
}
