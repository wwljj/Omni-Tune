const getAudioContextClass = () => {
  if (typeof window === 'undefined') {
    return null
  }

  return window.AudioContext || window.webkitAudioContext || null
}

const createDecodeContext = () => {
  const AudioContextClass = getAudioContextClass()
  if (!AudioContextClass) {
    throw new Error('当前设备不支持音频导出')
  }

  return new AudioContextClass()
}

const decodeArrayBuffer = async (context, arrayBuffer) => {
  return context.decodeAudioData(arrayBuffer.slice(0))
}

const fetchAudioBuffer = async (context, sourceUrl) => {
  const response = await fetch(sourceUrl, {
    cache: 'no-store',
  })

  if (!response.ok) {
    throw new Error('读取伴奏音频失败')
  }

  return decodeArrayBuffer(context, await response.arrayBuffer())
}

const decodeBlobBuffer = async (context, blob) => {
  return decodeArrayBuffer(context, await blob.arrayBuffer())
}

const clampSample = (value) => {
  return Math.max(-1, Math.min(1, value))
}

const encodeAudioBufferToWav = (buffer) => {
  const numberOfChannels = buffer.numberOfChannels
  const sampleRate = buffer.sampleRate
  const length = buffer.length
  const bytesPerSample = 2
  const blockAlign = numberOfChannels * bytesPerSample
  const byteRate = sampleRate * blockAlign
  const dataSize = length * blockAlign
  const arrayBuffer = new ArrayBuffer(44 + dataSize)
  const view = new DataView(arrayBuffer)
  let offset = 0

  const writeString = (value) => {
    for (let index = 0; index < value.length; index += 1) {
      view.setUint8(offset + index, value.charCodeAt(index))
    }
    offset += value.length
  }

  writeString('RIFF')
  view.setUint32(offset, 36 + dataSize, true)
  offset += 4
  writeString('WAVE')
  writeString('fmt ')
  view.setUint32(offset, 16, true)
  offset += 4
  view.setUint16(offset, 1, true)
  offset += 2
  view.setUint16(offset, numberOfChannels, true)
  offset += 2
  view.setUint32(offset, sampleRate, true)
  offset += 4
  view.setUint32(offset, byteRate, true)
  offset += 4
  view.setUint16(offset, blockAlign, true)
  offset += 2
  view.setUint16(offset, 16, true)
  offset += 2
  writeString('data')
  view.setUint32(offset, dataSize, true)
  offset += 4

  const channelData = Array.from({ length: numberOfChannels }, (_, index) =>
    buffer.getChannelData(index)
  )

  for (let sampleIndex = 0; sampleIndex < length; sampleIndex += 1) {
    for (let channelIndex = 0; channelIndex < numberOfChannels; channelIndex += 1) {
      const sample = clampSample(channelData[channelIndex][sampleIndex] || 0)
      view.setInt16(
        offset,
        sample < 0 ? sample * 0x8000 : sample * 0x7fff,
        true
      )
      offset += 2
    }
  }

  return new Blob([arrayBuffer], {
    type: 'audio/wav',
  })
}

const closeAudioContext = async (context) => {
  if (!context?.close) {
    return
  }

  try {
    await context.close()
  } catch {
  }
}

export const renderKaraokeWork = async ({
  accompanimentUrl,
  vocalBlob,
  vocalOffsetSeconds = 0,
  accompanimentGain = 1,
  vocalGain = 1.08,
  vocalPan = 0,
  vocalTone = 0,
}) => {
  if (!accompanimentUrl) {
    throw new Error('缺少伴奏音源')
  }

  if (!vocalBlob) {
    throw new Error('缺少录音内容')
  }

  const decodeContext = createDecodeContext()

  try {
    const [accompanimentBuffer, vocalBuffer] = await Promise.all([
      fetchAudioBuffer(decodeContext, accompanimentUrl),
      decodeBlobBuffer(decodeContext, vocalBlob),
    ])

    const sampleRate = accompanimentBuffer.sampleRate || vocalBuffer.sampleRate || 44100
    const numberOfChannels = Math.max(
      2,
      accompanimentBuffer.numberOfChannels || 0,
      vocalBuffer.numberOfChannels || 0
    )
    const renderDuration = Math.max(
      accompanimentBuffer.duration,
      vocalOffsetSeconds + vocalBuffer.duration
    )

    const offlineContext = new OfflineAudioContext(
      numberOfChannels,
      Math.ceil(renderDuration * sampleRate),
      sampleRate
    )

    const accompanimentSource = offlineContext.createBufferSource()
    accompanimentSource.buffer = accompanimentBuffer
    const accompanimentGainNode = offlineContext.createGain()
    accompanimentGainNode.gain.value = accompanimentGain
    accompanimentSource.connect(accompanimentGainNode)
    accompanimentGainNode.connect(offlineContext.destination)
    accompanimentSource.start(0)

    const vocalSource = offlineContext.createBufferSource()
    vocalSource.buffer = vocalBuffer
    const vocalHighpass = offlineContext.createBiquadFilter()
    vocalHighpass.type = 'highpass'
    vocalHighpass.frequency.value = 90
    const vocalToneNode = offlineContext.createBiquadFilter()
    vocalToneNode.type = 'highshelf'
    vocalToneNode.frequency.value = 3200
    vocalToneNode.gain.value = vocalTone
    const vocalCompressor = offlineContext.createDynamicsCompressor()
    vocalCompressor.threshold.value = -18
    vocalCompressor.knee.value = 10
    vocalCompressor.ratio.value = 3
    vocalCompressor.attack.value = 0.003
    vocalCompressor.release.value = 0.2
    const vocalGainNode = offlineContext.createGain()
    vocalGainNode.gain.value = vocalGain

    vocalSource.connect(vocalHighpass)
    vocalHighpass.connect(vocalToneNode)
    vocalToneNode.connect(vocalCompressor)
    vocalCompressor.connect(vocalGainNode)

    if (typeof offlineContext.createStereoPanner === 'function') {
      const vocalPanner = offlineContext.createStereoPanner()
      vocalPanner.pan.value = Math.max(-1, Math.min(1, vocalPan))
      vocalGainNode.connect(vocalPanner)
      vocalPanner.connect(offlineContext.destination)
    } else {
      vocalGainNode.connect(offlineContext.destination)
    }
    vocalSource.start(Math.max(vocalOffsetSeconds, 0))

    const renderedBuffer = await offlineContext.startRendering()
    const wavBlob = encodeAudioBufferToWav(renderedBuffer)

    return {
      blob: wavBlob,
      duration: renderedBuffer.duration,
    }
  } finally {
    await closeAudioContext(decodeContext)
  }
}

export default {
  renderKaraokeWork,
}
