const DEFAULT_PITCH_CONTOUR = [0, 2, 4, 5, 7, 5, 4, 2, 0, -1, 2, 4]

export const midiToFrequency = (midi) => {
  if (!Number.isFinite(midi)) {
    return 0
  }

  return 440 * 2 ** ((midi - 69) / 12)
}

const splitPitchUnits = (text = '') => {
  return Array.from(String(text))
    .map((item) => item.trim())
    .filter(
      (item) =>
        item &&
        !/^[,.;:!?，。！？、；：~\-—（）()《》<>“”"']$/.test(item)
    )
}

const normalizePitchTemplateNote = (note, fallbackIndex = 0) => {
  const targetMidi = Number(note?.targetMidi)
  const safeMidi = Number.isFinite(targetMidi) ? targetMidi : 60

  return {
    id: String(note?.id || `note-${fallbackIndex + 1}`),
    start: Math.max(Number(note?.start ?? 0), 0),
    duration: Math.max(Number(note?.duration ?? 0), 120),
    targetMidi: Math.round(safeMidi * 1000) / 1000,
    targetPitch: Math.round(midiToFrequency(safeMidi) * 1000) / 1000,
    text: String(note?.text || ''),
  }
}

export const buildFallbackPitchTemplate = ({
  trackId = '',
  title = '',
  artist = '',
  durationMs = 0,
  lyrics = [],
} = {}) => {
  const normalizedLyrics = Array.isArray(lyrics)
    ? lyrics
        .map((line) => ({
          time: Math.max(Number(line?.time ?? 0), 0),
          text: String(line?.text || '').trim(),
        }))
        .filter((line) => line.text)
        .sort((a, b) => a.time - b.time)
    : []

  const notes = []

  normalizedLyrics.forEach((line, lineIndex) => {
    const nextLine = normalizedLyrics[lineIndex + 1]
    const fallbackEnd =
      line.time +
      Math.max(
        Math.min((Number(durationMs) || 0) - line.time, 4200),
        1800
      )
    const lineEnd = nextLine ? nextLine.time : fallbackEnd
    const lineDuration = Math.max(lineEnd - line.time, 1200)
    const units = splitPitchUnits(line.text)
    const unitCount = Math.max(units.length, 1)
    const baseMidi = 55 + ((lineIndex % 5) * 2)

    for (let unitIndex = 0; unitIndex < unitCount; unitIndex += 1) {
      const offsetStart = Math.round((lineDuration / unitCount) * unitIndex)
      const offsetEnd = Math.round((lineDuration / unitCount) * (unitIndex + 1))
      const contour =
        DEFAULT_PITCH_CONTOUR[(lineIndex + unitIndex) % DEFAULT_PITCH_CONTOUR.length]
      const targetMidi = Math.min(Math.max(baseMidi + contour, 48), 76)

      notes.push(
        normalizePitchTemplateNote(
          {
            id: `${trackId || title || 'track'}-${lineIndex + 1}-${unitIndex + 1}`,
            start: line.time + offsetStart,
            duration: Math.max(offsetEnd - offsetStart - 40, 160),
            targetMidi,
            text: units[unitIndex] || '',
          },
          notes.length
        )
      )
    }
  })

  return {
    id: String(trackId || title || `pitch-template-${Date.now()}`),
    title: String(title || ''),
    artist: String(artist || ''),
    durationMs: Math.max(Number(durationMs) || 0, 0),
    source: 'client-fallback',
    generatedAt: new Date().toISOString(),
    notes,
  }
}
