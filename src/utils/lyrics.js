import { convertTraditionalText } from './chineseText.js'

const LINE_TIME_TAG_REGEX = /\[(\d{1,2}):(\d{1,2})(?:\.(\d{1,3}))?\]/g
const INLINE_WORD_TIME_TAG_REGEX = /<(\d{1,2}):(\d{1,2})(?:\.(\d{1,3}))?>/g
const LINE_TIME_TAG_DETECT_REGEX = /\[(\d{1,2}):(\d{1,2})(?:\.(\d{1,3}))?\]/
const INLINE_WORD_TIME_TAG_DETECT_REGEX = /<(\d{1,2}):(\d{1,2})(?:\.(\d{1,3}))?>/
const LRC_METADATA_LINE_REGEX = /^\s*\[[a-zA-Z]+:.*\]\s*$/
const CREDIT_LINE_REGEX =
  /^\s*(作词|作曲|编曲|词|曲|制作人|监制|录音|混音|母带|和声|翻译|LRC|歌词|Lyric|Lyrics|封面|出品|发行|企划|策划|字幕|特别鸣谢|感谢)\s*[:：]/i
const NON_LYRIC_LINE_REGEX =
  /^\s*(纯音乐，请欣赏|此歌曲为没有填词的纯音乐|暂无歌词|伴奏(?:版)?|inst(?:rumental)?\.?)\s*$/i
const SEPARATOR_LINE_REGEX = /^[=\-~_.·•\s]{2,}$/
const URL_LINE_REGEX = /https?:\/\/|www\./i

const parseTimestampParts = (minutes, seconds, millis = '0') => {
  const parsedMinutes = Number.parseInt(minutes, 10)
  const parsedSeconds = Number.parseInt(seconds, 10)
  const parsedMillis = Number.parseInt(String(millis).padEnd(3, '0'), 10)

  if (Number.isNaN(parsedMinutes) || Number.isNaN(parsedSeconds) || Number.isNaN(parsedMillis)) {
    return null
  }

  return Math.max(0, parsedMinutes * 60 * 1000 + parsedSeconds * 1000 + parsedMillis)
}

const extractTimesByPattern = (sourceText, pattern) => {
  if (!sourceText) {
    return []
  }

  const result = []
  pattern.lastIndex = 0

  let match
  while ((match = pattern.exec(sourceText)) !== null) {
    const parsedTime = parseTimestampParts(match[1], match[2], match[3])
    if (parsedTime != null) {
      result.push(parsedTime)
    }
  }

  return result
}

export const stripLyricTimingTags = (text = '') => {
  return String(text)
    .replace(LINE_TIME_TAG_REGEX, '')
    .replace(INLINE_WORD_TIME_TAG_REGEX, '')
    .replace(/\s{2,}/g, ' ')
    .trim()
}

export const parseSyncedLyricsContent = (lrcContent = '') => {
  const { lines } = parseLrcWithTranslation(lrcContent)
  return lines
}

// 把译文行按时间戳对齐到原文行：先精确匹配，再最近邻（±300ms）兜底，每行译文只用一次
const attachTranslationEntries = (lines = [], entries = []) => {
  if (!Array.isArray(lines) || lines.length === 0 || entries.length === 0) {
    return lines
  }

  const sortedEntries = [...entries].sort((a, b) => a.time - b.time)
  const usedIndexes = new Set()

  return lines.map((line) => {
    if (line.translation) {
      return line
    }

    let matchIndex = -1
    for (let i = 0; i < sortedEntries.length; i += 1) {
      if (!usedIndexes.has(i) && sortedEntries[i].time === line.time) {
        matchIndex = i
        break
      }
    }

    if (matchIndex === -1) {
      let nearestDiff = Infinity
      sortedEntries.forEach((entry, index) => {
        if (usedIndexes.has(index)) return
        const diff = Math.abs(entry.time - line.time)
        if (diff <= 300 && diff < nearestDiff) {
          nearestDiff = diff
          matchIndex = index
        }
      })
    }

    const entry = sortedEntries[matchIndex]
    if (!entry || !entry.text) {
      return line
    }

    usedIndexes.add(matchIndex)
    return { ...line, translation: entry.text }
  })
}

const TRANSLATION_MARKER_REGEX = /^\s*[[【](译|翻译|译文|translation)[\]】]\s*/i
const isMarkedTranslationText = (text = '') =>
  TRANSLATION_MARKER_REGEX.test(text) || /^\s*[[【][^\]】]+[\]】]/.test(text)
const stripTranslationMarkers = (text = '') =>
  String(text || '')
    .replace(TRANSLATION_MARKER_REGEX, '')
    .replace(/^\s*[[【][^\]】]+[\]】]\s*/, '')
    .trim()

// 解析双语 LRC：译文行形如 [00:12.34][译]译文 或 [00:12.34]【译】译文 / [00:12.34][翻译]译文
export const parseLrcWithTranslation = (rawContent = '') => {
  const content = String(rawContent || '')
  const primaryEntries = []
  const translationEntries = []

  content
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)
    .forEach((line) => {
      if (LRC_METADATA_LINE_REGEX.test(line)) return

      const text = stripLyricTimingTags(line)
      if (!text) return

      const lineTimes = extractTimesByPattern(line, LINE_TIME_TAG_REGEX)
      const wordTimes = extractTimesByPattern(line, INLINE_WORD_TIME_TAG_REGEX)
      const times = lineTimes.length > 0 ? lineTimes : wordTimes.length > 0 ? [wordTimes[0]] : []
      if (times.length === 0) return

      const markedTranslation = isMarkedTranslationText(text)
      const cleanText = convertTraditionalText(
        markedTranslation ? stripTranslationMarkers(text) : text
      )

      times.forEach((time) => {
        if (markedTranslation) {
          translationEntries.push({ time, text: cleanText })
        } else {
          primaryEntries.push({ time, text: cleanText })
        }
      })
    })

  if (primaryEntries.length === 0 && translationEntries.length > 0) {
    // 全是带标记的行（如整段为双语译文），退回普通解析
    return { lines: normalizeLyricsLines(translationEntries), translations: [] }
  }

  const alignedLines = attachTranslationEntries(
    normalizeLyricsLines(primaryEntries),
    translationEntries
  )

  return { lines: alignedLines, translations: translationEntries }
}

export const normalizeLyricsLines = (lines = [], { fallbackStepMs = 5000 } = {}) => {
  if (!Array.isArray(lines)) {
    return []
  }

  return lines
    .map((line, index) => {
      const sourceText =
        typeof line === 'string' ? line : line && typeof line.text === 'string' ? line.text : ''
      const text = convertTraditionalText(stripLyricTimingTags(sourceText))

      if (!text) {
        return null
      }

      const lineTime = typeof line === 'object' && line != null ? Number(line.time) : Number.NaN
      let time = Number.isFinite(lineTime) ? lineTime : null

      if (time == null) {
        const firstLineTag = extractTimesByPattern(sourceText, LINE_TIME_TAG_REGEX)[0]
        const firstWordTag = extractTimesByPattern(sourceText, INLINE_WORD_TIME_TAG_REGEX)[0]
        time = firstLineTag ?? firstWordTag ?? index * fallbackStepMs
      }

      if (!Number.isFinite(time)) {
        return null
      }

      return {
        ...(typeof line === 'object' && line != null ? line : {}),
        time: Math.max(0, Math.round(time)),
        text,
        translation:
          typeof line === 'object' && line.translation
            ? convertTraditionalText(line.translation)
            : line.translation,
      }
    })
    .filter(Boolean)
    .sort((a, b) => a.time - b.time)
}

const normalizeSourceText = (text = '') =>
  String(text)
    .replace(/^\uFEFF/, '')
    .replace(/\r\n?/g, '\n')
    .replace(/\u00a0/g, ' ')
    .replace(/\u3000/g, ' ')
    .trim()

const cleanLyricTextLine = (text = '') =>
  String(text)
    .replace(/\t+/g, ' ')
    .replace(/([\u4e00-\u9fff])\s+([\u4e00-\u9fff])/g, '$1$2')
    .replace(/\s+([,.;!?，。！？；：、])/g, '$1')
    .replace(/([（(【《“‘])\s+/g, '$1')
    .replace(/\s+([）)】》”’])/g, '$1')
    .replace(/([，。！？；：、])\s+([\u4e00-\u9fff])/g, '$1$2')
    .replace(/[ ]{2,}/g, ' ')
    .trim()

const isLikelyNoiseLyricLine = (text = '') => {
  const normalizedText = cleanLyricTextLine(stripLyricTimingTags(text))

  if (!normalizedText) {
    return true
  }

  return (
    LRC_METADATA_LINE_REGEX.test(normalizedText) ||
    CREDIT_LINE_REGEX.test(normalizedText) ||
    NON_LYRIC_LINE_REGEX.test(normalizedText) ||
    SEPARATOR_LINE_REGEX.test(normalizedText) ||
    URL_LINE_REGEX.test(normalizedText)
  )
}

const hasTimingTag = (text = '') =>
  LINE_TIME_TAG_DETECT_REGEX.test(text) || INLINE_WORD_TIME_TAG_DETECT_REGEX.test(text)

const joinLyricFragments = (baseText = '', nextText = '') => {
  const currentBase = cleanLyricTextLine(baseText)
  const currentNext = cleanLyricTextLine(nextText)

  if (!currentBase) {
    return currentNext
  }

  if (!currentNext) {
    return currentBase
  }

  if (/[A-Za-z0-9]$/.test(currentBase) && /^[A-Za-z0-9]/.test(currentNext)) {
    return `${currentBase} ${currentNext}`
  }

  if (/[\u4e00-\u9fff]$/.test(currentBase) || /^[\u4e00-\u9fff]/.test(currentNext)) {
    return `${currentBase}${currentNext}`
  }

  if (/[(（【《“‘]$/.test(currentBase)) {
    return `${currentBase}${currentNext}`
  }

  if (/^[,.;!?，。！？；：、)）】》”’]/.test(currentNext)) {
    return `${currentBase}${currentNext}`
  }

  return `${currentBase} ${currentNext}`
}

const padTimestamp = (value, length = 2) => String(value).padStart(length, '0')

const formatLyricTimestamp = (timeMs = 0) => {
  const safeTime = Math.max(0, Math.round(Number(timeMs) || 0))
  const totalSeconds = Math.floor(safeTime / 1000)
  const minutes = Math.floor(totalSeconds / 60)
  const seconds = totalSeconds % 60
  const hundredths = Math.floor((safeTime % 1000) / 10)
  return `${padTimestamp(minutes)}:${padTimestamp(seconds)}.${padTimestamp(hundredths)}`
}

export const buildSyncedLyricsContent = (lines = [], { includeTranslation = true } = {}) => {
  const rows = []

  normalizeLyricsLines(lines).forEach((line) => {
    const timestamp = formatLyricTimestamp(line.time)
    rows.push(`[${timestamp}]${line.text}`)

    if (includeTranslation && line.translation) {
      rows.push(`[${timestamp}][译]${line.translation}`)
    }
  })

  return rows.join('\n')
}

const organizePlainLyricsText = (sourceText = '') => {
  const normalizedText = normalizeSourceText(sourceText)

  if (!normalizedText) {
    return {
      text: '',
      lines: [],
      stats: {
        inputLineCount: 0,
        outputLineCount: 0,
        removedLineCount: 0,
        removedDuplicateCount: 0,
        splitSentenceCount: 0,
        changed: false,
      },
    }
  }

  let preparedText = normalizedText
  let splitSentenceCount = 0

  if (!preparedText.includes('\n')) {
    const splitText = preparedText
      .replace(/([。！？!?；;])/g, '$1\n')
      .replace(/\n{2,}/g, '\n')
      .trim()

    if (splitText !== preparedText) {
      preparedText = splitText
      splitSentenceCount = preparedText.split('\n').filter(Boolean).length - 1
    }
  }

  const rawLines = preparedText.split('\n')
  const organizedLines = []
  let removedLineCount = 0
  let removedDuplicateCount = 0

  rawLines.forEach((line) => {
    const cleanedLine = cleanLyricTextLine(stripLyricTimingTags(line))

    if (!cleanedLine || isLikelyNoiseLyricLine(cleanedLine)) {
      removedLineCount += 1
      return
    }

    if (organizedLines[organizedLines.length - 1] === cleanedLine) {
      removedDuplicateCount += 1
      return
    }

    organizedLines.push(cleanedLine)
  })

  const nextText = organizedLines.join('\n')

  return {
    text: nextText,
    lines: organizedLines,
    stats: {
      inputLineCount: rawLines.length,
      outputLineCount: organizedLines.length,
      removedLineCount,
      removedDuplicateCount,
      splitSentenceCount,
      changed: nextText !== normalizedText,
    },
  }
}

export const organizeImportedLrcText = (sourceText = '') => {
  const normalizedText = normalizeSourceText(sourceText)

  if (!normalizedText) {
    return {
      text: '',
      lines: [],
      hasTimingTags: false,
      stats: {
        inputLineCount: 0,
        outputLineCount: 0,
        removedLineCount: 0,
        removedDuplicateCount: 0,
        mergedWrappedCount: 0,
        changed: false,
      },
    }
  }

  const rawLines = normalizedText.split('\n')
  const timedEntries = []
  const translationEntries = []
  const untimedLines = []
  let currentTimedEntry = null
  let removedLineCount = 0
  let mergedWrappedCount = 0

  const flushCurrentTimedEntry = () => {
    if (!currentTimedEntry) {
      return
    }

    timedEntries.push(currentTimedEntry)
    currentTimedEntry = null
  }

  rawLines.forEach((line) => {
    const trimmedLine = String(line).trim()

    if (!trimmedLine) {
      removedLineCount += 1
      return
    }

    if (LRC_METADATA_LINE_REGEX.test(trimmedLine)) {
      removedLineCount += 1
      return
    }

    if (hasTimingTag(trimmedLine)) {
      flushCurrentTimedEntry()
      const taggedText = cleanLyricTextLine(stripLyricTimingTags(trimmedLine))

      if (TRANSLATION_MARKER_REGEX.test(taggedText)) {
        const translationText = cleanLyricTextLine(stripTranslationMarkers(taggedText))
        if (translationText) {
          const lineTimes = extractTimesByPattern(trimmedLine, LINE_TIME_TAG_REGEX)
          const wordTimes = extractTimesByPattern(trimmedLine, INLINE_WORD_TIME_TAG_REGEX)
          const times =
            lineTimes.length > 0 ? lineTimes : wordTimes.length > 0 ? [wordTimes[0]] : []
          times.forEach((time) => {
            translationEntries.push({ time, text: translationText })
          })
        }
        return
      }

      currentTimedEntry = {
        sourceLine: trimmedLine,
        text: taggedText,
      }
      return
    }

    const cleanedLine = cleanLyricTextLine(stripLyricTimingTags(trimmedLine))

    if (!cleanedLine || isLikelyNoiseLyricLine(cleanedLine)) {
      removedLineCount += 1
      return
    }

    if (currentTimedEntry) {
      currentTimedEntry.text = joinLyricFragments(currentTimedEntry.text, cleanedLine)
      mergedWrappedCount += 1
      return
    }

    untimedLines.push(cleanedLine)
  })

  flushCurrentTimedEntry()

  if (timedEntries.length === 0) {
    const fallbackResult = organizePlainLyricsText(untimedLines.join('\n') || normalizedText)

    return {
      text: fallbackResult.text,
      lines: [],
      hasTimingTags: false,
      stats: {
        ...fallbackResult.stats,
        mergedWrappedCount,
        changed: fallbackResult.stats.changed || mergedWrappedCount > 0,
      },
    }
  }

  removedLineCount += untimedLines.length

  const parsedLines = []

  timedEntries.forEach((entry) => {
    const text = cleanLyricTextLine(entry.text)

    if (!text || isLikelyNoiseLyricLine(text)) {
      removedLineCount += 1
      return
    }

    const lineTimes = extractTimesByPattern(entry.sourceLine, LINE_TIME_TAG_REGEX)
    const wordTimes = extractTimesByPattern(entry.sourceLine, INLINE_WORD_TIME_TAG_REGEX)

    if (lineTimes.length > 0) {
      lineTimes.forEach((time) => {
        parsedLines.push({ time, text })
      })
      return
    }

    if (wordTimes.length > 0) {
      parsedLines.push({ time: wordTimes[0], text })
    }
  })

  const dedupedLines = []
  const seenKeys = new Set()
  let removedDuplicateCount = 0

  attachTranslationEntries(normalizeLyricsLines(parsedLines), translationEntries).forEach(
    (line) => {
      const lineKey = `${line.time}__${line.text}__${line.translation || ''}`

      if (seenKeys.has(lineKey)) {
        removedDuplicateCount += 1
        return
      }

      seenKeys.add(lineKey)
      dedupedLines.push(line)
    }
  )

  const nextText = buildSyncedLyricsContent(dedupedLines)

  return {
    text: nextText,
    lines: dedupedLines,
    hasTimingTags: dedupedLines.length > 0,
    stats: {
      inputLineCount: rawLines.length,
      outputLineCount: dedupedLines.length,
      removedLineCount,
      removedDuplicateCount,
      mergedWrappedCount,
      changed: nextText !== normalizedText,
    },
  }
}
