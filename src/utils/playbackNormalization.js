export const PLAYBACK_NORMALIZATION_ACTIVE_STATUSES = new Set([
  'pending',
  'processing',
])

export const getPlaybackNormalizationStatus = (status) => {
  switch (status) {
    case 'completed':
    case 'processing':
    case 'pending':
    case 'failed':
      return status
    default:
      return 'idle'
  }
}

export const isPlaybackNormalizationActive = (status) =>
  PLAYBACK_NORMALIZATION_ACTIVE_STATUSES.has(
    getPlaybackNormalizationStatus(status)
  )

export const getPlaybackNormalizationLabel = (status) => {
  switch (getPlaybackNormalizationStatus(status)) {
    case 'completed':
      return '播放文件已就绪'
    case 'processing':
      return '正在优化播放文件'
    case 'pending':
      return '待优化播放文件'
    case 'failed':
      return '播放文件优化失败'
    default:
      return ''
  }
}

export const getPlaybackNormalizationTone = (status) => {
  switch (getPlaybackNormalizationStatus(status)) {
    case 'completed':
      return 'ready'
    case 'processing':
      return 'working'
    case 'pending':
      return 'pending'
    case 'failed':
      return 'failed'
    default:
      return 'idle'
  }
}

export const getPlaybackRepairActionLabel = (status) =>
  getPlaybackNormalizationStatus(status) === 'completed'
    ? '重新生成播放文件'
    : '修复播放文件'
