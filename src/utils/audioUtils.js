export const getAudioContextClass = () => {
  if (typeof window === 'undefined') {
    return null
  }

  return window.AudioContext || window.webkitAudioContext || null
}

export const getWebAudioSupportState = () => {
  const secureContext =
    typeof window !== 'undefined' ? window.isSecureContext : false

  return {
    secureContext,
    hasAudioContext: Boolean(getAudioContextClass()),
    hasGetUserMedia: Boolean(navigator?.mediaDevices?.getUserMedia),
    hasMediaRecorder: typeof MediaRecorder !== 'undefined',
  }
}

export const clamp = (value, min, max) => {
  return Math.min(Math.max(value, min), max)
}

export const calculateRms = (buffer) => {
  if (!buffer?.length) {
    return 0
  }

  let sum = 0
  for (let index = 0; index < buffer.length; index += 1) {
    sum += buffer[index] * buffer[index]
  }

  return Math.sqrt(sum / buffer.length)
}

export const getInputConstraintProfiles = () => {
  return [
    {
      audio: {
        channelCount: { ideal: 1 },
        echoCancellation: false,
        noiseSuppression: false,
        autoGainControl: false,
        latency: { ideal: 0.01 },
        sampleRate: { ideal: 48000 },
      },
      video: false,
    },
    {
      audio: {
        channelCount: 1,
        echoCancellation: false,
        noiseSuppression: false,
        autoGainControl: false,
      },
      video: false,
    },
    {
      audio: {
        channelCount: 1,
        echoCancellation: true,
        noiseSuppression: false,
        autoGainControl: false,
      },
      video: false,
    },
    {
      audio: true,
      video: false,
    },
  ]
}

export const requestMicrophoneStream = async (profiles = getInputConstraintProfiles()) => {
  let lastError = null

  for (const constraints of profiles) {
    try {
      const stream = await navigator.mediaDevices.getUserMedia(constraints)
      return {
        success: true,
        stream,
        constraints,
      }
    } catch (error) {
      lastError = error
    }
  }

  return {
    success: false,
    error: lastError,
    stream: null,
  }
}

const absoluteThresholdYin = (
  yinBuffer,
  bufferSize,
  threshold,
  minTau,
  maxTau
) => {
  let tau = Math.max(2, minTau)

  while (tau <= maxTau && tau < bufferSize) {
    if (yinBuffer[tau] < threshold) {
      while (
        tau + 1 <= maxTau &&
        tau + 1 < bufferSize &&
        yinBuffer[tau + 1] < yinBuffer[tau]
      ) {
        tau += 1
      }

      return tau
    }

    tau += 1
  }

  return -1
}

const parabolicInterpolation = (yinBuffer, tauEstimate) => {
  const previous = tauEstimate > 1 ? tauEstimate - 1 : tauEstimate
  const next =
    tauEstimate + 1 < yinBuffer.length ? tauEstimate + 1 : tauEstimate

  if (previous === tauEstimate || next === tauEstimate) {
    return tauEstimate
  }

  const s0 = yinBuffer[previous]
  const s1 = yinBuffer[tauEstimate]
  const s2 = yinBuffer[next]
  const denominator = 2 * (2 * s1 - s2 - s0)

  if (!Number.isFinite(denominator) || Math.abs(denominator) < 1e-12) {
    return tauEstimate
  }

  return tauEstimate + (s2 - s0) / denominator
}

export const detectPitchWithYin = (
  buffer,
  sampleRate,
  {
    threshold = 0.1,
    minFrequency = 75,
    maxFrequency = 900,
    energyThreshold = 0.008,
  } = {}
) => {
  if (!buffer?.length || !Number.isFinite(sampleRate) || sampleRate <= 0) {
    return {
      frequency: 0,
      probability: 0,
      voiced: false,
      rms: 0,
    }
  }

  const rms = calculateRms(buffer)
  if (rms < energyThreshold) {
    return {
      frequency: 0,
      probability: 0,
      voiced: false,
      rms,
    }
  }

  const bufferSize = buffer.length
  const yinBuffer = new Float32Array(bufferSize >> 1)
  const minTau = Math.max(2, Math.floor(sampleRate / maxFrequency))
  const maxTau = Math.min(
    yinBuffer.length - 1,
    Math.floor(sampleRate / minFrequency)
  )

  for (let tau = 1; tau <= maxTau; tau += 1) {
    let sum = 0
    for (let index = 0; index < yinBuffer.length; index += 1) {
      const delta = buffer[index] - buffer[index + tau]
      sum += delta * delta
    }
    yinBuffer[tau] = sum
  }

  yinBuffer[0] = 1
  let runningTotal = 0
  for (let tau = 1; tau <= maxTau; tau += 1) {
    runningTotal += yinBuffer[tau]
    yinBuffer[tau] =
      runningTotal === 0 ? 1 : (yinBuffer[tau] * tau) / runningTotal
  }

  const tauEstimate = absoluteThresholdYin(
    yinBuffer,
    bufferSize,
    threshold,
    minTau,
    maxTau
  )

  if (tauEstimate < 0) {
    return {
      frequency: 0,
      probability: 0,
      voiced: false,
      rms,
    }
  }

  const betterTau = parabolicInterpolation(yinBuffer, tauEstimate)
  const frequency =
    betterTau > 0 && Number.isFinite(betterTau) ? sampleRate / betterTau : 0
  const probability = Math.max(0, Math.min(1, 1 - yinBuffer[tauEstimate]))

  if (
    !Number.isFinite(frequency) ||
    frequency < minFrequency ||
    frequency > maxFrequency
  ) {
    return {
      frequency: 0,
      probability,
      voiced: false,
      rms,
    }
  }

  return {
    frequency,
    probability,
    voiced: probability >= 0.45,
    rms,
  }
}

export const createPitchDetector = ({
  threshold = 0.1,
  minFrequency = 75,
  maxFrequency = 900,
  energyThreshold = 0.008,
  smoothingFactor = 0.38,
  silenceRelease = 0.18,
} = {}) => {
  let smoothedFrequency = 0

  return {
    reset() {
      smoothedFrequency = 0
    },
    process(buffer, sampleRate) {
      const detected = detectPitchWithYin(buffer, sampleRate, {
        threshold,
        minFrequency,
        maxFrequency,
        energyThreshold,
      })

      if (detected.voiced && detected.frequency > 0) {
        smoothedFrequency =
          smoothedFrequency > 0
            ? smoothedFrequency +
              (detected.frequency - smoothedFrequency) * smoothingFactor
            : detected.frequency
      } else if (smoothedFrequency > 0) {
        smoothedFrequency *= 1 - silenceRelease
        if (smoothedFrequency < minFrequency * 0.5) {
          smoothedFrequency = 0
        }
      }

      return {
        ...detected,
        rawFrequency: detected.frequency,
        frequency: detected.voiced
          ? smoothedFrequency || detected.frequency
          : smoothedFrequency,
      }
    },
  }
}
