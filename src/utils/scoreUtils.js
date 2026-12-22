export const frequencyToMidi = (frequency) => {
  if (!Number.isFinite(frequency) || frequency <= 0) {
    return null
  }

  return 69 + 12 * Math.log2(frequency / 440)
}

export const midiToFrequency = (midi) => {
  if (!Number.isFinite(midi)) {
    return 0
  }

  return 440 * 2 ** ((midi - 69) / 12)
}

export const centsDifference = (frequency, targetFrequency) => {
  if (
    !Number.isFinite(frequency) ||
    frequency <= 0 ||
    !Number.isFinite(targetFrequency) ||
    targetFrequency <= 0
  ) {
    return null
  }

  return 1200 * Math.log2(frequency / targetFrequency)
}

export const findActivePitchNote = (
  templateNotes = [],
  currentTimeMs,
  toleranceMs = 160
) => {
  if (!Array.isArray(templateNotes) || !Number.isFinite(currentTimeMs)) {
    return null
  }

  return (
    templateNotes.find((note) => {
      const start = Number(note?.start ?? 0)
      const duration = Number(note?.duration ?? 0)
      const end = start + Math.max(duration, 0)

      return currentTimeMs >= start - toleranceMs && currentTimeMs <= end + toleranceMs
    }) || null
  )
}

export const calculatePitchScore = (centOffset) => {
  if (!Number.isFinite(centOffset)) {
    return 0
  }

  const absoluteOffset = Math.abs(centOffset)
  if (absoluteOffset <= 8) {
    return 100
  }

  if (absoluteOffset >= 180) {
    return 0
  }

  const normalized = 1 - (absoluteOffset - 8) / 172
  return Math.max(0, Math.min(100, Math.round(normalized * normalized * 100)))
}

export const calculateRhythmScore = (currentTimeMs, note, toleranceMs = 220) => {
  if (!note || !Number.isFinite(currentTimeMs)) {
    return 0
  }

  const start = Number(note.start ?? 0)
  const duration = Math.max(Number(note.duration ?? 0), 0)
  const end = start + duration

  if (currentTimeMs >= start && currentTimeMs <= end) {
    return 100
  }

  const distance = currentTimeMs < start ? start - currentTimeMs : currentTimeMs - end
  if (distance >= toleranceMs) {
    return 0
  }

  const normalized = 1 - distance / toleranceMs
  return Math.max(0, Math.min(100, Math.round(normalized * 100)))
}

export const calculateRealtimeScore = ({
  detectedFrequency = 0,
  currentTimeMs = 0,
  templateNotes = [],
  rhythmToleranceMs = 220,
} = {}) => {
  const activeNote = findActivePitchNote(templateNotes, currentTimeMs, rhythmToleranceMs)

  if (!activeNote || !Number.isFinite(detectedFrequency) || detectedFrequency <= 0) {
    return {
      activeNote,
      centOffset: null,
      pitchScore: 0,
      rhythmScore: 0,
      totalScore: 0,
    }
  }

  const targetPitch =
    Number(activeNote.targetPitch) || midiToFrequency(Number(activeNote.targetMidi))
  const centOffset = centsDifference(detectedFrequency, targetPitch)
  const pitchScore = calculatePitchScore(centOffset)
  const rhythmScore = calculateRhythmScore(
    currentTimeMs,
    activeNote,
    rhythmToleranceMs
  )
  const totalScore = Math.round(pitchScore * 0.72 + rhythmScore * 0.28)

  return {
    activeNote,
    centOffset,
    pitchScore,
    rhythmScore,
    totalScore,
  }
}

export const createScoreAccumulator = () => {
  const buckets = new Map()

  return {
    reset() {
      buckets.clear()
    },
    add(noteId, snapshot) {
      if (!noteId) {
        return
      }

      const bucket = buckets.get(noteId) || {
        count: 0,
        totalPitch: 0,
        totalRhythm: 0,
        totalScore: 0,
      }

      bucket.count += 1
      bucket.totalPitch += snapshot.pitchScore || 0
      bucket.totalRhythm += snapshot.rhythmScore || 0
      bucket.totalScore += snapshot.totalScore || 0
      buckets.set(noteId, bucket)
    },
    finalize(noteId) {
      const bucket = buckets.get(noteId)
      if (!bucket || bucket.count <= 0) {
        return null
      }

      buckets.delete(noteId)
      return {
        noteId,
        pitchScore: Math.round(bucket.totalPitch / bucket.count),
        rhythmScore: Math.round(bucket.totalRhythm / bucket.count),
        totalScore: Math.round(bucket.totalScore / bucket.count),
      }
    },
    has(noteId) {
      return buckets.has(noteId)
    },
  }
}
