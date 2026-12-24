// 解析 LRC 文本为带时间戳的行；支持 `[译]` / `【译】` / `[翻译]` / `[译文]` / `[translation]` 译文行
// 译文行会按时间戳对齐（精确匹配，找不到时 ±300ms 最近邻兜底）到原文行的 translation 字段

const lineTimeTagPattern = /\[(\d{1,2}):(\d{1,2})(?:\.(\d{1,3}))?\]/g
const wordTimeTagPattern = /<(\d{1,2}):(\d{1,2})(?:\.(\d{1,3}))?>/g
const translationMarkerPattern = /^\s*[[【](译|翻译|译文|translation)[\]】]\s*/i

const parseTimestamp = (minutes, seconds, millis = '0') => {
  const parsedMinutes = parseInt(minutes, 10)
  const parsedSeconds = parseInt(seconds, 10)
  const parsedMillis = parseInt(String(millis).padEnd(3, '0'), 10)

  if (Number.isNaN(parsedMinutes) || Number.isNaN(parsedSeconds) || Number.isNaN(parsedMillis)) {
    return null
  }

  return Math.max(0, parsedMinutes * 60 * 1000 + parsedSeconds * 1000 + parsedMillis)
}

const extractTimes = (sourceText, pattern) => {
  if (!sourceText) {
    return []
  }

  const result = []
  pattern.lastIndex = 0
  let match

  while ((match = pattern.exec(sourceText)) !== null) {
    const parsedTime = parseTimestamp(match[1], match[2], match[3])
    if (parsedTime != null) {
      result.push(parsedTime)
    }
  }

  return result
}

const stripTimingTags = (text = '') => {
  return String(text)
    .replace(lineTimeTagPattern, '')
    .replace(wordTimeTagPattern, '')
    .replace(/\s{2,}/g, ' ')
    .trim()
}

const stripTranslationMarker = (text = '') =>
  String(text || '')
    .replace(translationMarkerPattern, '')
    .replace(/^\s*[[【][^\]】]+[\]】]\s*/, '')
    .trim()

const attachTranslations = (lines = [], translations = []) => {
  if (!translations.length) return lines

  const used = new Set()
  const sorted = [...translations].sort((a, b) => a.time - b.time)

  return lines.map((line) => {
    let matchIndex = -1

    for (let i = 0; i < sorted.length; i += 1) {
      if (!used.has(i) && sorted[i].time === line.time) {
        matchIndex = i
        break
      }
    }

    if (matchIndex === -1) {
      let nearestDiff = Infinity
      sorted.forEach((entry, index) => {
        if (used.has(index)) return
        const diff = Math.abs(entry.time - line.time)
        if (diff <= 300 && diff < nearestDiff) {
          nearestDiff = diff
          matchIndex = index
        }
      })
    }

    const entry = sorted[matchIndex]
    if (!entry || !entry.text) return line

    used.add(matchIndex)
    return { ...line, translation: entry.text }
  })
}

const parseLrc = (lrcContent) => {
  if (!lrcContent) return []

  const lines = String(lrcContent).split('\n')
  const result = []
  const translations = []

  lines.forEach((line) => {
    const text = stripTimingTags(line)
    if (!text) return

    const lineTimes = extractTimes(line, lineTimeTagPattern)
    const wordTimes = extractTimes(line, wordTimeTagPattern)
    const isTranslation = translationMarkerPattern.test(text)
    const cleanText = isTranslation ? stripTranslationMarker(text) : text
    if (!cleanText) return

    if (lineTimes.length > 0) {
      lineTimes.forEach((time) => {
        if (isTranslation) {
          translations.push({ time, text: cleanText })
        } else {
          result.push({ time, text: cleanText })
        }
      })
      return
    }

    if (wordTimes.length > 0) {
      if (isTranslation) {
        translations.push({ time: wordTimes[0], text: cleanText })
      } else {
        result.push({ time: wordTimes[0], text: cleanText })
      }
    }
  })

  const sortedResult = result.sort((a, b) => a.time - b.time)

  if (sortedResult.length === 0 && translations.length > 0) {
    return translations.sort((a, b) => a.time - b.time)
  }

  return attachTranslations(sortedResult, translations)
}

module.exports = { parseLrc, attachTranslations, stripTranslationMarker }
