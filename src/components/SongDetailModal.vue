<template>
  <Teleport to="body">
    <div v-if="visible"
         class="modal-overlay"
         @click="$emit('close')">
      <div class="modal-container"
           @click.stop>
        <div class="modal-header">
          <h3>歌曲详情</h3>
          <button class="close-btn"
                  @click="$emit('close')">
            <Icon icon="mdi:close"
                  width="20"
                  height="20" />
          </button>
        </div>

        <div class="modal-body"
             v-if="track">
          <div class="detail-header">
            <div class="detail-cover">
              <img v-if="track.cover"
                   :src="getProxyUrl(track.cover)"
                   alt="封面"
                   loading="lazy"
                   referrerPolicy="no-referrer" />
              <div v-else
                   class="default-cover">
                <Icon icon="mdi:music-note"
                      width="48"
                      height="48" />
              </div>
            </div>
            <div class="detail-title-section">
              <h2 class="detail-title">{{ track.title }}</h2>
              <p class="detail-artist">{{ track.artist }}</p>
              <div class="detail-actions">
                <button class="action-btn primary"
                        @click="handlePlay">
                  <Icon :icon="isPlaying ? 'mdi:pause' : 'mdi:play'"
                        width="18"
                        height="18" />
                  {{ isPlaying ? '暂停' : '播放' }}
                </button>
                <button class="action-btn"
                        @click="handleAddToPlaylist">
                  <Icon icon="mdi:playlist-plus"
                        width="18"
                        height="18" />
                  添加到歌单
                </button>
              </div>
            </div>
          </div>

          <div class="info-section">
            <div class="section-title">基本信息</div>
            <div class="info-grid">
              <div class="info-item">
                <span class="info-label">歌曲名称</span>
                <span class="info-value">{{ track.title || '-' }}</span>
              </div>
              <div class="info-item">
                <span class="info-label">艺术家</span>
                <span class="info-value">{{ track.artist || '-' }}</span>
              </div>
              <div class="info-item">
                <span class="info-label">专辑</span>
                <span class="info-value">{{ track.album || '-' }}</span>
              </div>
              <div class="info-item">
                <span class="info-label">时长</span>
                <span class="info-value">{{ formatDuration(track.duration) }}</span>
              </div>
              <div class="info-item">
                <span class="info-label">来源</span>
                <span class="info-value">{{ getSourceName(track.source) }}</span>
              </div>
              <div class="info-item">
                <span class="info-label">歌曲ID</span>
                <span class="info-value">{{ track.id || '-' }}</span>
              </div>
            </div>
          </div>

          <div class="info-section"
               v-if="track.url || track.streamUrl">
            <div class="section-title">链接信息</div>
            <div class="info-grid">
              <div class="info-item full-width">
                <span class="info-label">播放链接</span>
                <div class="link-value">
                  <span class="link-text">{{ (track.url || track.streamUrl)?.substring(0, 60) }}...</span>
                  <button class="copy-link-btn"
                          @click="copyTrackLink">
                    <Icon icon="mdi:content-copy"
                          width="16"
                          height="16" />
                    复制
                  </button>
                </div>
              </div>
              <div class="info-item full-width"
                   v-if="track.cover">
                <span class="info-label">封面链接</span>
                <div class="link-value">
                  <span class="link-text">{{ track.cover?.substring(0, 60) }}...</span>
                  <button class="copy-link-btn"
                          @click="copyCoverLink">
                    <Icon icon="mdi:content-copy"
                          width="16"
                          height="16" />
                    复制
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  </Teleport>
</template>

<script setup>
import { computed, Teleport, inject } from 'vue'
import { Icon } from '@iconify/vue'
import { useAudioStore } from '../stores/audio'
import { formatDuration } from '../utils/time'
import { getImageProxyUrl as getProxyUrl } from '../config/api'
import { copyTextToClipboard } from '../utils/clipboard'
import { toastSuccess, toastWarning } from '../utils/toast'

const props = defineProps({
  visible: {
    type: Boolean,
    default: false,
  },
  track: {
    type: Object,
    default: null,
  },
})

const emit = defineEmits(['close'])

const audioStore = useAudioStore()
const openAddToPlaylistMenu = inject('openAddToPlaylistMenu')

const getTrackId = (track) => (track?.id != null ? String(track.id) : null)

const isCurrentTrack = computed(() => {
  const currentTrackId = getTrackId(audioStore.currentAudio)
  const detailTrackId = getTrackId(props.track)

  return Boolean(
    currentTrackId && detailTrackId && currentTrackId === detailTrackId
  )
})

const isPlaying = computed(() => isCurrentTrack.value && audioStore.isPlaying)

const getSourceName = (source) => {
  const sourceMap = {
    netease: '网易云音乐',
    qq: 'QQ音乐',
    kugou: '酷狗音乐',
    bilibili: '哔哩哔哩',
    local: '本地文件',
  }
  return sourceMap[source] || source || '未知'
}

const handlePlay = () => {
  if (!props.track) {
    return
  }

  const canResumeCurrentTrack = Boolean(audioStore.audioElement?.currentSrc)

  if (isCurrentTrack.value && canResumeCurrentTrack) {
    if (audioStore.isPlaying) {
      audioStore.pauseAudio()
    } else {
      audioStore.resumeAudio()
    }
    return
  }

  audioStore.playSpecific(props.track)
}

const handleAddToPlaylist = () => {
  if (openAddToPlaylistMenu && props.track) {
    openAddToPlaylistMenu(props.track)
  }
  emit('close')
}

const copyTrackLink = async () => {
  const url = props.track?.url || props.track?.streamUrl
  if (!url) {
    toastWarning('没有可复制的歌曲链接')
    return
  }

  try {
    await copyTextToClipboard(url)
    toastSuccess('链接已复制到剪贴板')
  } catch (error) {
    toastWarning(error.message || '复制失败，请手动复制')
  }
}

const copyCoverLink = async () => {
  if (!props.track?.cover) {
    toastWarning('没有可复制的封面链接')
    return
  }

  try {
    await copyTextToClipboard(props.track.cover)
    toastSuccess('封面链接已复制')
  } catch (error) {
    toastWarning(error.message || '复制失败，请手动复制')
  }
}
</script>

<style scoped>
.modal-overlay {
  position: fixed;
  top: 0;
  left: 0;
  width: 100%;
  height: 100%;
  background: rgba(0, 0, 0, 0.7);
  backdrop-filter: blur(8px);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 999999;
  padding: 20px;
  box-sizing: border-box;
}

.modal-container {
  background: rgba(30, 41, 59, 0.95);
  backdrop-filter: blur(20px);
  border-radius: 20px;
  box-shadow: 0 20px 60px rgba(0, 0, 0, 0.5);
  border: 1px solid rgba(255, 255, 255, 0.1);
  width: 100%;
  max-width: 700px;
  max-height: 85vh;
  overflow: hidden;
  display: flex;
  flex-direction: column;
}

.modal-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  border-bottom: 1px solid rgba(255, 255, 255, 0.05);
  flex-shrink: 0;
}

.modal-header h3 {
  margin: 0;
  font-size: 18px;
  font-weight: 600;
  color: var(--text-primary);
}

.close-btn {
  width: 36px;
  height: 36px;
  border-radius: 8px;
  border: 1px solid rgba(255, 255, 255, 0.1);
  background: rgba(255, 255, 255, 0.05);
  color: var(--text-secondary);
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: center;
  transition: all 0.2s;
  flex-shrink: 0;
}

.close-btn:hover {
  background: rgba(255, 255, 255, 0.1);
  color: var(--text-primary);
}

.modal-body {
  padding: 32px;
  overflow-y: auto;
  flex: 1;
  -ms-overflow-style: none;
  scrollbar-width: none;
}

.modal-body::-webkit-scrollbar {
  display: none;
}

.detail-header {
  display: flex;
  align-items: center;
  gap: 28px;
  margin-bottom: 32px;
  padding-bottom: 28px;
  border-bottom: 1px solid rgba(255, 255, 255, 0.06);
}

.detail-cover {
  width: 220px;
  height: 220px;
  border-radius: 16px;
  overflow: hidden;
  flex-shrink: 0;
  box-shadow: 0 16px 40px rgba(0, 0, 0, 0.5);
}

.detail-cover img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.default-cover {
  width: 100%;
  height: 100%;
  display: flex;
  align-items: center;
  justify-content: center;
  background: linear-gradient(
    135deg,
    rgba(14, 165, 233, 0.3) 0%,
    rgba(139, 92, 246, 0.3) 100%
  );
  color: var(--primary);
}

.detail-title-section {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  justify-content: center;
}

.detail-title {
  margin: 0 0 12px;
  font-size: 26px;
  font-weight: 700;
  color: var(--text-primary);
  line-height: 1.3;
  display: -webkit-box;
  -webkit-clamp-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}

.detail-artist {
  margin: 0 0 20px;
  font-size: 16px;
  color: var(--text-secondary);
}

.detail-actions {
  display: flex;
  gap: 10px;
  flex-wrap: wrap;
}

.action-btn {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 8px 16px;
  border-radius: 8px;
  border: 1px solid rgba(255, 255, 255, 0.1);
  background: rgba(255, 255, 255, 0.06);
  color: var(--text-primary);
  font-size: 13px;
  font-weight: 500;
  cursor: pointer;
  transition: all 0.2s;
}

.action-btn:hover {
  background: rgba(255, 255, 255, 0.1);
}

.action-btn.primary {
  background: linear-gradient(135deg, var(--primary) 0%, #0284c7 100%);
  border-color: transparent;
  color: white;
  box-shadow: 0 4px 12px rgba(14, 165, 233, 0.3);
}

.action-btn.primary:hover {
  box-shadow: 0 6px 16px rgba(14, 165, 233, 0.4);
  transform: translateY(-1px);
}

.info-section {
  margin-bottom: 24px;
}

.info-section:last-child {
  margin-bottom: 0;
}

.section-title {
  font-size: 14px;
  font-weight: 600;
  color: var(--text-primary);
  margin-bottom: 12px;
}

.info-grid {
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  gap: 12px;
}

.info-item.full-width {
  grid-column: 1 / -1;
}

.info-item {
  padding: 12px 16px;
  border-radius: 10px;
  background: rgba(255, 255, 255, 0.03);
  border: 1px solid rgba(255, 255, 255, 0.05);
}

.info-label {
  display: block;
  font-size: 12px;
  color: var(--text-muted);
  margin-bottom: 6px;
}

.info-value {
  display: block;
  font-size: 14px;
  font-weight: 500;
  color: var(--text-primary);
  word-break: break-all;
}

.link-value {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.link-text {
  flex: 1;
  font-size: 13px;
  color: var(--text-secondary);
  word-break: break-all;
  font-family: monospace;
}

.copy-link-btn {
  display: flex;
  align-items: center;
  gap: 4px;
  padding: 6px 10px;
  border-radius: 6px;
  border: 1px solid rgba(255, 255, 255, 0.1);
  background: rgba(255, 255, 255, 0.06);
  color: var(--text-secondary);
  font-size: 12px;
  cursor: pointer;
  transition: all 0.2s;
  flex-shrink: 0;
}

.copy-link-btn:hover {
  background: rgba(14, 165, 233, 0.15);
  border-color: rgba(14, 165, 233, 0.3);
  color: var(--primary);
}

@media screen and (max-width: 640px) {
  .modal-overlay {
    padding: 12px;
  }

  .modal-container {
    max-width: 100%;
    max-height: 90vh;
    border-radius: 16px;
  }

  .modal-header h3 {
    font-size: 16px;
  }

  .modal-body {
    padding: 20px;
  }

  .detail-header {
    flex-direction: column;
    text-align: center;
    gap: 20px;
    margin-bottom: 24px;
    padding-bottom: 24px;
  }

  .detail-cover {
    width: 180px;
    height: 180px;
  }

  .detail-title-section {
    width: 100%;
    align-items: center;
  }

  .detail-title {
    font-size: 20px;
    text-align: center;
  }

  .detail-artist {
    font-size: 14px;
    margin-bottom: 16px;
  }

  .detail-actions {
    justify-content: center;
  }

  .info-grid {
    grid-template-columns: 1fr;
  }

  .link-value {
    flex-direction: column;
    align-items: flex-start;
    gap: 8px;
  }
}

@media screen and (max-width: 380px) {
  .detail-cover {
    width: 160px;
    height: 160px;
  }

  .detail-title {
    font-size: 18px;
  }

  .modal-body {
    padding: 16px;
  }

  .action-btn {
    padding: 8px 14px;
    font-size: 12px;
  }
}
</style>
