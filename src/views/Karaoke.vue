<template>
  <div class="karaoke-page">
    <div class="karaoke-backdrop">
      <div class="backdrop-orb orb-a"></div>
      <div class="backdrop-orb orb-b"></div>
      <div class="backdrop-grid"></div>
    </div>

    <div class="karaoke-shell">
      <div v-if="!currentTrack"
           class="karaoke-empty-state">
        <Icon icon="mdi:microphone-off"
              width="64"
              height="64" />
        <h2>还没有正在播放的歌曲</h2>
        <p>先回首页选一首歌，再来这里开唱。</p>
        <button class="primary-btn"
                type="button"
                @click="router.push('/')">
          去找首歌
        </button>
      </div>

      <template v-else>
        <button class="karaoke-back-btn"
                type="button"
                @click="requestLeave">
          <Icon icon="mdi:arrow-left"
                width="18"
                height="18" />
          返回
        </button>

        <template v-if="!isMixDeskView">
          <section class="lyrics-stage">
            <div v-if="loading"
                 class="lyrics-state">
              <div class="spinner"></div>
              <p>正在准备你的歌词舞台...</p>
            </div>

            <div v-else-if="lyrics.length === 0"
                 class="lyrics-state empty">
              <Icon icon="mdi:text-box-search-outline"
                    width="52"
                    height="52" />
              <p>当前还没有可用歌词</p>
              <button class="primary-btn"
                      type="button"
                      @click="openSearchModal">
                搜索歌词
              </button>
            </div>

            <div v-else
                 ref="lyricsContainer"
                 class="lyrics-scroll stage-lyrics-scroll"
                 @scroll="handleLyricsScroll">
              <div v-for="(line, index) in lyrics"
                   :key="`${line.time}-${index}`"
                   :ref="(el) => setLineRef(el, index)"
                   class="lyrics-line stage-line"
                   :class="{ active: currentLyricIndex === index, armed: effectiveRecordCueIndex === index }"
                   @click="seekToLine(line.time, index)">
                <div class="line-text-wrap">
                  <div class="line-text">{{ line.text }}</div>
                </div>
              </div>
            </div>
          </section>

          <section class="karaoke-console-bar">
            <div class="console-left">
              <button class="console-main-btn"
                      type="button"
                      :disabled="sourceSwitching || !currentTrack"
                      @click="handleConsoleMainAction">
                <Icon :icon="consoleMainIcon"
                      width="22"
                      height="22" />
                <span>{{ consoleMainLabel }}</span>
              </button>
              <div class="console-time-group">
                <span>{{ formatTime(audioStore.currentTime) }}</span>
                <span class="time-separator">/</span>
                <span>{{ formatTime(audioStore.duration) }}</span>
              </div>
            </div>

            <div class="console-right">
              <button class="console-pill-btn"
                      type="button"
                      @click="openSearchModal">
                搜索歌词
              </button>

              <button class="console-pill-btn"
                      type="button"
                      @click="toggleOriginalMode">
                {{ selectedMode === 'original' ? '关闭原唱' : '开启原唱' }}
              </button>

              <div class="tone-console-control">
                <button class="console-pill-btn"
                        type="button"
                        @click.stop="toggleTunePanel">
                  音调调节
                </button>
                <transition name="tone-panel">
                  <div v-if="showTunePanel"
                       class="tone-panel"
                       @click.stop>
                    <label class="tone-row">
                      <span>人声</span>
                      <input v-model.number="vocalLevel"
                             type="range"
                             min="0"
                             max="1.6"
                             step="0.01" />
                    </label>

                    <label class="tone-row">
                      <span>伴奏</span>
                      <input v-model.number="accompanimentLevel"
                             type="range"
                             min="0"
                             max="2.4"
                             step="0.01" />
                    </label>

                    <div class="tone-row tone-stepper-row">
                      <span>音调</span>
                      <div class="tone-stepper">
                        <button type="button"
                                @click="adjustPitchOffset(-1)">-</button>
                        <strong>{{ pitchDisplay }}</strong>
                        <button type="button"
                                @click="adjustPitchOffset(1)">+</button>
                      </div>
                    </div>

                    <label class="tone-check">
                      <input type="checkbox"
                             :checked="hearSelfVoice"
                             @change="handleHearSelfVoiceToggle" />
                      <span>听到自己歌声</span>
                    </label>
                  </div>
                </transition>
              </div>

              <button class="console-pill-btn ghost"
                      type="button"
                      @click="requestRestartRecording">
                重唱
              </button>

              <button class="console-pill-btn danger"
                      type="button"
                      :disabled="!canSubmitCurrentRecording"
                      @click="requestSubmitRecording">
                提交作品
              </button>
            </div>
          </section>

          <div class="karaoke-pitch-dock">
            <PitchLine :template-data="effectivePitchTemplate"
                       :current-time-ms="currentMs"
                       :is-playing="audioStore.isPlaying"
                       :live-samples="pitchTracePoints"
                       :realtime-score="realtimePitchScore"
                       :average-score="averagePitchScore"
                       :pitch-score="realtimePitchBreakdown.pitchScore"
                       :rhythm-score="realtimePitchBreakdown.rhythmScore" />
          </div>
        </template>

        <template v-else>
          <section class="mix-stage">
            <div class="mix-preview-panel">
              <div class="mix-preview-artwork">
                <img v-if="currentTrack?.cover"
                     :src="currentTrack.cover"
                     :alt="currentTrack.title" />
                <div v-else
                     class="mix-preview-fallback">
                  <Icon icon="mdi:microphone-variant"
                        width="48"
                        height="48" />
                </div>
              </div>
              <div class="mix-preview-meta">
                <p class="mix-preview-tag">录后调音台</p>
                <h2>{{ currentTrack?.title }}</h2>
                <span>{{ currentTrack?.artist || 'K歌作品' }}</span>
                <p>{{ mixDeskMessage }}</p>
              </div>
            </div>

            <div class="mix-control-panel">
              <div class="mix-control-card">
                <label class="mix-control-row">
                  <span>调音</span>
                  <input v-model.number="mixVocalTone"
                         type="range"
                         min="-8"
                         max="8"
                         step="0.5" />
                  <strong>{{ formatSignedValue(mixVocalTone, 'dB') }}</strong>
                </label>

                <label class="mix-control-row">
                  <span>人声音量</span>
                  <input v-model.number="mixVocalGain"
                         type="range"
                         min="0"
                         max="2"
                         step="0.01" />
                  <strong>{{ formatPercent(mixVocalGain) }}</strong>
                </label>

                <label class="mix-control-row">
                  <span>伴奏音量</span>
                  <input v-model.number="mixAccompanimentGain"
                         type="range"
                         min="0"
                         max="2.4"
                         step="0.01" />
                  <strong>{{ formatPercent(mixAccompanimentGain) }}</strong>
                </label>

                <label class="mix-control-row">
                  <span>人声移动</span>
                  <input v-model.number="mixVocalPan"
                         type="range"
                         min="-1"
                         max="1"
                         step="0.01" />
                  <strong>{{ formatPanLabel(mixVocalPan) }}</strong>
                </label>
              </div>

              <div class="mix-render-status"
                   :class="mixRenderState">
                <Icon :icon="mixRenderState === 'rendering' ? 'mdi:waveform' : 'mdi:tune-vertical'"
                      width="18"
                      height="18" />
                <span>{{ mixDeskStatusText }}</span>
              </div>
            </div>
          </section>

          <section class="karaoke-console-bar mix-console-bar">
            <div class="console-left">
              <button class="console-main-btn"
                      type="button"
                      :disabled="!canToggleMixPreview"
                      @click="toggleMixPreviewPlayback">
                <Icon :icon="mixPreviewIsPlaying ? 'mdi:pause' : 'mdi:play'"
                      width="22"
                      height="22" />
                <span>{{ mixPreviewIsPlaying ? '暂停' : '播放' }}</span>
              </button>
              <div class="console-time-group">
                <span>{{ formatTime(mixPreviewCurrentTime) }}</span>
                <span class="time-separator">/</span>
                <span>{{ formatTime(mixPreviewDuration) }}</span>
              </div>
            </div>

            <div class="console-right">
              <button class="console-pill-btn ghost"
                      type="button"
                      @click="requestRestartRecording">
                重唱
              </button>
            </div>
          </section>
        </template>
      </template>
    </div>

    <transition name="prepare-overlay-fade">
      <div v-if="showPreparationOverlay"
           class="karaoke-preparing-overlay">
        <div class="karaoke-preparing-card">
          <div class="karaoke-preparing-ring"
               :style="{ '--prepare-progress': `${preparationOverlayProgress}%` }">
            <div class="karaoke-preparing-ring-core">
              <strong>{{ preparationOverlayProgress }}%</strong>
              <span>真伴奏生成中</span>
            </div>
          </div>
          <h3>正在准备当前歌曲的真伴奏</h3>
          <p>{{ preparationOverlayMessage }}</p>
        </div>
      </div>
    </transition>

    <transition name="prepare-overlay-fade">
      <div v-if="showLeaveConfirm"
           class="karaoke-preparing-overlay leave-confirm-overlay">
        <div class="leave-confirm-card">
          <h3>{{ leaveConfirmTitle }}</h3>
          <p>{{ leaveConfirmMessage }}</p>
          <div class="leave-confirm-actions">
            <button class="console-pill-btn ghost"
                    type="button"
                    @click="cancelLeave">
              取消
            </button>
            <button class="console-pill-btn danger"
                    type="button"
                    @click="confirmLeave">
              确定退出
            </button>
          </div>
        </div>
      </div>
    </transition>

    <transition name="prepare-overlay-fade">
      <div v-if="showRestartConfirm"
           class="karaoke-preparing-overlay leave-confirm-overlay">
        <div class="leave-confirm-card">
          <h3>重新开始录制？</h3>
          <p>重新开始将不会保存当前录制内容。</p>
          <div class="leave-confirm-actions">
            <button class="console-pill-btn ghost"
                    type="button"
                    @click="cancelRestartRecording">
              取消
            </button>
            <button class="console-pill-btn danger"
                    type="button"
                    @click="confirmRestartRecording">
              确定重唱
            </button>
          </div>
        </div>
      </div>
    </transition>

    <transition name="prepare-overlay-fade">
      <div v-if="showStopConfirm"
           class="karaoke-preparing-overlay leave-confirm-overlay">
        <div class="leave-confirm-card">
          <h3>{{ submitConfirmTitle }}</h3>
          <p>{{ submitConfirmMessage }}</p>
          <div class="leave-confirm-actions">
            <button class="console-pill-btn ghost"
                    type="button"
                    @click="cancelStopRecording">
              取消
            </button>
            <button class="console-pill-btn danger"
                    type="button"
                    @click="confirmStopRecording">
              确定提交
            </button>
          </div>
        </div>
      </div>
    </transition>

    <LyricsSearchModal v-if="showSearchModal"
                       :key="searchModalKey"
                       :title="audioStore.searchKeyword || currentTrack?.title"
                       artist=""
                       :auto-search="!hasAutoSearched"
                       @close="handleSearchModalClose"
                       @select="handleSelectLyrics" />
  </div>
</template>

<script setup>
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from 'vue'
import { onBeforeRouteLeave, useRouter } from 'vue-router'
import { Icon } from '@iconify/vue'
import LyricsSearchModal from '../components/LyricsSearchModal.vue'
import PitchLine from '../components/PitchLine.vue'
import { useAudioStore } from '../stores/audio'
import downloadApi from '../api/download'
import karaokeApi from '../api/karaoke'
import lyricsApi from '../api/lyrics'
import { normalizeDownloadUrl } from '../config/api'
import { useKaraokeConsole } from '../composables/useKaraokeConsole'
import { KARAOKE_PRESETS } from '../constants/karaokePresets'
import { convertTraditionalLines, convertTraditionalText } from '../utils/chineseText'
import { normalizeLyricsLines, parseSyncedLyricsContent } from '../utils/lyrics'
import { getLyricCache, saveLyricCache } from '../utils/lyricCache'
import {
  calculateRealtimeScore,
  createScoreAccumulator,
} from '../utils/scoreUtils'
import { buildFallbackPitchTemplate } from '../utils/pitchTemplate'
import {
  toastError,
  toastInfo,
  toastSuccess,
  toastWarning,
} from '../utils/toast'

const router = useRouter()
const audioStore = useAudioStore()
const karaokeConsole = useKaraokeConsole()
const isMobileBrowser =
  typeof window !== 'undefined' &&
  /Android|iPhone|iPad|iPod|Mobile|HarmonyOS/i.test(navigator.userAgent || '')
const lightweightKaraokeMode = ref(Boolean(isMobileBrowser))

let karaokeEngineModulePromise = null
let audioExportModulePromise = null

const getKaraokeEngineModule = async () => {
  if (!karaokeEngineModulePromise) {
    karaokeEngineModulePromise = import('../utils/karaokeEngine')
  }

  return karaokeEngineModulePromise
}

const getKaraokeEngineInstance = async () => {
  const module = await getKaraokeEngineModule()
  return module.default
}

const getAudioExportModule = async () => {
  if (!audioExportModulePromise) {
    audioExportModulePromise = import('../utils/audioExport')
  }

  return audioExportModulePromise
}

const withKaraokeEngine = async (callback) => {
  if (lightweightKaraokeMode.value) {
    return null
  }

  const engine = await getKaraokeEngineInstance()
  return callback(engine)
}

const convertLyricsLines = async (lines) =>
  normalizeLyricsLines(convertTraditionalLines(lines))

const cloneTrackSnapshot = (track) => {
  if (!track) {
    return null
  }

  return {
    ...track,
  }
}

const previousPlayerSession = ref(null)
let hasRestoredPlayerSession = false

const currentTrack = ref(cloneTrackSnapshot(audioStore.currentAudio))
const lyrics = ref([])
const loading = ref(false)
const lyricsContainer = ref(null)
const lineRefs = ref({})
const currentMs = computed(() => audioStore.currentTime * 1000)
const currentLyricIndex = ref(-1)
const showSearchModal = ref(false)
const searchModalKey = ref(0)
const hasAutoSearched = ref(false)
const engineReady = ref(false)
const engineMessage = ref('')
const isUserScrolling = ref(false)
const isAutoScrolling = ref(false)
let scrollTimeout = null
let autoScrollTimeout = null

const selectedMode = ref('karaoke')
const matchedDownloadTask = ref(null)
const resolvedDownloadTaskId = ref('')
const karaokeTask = ref(null)
const karaokeStatusLoading = ref(false)
const karaokeStatusError = ref('')
const sourceSwitching = ref(false)
const autoPrepareTrueKaraoke = ref(false)
const providerStatus = ref(null)
const recordingState = ref('idle')
const recordingMessage = ref('')
const recordingCountdown = ref(0)
const recordCueIndex = ref(-1)
const songEndedDuringRecording = ref(false)
const showTunePanel = ref(false)
const pitchOffset = ref(0)
const takeBlob = ref(null)
const takeUrl = ref('')
const takeMeta = ref(null)
const karaokeStageView = ref('perform')
const showLeaveConfirm = ref(false)
const showRestartConfirm = ref(false)
const showStopConfirm = ref(false)
const activeRecordingSourceUrl = ref('')
const activeRecordingStartTime = ref(0)
const mixVocalGain = ref(1.08)
const mixAccompanimentGain = ref(1)
const mixVocalPan = ref(0)
const mixVocalTone = ref(0)
const mixRenderState = ref('idle')
const mixRenderMessage = ref('')
const mixPreviewUrl = ref('')
const mixPreviewBlob = ref(null)
const mixPreviewCurrentTime = ref(0)
const mixPreviewDuration = ref(0)
const mixPreviewIsPlaying = ref(false)
const pitchTemplate = ref(null)
const pitchTracePoints = ref([])
const lineScores = ref([])
const realtimePitchScore = ref(0)
const realtimePitchBreakdown = ref({
  pitchScore: 0,
  rhythmScore: 0,
  totalScore: 0,
  centOffset: null,
})
let karaokePollTimer = null
let recordCountdownTimer = null
let resolveRecordingCountdown = null
let preparationProgressTimer = null
let preparationUnlockTimer = null
let autoPrepareTimer = null
let mixPreviewAudio = null
let mixRenderTimer = null
let mixRenderToken = 0
let pitchMonitorFrame = null
let pitchPointId = 0
let lastPitchSampleTime = 0
let pendingLeaveTarget = null
let allowRouteLeaveOnce = false
let currentScoredNoteId = ''
const noteScoreAccumulator = createScoreAccumulator()

const capturePreviousPlayerSession = () => {
  previousPlayerSession.value = {
    track: cloneTrackSnapshot(audioStore.currentAudio),
    currentTime: audioStore.currentTime || 0,
    isPlaying: audioStore.isPlaying,
    sourceUrl:
      audioStore.audioElement?.currentSrc || audioStore.audioElement?.src || '',
  }
  hasRestoredPlayerSession = false
}

const restorePreviousPlayerSession = async () => {
  if (hasRestoredPlayerSession) {
    return
  }

  hasRestoredPlayerSession = true

  const snapshot = previousPlayerSession.value
  if (!snapshot?.track) {
    audioStore.stopAudio()
    return
  }

  try {
    await audioStore.playAudio(snapshot.track, {
      preserveFailures: true,
      sourceUrlOverride:
        snapshot.track.isDownloaded || snapshot.track.isLocal
          ? snapshot.sourceUrl || null
          : null,
      addToHistory: false,
      startAt: snapshot.currentTime,
      autoPlay: false,
    })
    audioStore.pauseAudio()
  } catch {
    audioStore.stopAudio()
  }
}

const vocalLevel = computed({
  get: () => karaokeConsole.state.vocalLevel,
  set: (value) => karaokeConsole.setVocalLevel(value),
})
const accompanimentLevel = computed({
  get: () => karaokeConsole.state.accompanimentLevel,
  set: (value) => karaokeConsole.setAccompanimentLevel(value),
})
const ambienceLevel = computed({
  get: () => karaokeConsole.state.ambienceLevel,
  set: (value) => karaokeConsole.setAmbienceLevel(value),
})
const hearSelfVoice = computed({
  get: () => karaokeConsole.state.hearSelf,
  set: (value) => karaokeConsole.setHearSelf(value),
})
const isMicReady = computed(() => karaokeConsole.state.micReady)
const isDownloadedTrack = computed(() =>
  Boolean(currentTrack.value?.isDownloaded)
)
const currentDownloadUrl = computed(() =>
  normalizeDownloadUrl(
    currentTrack.value?.downloadUrl,
    currentTrack.value?.filename
  )
)
const hasMatchedDownloadTask = computed(() =>
  Boolean(matchedDownloadTask.value)
)
const isDownloadPreparing = computed(() => {
  return (
    matchedDownloadTask.value?.status === 'waiting' ||
    matchedDownloadTask.value?.status === 'downloading'
  )
})
const isDownloadReady = computed(
  () => matchedDownloadTask.value?.status === 'completed'
)
const hasGeneratedStems = computed(() => {
  return (
    karaokeTask.value?.status === 'completed' &&
    Boolean(karaokeTask.value?.assets?.instrumentalUrl) &&
    Boolean(karaokeTask.value?.assets?.vocalsUrl)
  )
})
const shouldUseGuideTrack = computed(() => {
  return Boolean(
    hasGeneratedStems.value &&
      selectedMode.value === 'karaoke' &&
      karaokeTask.value?.assets?.guideUrl &&
      vocalLevel.value > 0.08
  )
})
const preferredProvider = computed(
  () => providerStatus.value?.preferredProvider || null
)
const hasDemucsProvider = computed(() => {
  return Boolean(
    providerStatus.value?.availableProviders?.some(
      (provider) => provider?.key === 'demucs'
    )
  )
})
const isGeneratingStems = computed(() => {
  return (
    karaokeTask.value?.status === 'waiting' ||
    karaokeTask.value?.status === 'processing'
  )
})
const primaryActionBusy = computed(
  () => karaokeStatusLoading.value || sourceSwitching.value
)
const preparationOverlayTargetProgress = computed(() => {
  if (!currentTrack.value) {
    return 0
  }

  if (hasGeneratedStems.value) {
    return 100
  }

  if (sourceSwitching.value) {
    return 72
  }

  if (matchedDownloadTask.value?.status === 'downloading') {
    const progress = Math.min(
      Math.max(Number(matchedDownloadTask.value?.progress || 0), 0),
      100
    )
    return Math.max(6, Math.round(6 + progress * 0.44))
  }

  if (matchedDownloadTask.value?.status === 'waiting') {
    return 8
  }

  if (karaokeTask.value?.status === 'waiting') {
    return 58
  }

  if (karaokeTask.value?.status === 'processing') {
    const progress = Math.min(
      Math.max(Number(karaokeTask.value?.progress || 0), 0),
      100
    )
    return Math.max(60, Math.round(60 + progress * 0.4))
  }

  if (karaokeStatusLoading.value) {
    return resolvedDownloadTaskId.value ? 54 : 14
  }

  return 0
})
const preparationOverlayProgress = ref(1)
const preparationOverlayMessage = computed(() => {
  if (matchedDownloadTask.value?.status === 'downloading') {
    return `正在下载歌曲资源 ${Math.round(
      matchedDownloadTask.value?.progress || 0
    )}% ，下载完成后会继续生成当前歌曲的真伴奏。`
  }

  if (matchedDownloadTask.value?.status === 'waiting') {
    return '歌曲已经进入准备队列，马上开始下载并接手后续生成。'
  }

  if (sourceSwitching.value) {
    return '歌曲已下载完成，正在切换到下载版音源。'
  }

  if (karaokeTask.value?.status === 'waiting') {
    return '已经进入真伴奏生成队列，请稍等片刻。'
  }

  if (karaokeTask.value?.status === 'processing') {
    return `Demucs 正在分离人声与伴奏 ${Math.round(
      karaokeTask.value?.progress || 0
    )}% ，完成前页面会保持锁定。`
  }

  if (karaokeStatusLoading.value) {
    return '正在检查这首歌的真伴奏状态并接管当前播放源。'
  }

  return '正在自动为当前歌曲准备真伴奏，请稍候。'
})
const showPreparationOverlay = computed(() => {
  return Boolean(
    currentTrack.value &&
      false &&
      !hasGeneratedStems.value &&
      !karaokeStatusError.value &&
      karaokeTask.value?.status !== 'failed'
  )
})
const karaokeStatusLabel = computed(() => {
  if (!currentTrack.value) {
    return '待机'
  }

  if (matchedDownloadTask.value?.status === 'downloading') {
    return '下载中'
  }

  if (matchedDownloadTask.value?.status === 'waiting') {
    return '待下载'
  }

  if (matchedDownloadTask.value?.status === 'failed') {
    return '下载失败'
  }

  if (matchedDownloadTask.value?.status === 'cancelled') {
    return '已取消'
  }

  if (!hasMatchedDownloadTask.value) {
    return isDownloadedTrack.value ? '未匹配' : '未下载'
  }

  if (!isDownloadedTrack.value) {
    return '待切换'
  }

  switch (karaokeTask.value?.status) {
    case 'waiting':
      return '排队中'
    case 'processing':
      return '生成中'
    case 'completed':
      return '已就绪'
    case 'failed':
      return '失败'
    default:
      return '未生成'
  }
})
const karaokeStatusClass = computed(() => {
  if (matchedDownloadTask.value?.status === 'downloading') {
    return 'processing'
  }

  if (matchedDownloadTask.value?.status === 'waiting') {
    return 'waiting'
  }

  return (
    karaokeTask.value?.status || (isDownloadedTrack.value ? 'idle' : 'pending')
  )
})
const karaokeProviderText = computed(() => {
  if (karaokeTask.value?.providerLabel) {
    if (karaokeTask.value?.quality === 'model') {
      return `本次缓存由 ${karaokeTask.value.providerLabel} 生成，K歌模式会默认保留一点原曲和声，方便跟唱。`
    }

    return `本次缓存由 ${karaokeTask.value.providerLabel} 生成，仍属于实验回退，所以鼓点和部分居中伴奏也会一起受影响。`
  }

  if (!preferredProvider.value) {
    return providerStatus.value?.message || ''
  }

  return preferredProvider.value.message || providerStatus.value?.message || ''
})
const karaokeSummaryText = computed(() => {
  if (!currentTrack.value) {
    return '先播放一首歌，再来生成可复用的伴奏缓存。'
  }

  if (matchedDownloadTask.value?.status === 'downloading') {
    const progress = Math.round(matchedDownloadTask.value?.progress || 0)
    if (autoPrepareTrueKaraoke.value) {
      return `正在下载这首歌 ${progress}% ，下载完会自动切到下载版并继续准备真伴奏。`
    }

    return `这首歌正在下载 ${progress}% ，下载完成后就能直接生成真伴奏。`
  }

  if (matchedDownloadTask.value?.status === 'waiting') {
    return autoPrepareTrueKaraoke.value
      ? '已经加入下载队列，完成后会自动继续准备真伴奏。'
      : '这首歌已经在下载队列里，完成后就能生成真伴奏。'
  }

  if (matchedDownloadTask.value?.status === 'failed') {
    return (
      matchedDownloadTask.value.error ||
      '上一次下载失败了，点主按钮会重新下载并继续准备真伴奏。'
    )
  }

  if (matchedDownloadTask.value?.status === 'cancelled') {
    return '下载任务已取消，点主按钮会重新下载并继续准备真伴奏。'
  }

  if (!hasMatchedDownloadTask.value && !isDownloadedTrack.value) {
    return '这首歌还没下载。点一次主按钮，我会帮你下载、切换到下载版，再继续生成真伴奏。'
  }

  if (isDownloadReady.value && !isDownloadedTrack.value) {
    return autoPrepareTrueKaraoke.value
      ? '下载已经完成，正在切到下载版继续准备真伴奏。'
      : '下载已经完成。点主按钮后会先切到下载版，再继续生成真伴奏。'
  }

  if (karaokeStatusLoading.value && !karaokeTask.value) {
    return '正在读取这首歌的伴奏状态...'
  }

  if (!resolvedDownloadTaskId.value) {
    return '暂时没匹配到这首歌的下载记录。你可以点主按钮让我直接下载并接手后续流程。'
  }

  if (!karaokeTask.value) {
    return '还没有生成过真伴奏，当前模式仍会回落到实验混音。'
  }

  if (
    karaokeTask.value.status === 'waiting' ||
    karaokeTask.value.status === 'processing'
  ) {
    return (
      karaokeTask.value.message ||
      '后台正在生成伴奏，完成后这里会自动切到可用状态。'
    )
  }

  if (karaokeTask.value.status === 'completed') {
    if (selectedMode.value === 'karaoke') {
      return '当前“伴奏开唱”会优先使用服务端生成的伴奏缓存。'
    }

    if (selectedMode.value === 'vocal') {
      return '当前“人声练唱”会优先使用服务端生成的人声参考轨。'
    }

    return '真伴奏已准备好，切到“伴奏开唱”或“人声练唱”会直接使用缓存文件。'
  }

  return (
    karaokeTask.value.error ||
    karaokeTask.value.message ||
    '伴奏生成失败，请稍后重试。'
  )
})
const primaryActionText = computed(() => {
  if (!currentTrack.value) {
    return '等待播放歌曲'
  }

  const isCurrentTrackDownloaded = Boolean(currentTrack.value?.isDownloaded)

  if (isDownloadPreparing.value) {
    const progress = Math.round(matchedDownloadTask.value?.progress || 0)
    return `${
      autoPrepareTrueKaraoke.value ? '下载中并自动准备' : '下载中'
    } ${progress}%`
  }

  if (
    !isCurrentTrackDownloaded &&
    ['failed', 'cancelled'].includes(matchedDownloadTask.value?.status)
  ) {
    return '重新下载并准备'
  }

  if (!hasMatchedDownloadTask.value && !isDownloadedTrack.value) {
    return '下载并准备真伴奏'
  }

  if (isDownloadReady.value && !isDownloadedTrack.value) {
    return '切到下载版并继续'
  }

  if (isGeneratingStems.value) {
    const progress = Math.round(karaokeTask.value?.progress || 0)
    return `${
      karaokeTask.value?.status === 'waiting' ? '排队中' : '生成中'
    } ${progress}%`
  }

  if (
    hasGeneratedStems.value &&
    karaokeTask.value?.quality === 'experimental' &&
    hasDemucsProvider.value
  ) {
    return '升级为 Demucs 真分离'
  }

  return hasGeneratedStems.value ? '重新生成伴奏' : '生成真伴奏'
})
const hasRecordedTake = computed(() =>
  Boolean(takeBlob.value && takeMeta.value)
)
const totalPerformanceScore = computed(() => {
  return lineScores.value.reduce(
    (sum, item) => sum + (Number.isFinite(item.score) ? item.score : 0),
    0
  )
})
const effectivePitchTemplate = computed(() => {
  if (
    Array.isArray(pitchTemplate.value?.notes) &&
    pitchTemplate.value.notes.length > 0
  ) {
    return pitchTemplate.value
  }

  if (!currentTrack.value || lyrics.value.length === 0) {
    return null
  }

  const durationMs = Math.max(
    Math.round((audioStore.duration || 0) * 1000),
    Number(lyrics.value[lyrics.value.length - 1]?.time || 0) + 3200
  )

  return buildFallbackPitchTemplate({
    trackId:
      currentTrack.value.downloadTaskId ||
      currentTrack.value.audioId ||
      currentTrack.value.id,
    title: currentTrack.value.title,
    artist: currentTrack.value.artist || '',
    durationMs,
    lyrics: lyrics.value,
  })
})
const averagePitchScore = computed(() => {
  const finalizedScores = lineScores.value
    .map((item) => Number(item.score))
    .filter((score) => Number.isFinite(score))

  const activeScore = Number(realtimePitchBreakdown.value.totalScore)
  if (
    Number.isFinite(activeScore) &&
    activeScore > 0 &&
    currentScoredNoteId &&
    !lineScores.value.some((item) => item.noteId === currentScoredNoteId)
  ) {
    finalizedScores.push(activeScore)
  }

  if (finalizedScores.length === 0) {
    return Math.round(Number(realtimePitchScore.value) || 0)
  }

  const total = finalizedScores.reduce((sum, score) => sum + score, 0)
  return Math.round(total / finalizedScores.length)
})
const hasReachedSubmitScore = computed(() => totalPerformanceScore.value >= 200)
const isMixDeskView = computed(() => karaokeStageView.value === 'mix')
const isRecordingActive = computed(() => recordingState.value === 'recording')
const isRecordingPaused = computed(() => recordingState.value === 'paused')
const isRecordingCountdown = computed(
  () => recordingState.value === 'countdown'
)
const isExportingWork = computed(() => recordingState.value === 'exporting')
const isRecordingBusy = computed(() => {
  return ['countdown', 'recording', 'paused', 'exporting'].includes(
    recordingState.value
  )
})
const effectiveRecordCueIndex = computed(() => {
  if (recordCueIndex.value >= 0 && lyrics.value[recordCueIndex.value]) {
    return recordCueIndex.value
  }

  return currentLyricIndex.value >= 0 ? currentLyricIndex.value : -1
})
const recordCueTimeMs = computed(() => {
  const cueLine = lyrics.value[effectiveRecordCueIndex.value]
  if (cueLine) {
    return cueLine.time
  }

  return Math.max(audioStore.currentTime * 1000, 0)
})
const recordCueTimeSeconds = computed(() => recordCueTimeMs.value / 1000)
const recordingElapsedSeconds = computed(() => {
  if (!['countdown', 'recording', 'paused'].includes(recordingState.value)) {
    return 0
  }

  return Math.max(audioStore.currentTime - activeRecordingStartTime.value, 0)
})
const hasCrossedNextLyric = computed(() => {
  if (lyrics.value.length > 1 && effectiveRecordCueIndex.value >= 0) {
    return currentLyricIndex.value > effectiveRecordCueIndex.value
  }

  return recordingElapsedSeconds.value >= 5
})
const canSubmitCurrentRecording = computed(() => {
  return ['recording', 'paused'].includes(recordingState.value)
})
const consoleMainLabel = computed(() => {
  if (recordingState.value === 'recording') {
    return '暂停'
  }

  if (recordingState.value === 'paused') {
    return '继续'
  }

  return '开始录制'
})
const consoleMainIcon = computed(() => {
  if (recordingState.value === 'recording') {
    return 'mdi:pause'
  }

  if (recordingState.value === 'paused') {
    return 'mdi:play'
  }

  return 'mdi:record-rec'
})
const pitchDisplay = computed(() => {
  return pitchOffset.value > 0
    ? `+${pitchOffset.value}`
    : `${pitchOffset.value}`
})
const submitConfirmTitle = computed(() => {
  return songEndedDuringRecording.value
    ? '提交当前作品？'
    : '歌曲还没录完，确定提交作品吗？'
})
const submitConfirmMessage = computed(() => {
  return songEndedDuringRecording.value
    ? '确定结束并保存当前录制内容吗？'
    : '歌曲还没录完，确定在当前这里结束录制并进入调音台吗？'
})
const mixDeskStatusText = computed(() => {
  if (mixRenderState.value === 'rendering') {
    return mixRenderMessage.value || '正在重新渲染当前录音...'
  }

  if (mixRenderState.value === 'error') {
    return mixRenderMessage.value || '当前试听生成失败'
  }

  return mixRenderMessage.value || '调好后可以继续试听或重唱。'
})
const mixDeskMessage = computed(() => {
  if (mixRenderState.value === 'rendering') {
    return '正在把你刚录好的片段和伴奏重新合成为试听版本。'
  }

  if (mixRenderState.value === 'error') {
    return mixRenderMessage.value || '当前试听生成失败，请稍后再试。'
  }

  return '左边会自动播放你刚录好的版本，右边可以继续细调人声和伴奏。'
})
const canToggleMixPreview = computed(() => {
  return Boolean(mixPreviewUrl.value && mixRenderState.value !== 'rendering')
})
const shouldWarnBeforeLeave = computed(() => {
  return (
    ['countdown', 'recording', 'paused'].includes(recordingState.value) ||
    hasRecordedTake.value
  )
})
const leaveConfirmTitle = computed(() => {
  return '退出当前 K歌页？'
})
const leaveConfirmMessage = computed(() => {
  if (['countdown', 'recording', 'paused'].includes(recordingState.value)) {
    return '当前退出后，这次录制内容不会保存。'
  }

  if (hasRecordedTake.value) {
    return '当前退出后，这段还没保存的录音会直接丢失。'
  }

  return '当前退出会离开 K歌页。'
})

const formatTime = (time) => {
  if (!time || Number.isNaN(time)) {
    return '0:00'
  }

  const minutes = Math.floor(time / 60)
  const seconds = Math.floor(time % 60)
  return `${minutes}:${String(seconds).padStart(2, '0')}`
}

const formatPercent = (value) => `${Math.round(Number(value || 0) * 100)}%`

const formatSignedValue = (value, suffix = '') => {
  const normalizedValue = Number(value || 0)
  const prefix = normalizedValue > 0 ? '+' : ''
  return `${prefix}${normalizedValue}${suffix}`
}

const formatPanLabel = (value) => {
  const normalizedValue = Number(value || 0)
  if (Math.abs(normalizedValue) < 0.02) {
    return '居中'
  }

  const percentage = Math.round(Math.abs(normalizedValue) * 100)
  return normalizedValue < 0 ? `左 ${percentage}%` : `右 ${percentage}%`
}

const resetPitchTrace = () => {
  pitchTracePoints.value = []
  pitchPointId = 0
}

const resetPerformanceScoring = () => {
  lineScores.value = []
  songEndedDuringRecording.value = false
  lastPitchSampleTime = 0
  currentScoredNoteId = ''
  noteScoreAccumulator.reset()
  realtimePitchScore.value = 0
  realtimePitchBreakdown.value = {
    pitchScore: 0,
    rhythmScore: 0,
    totalScore: 0,
    centOffset: null,
  }
  resetPitchTrace()
}

const appendPitchPoint = (
  { pitch = 0, rawPitch = 0, voiced = false, probability = 0 },
  snapshot,
  sampleTimeMs
) => {
  const nextPoint = {
    id: (pitchPointId += 1),
    timeMs: sampleTimeMs,
    frequency: pitch || 0,
    rawFrequency: rawPitch || 0,
    voiced,
    probability,
    totalScore: snapshot.totalScore || 0,
    noteId: snapshot.activeNote?.id || '',
  }

  pitchTracePoints.value = [...pitchTracePoints.value.slice(-239), nextPoint]
}

const getPitchTemplateNotes = () => {
  return Array.isArray(effectivePitchTemplate.value?.notes)
    ? effectivePitchTemplate.value.notes
    : []
}

const getNoteSortIndex = (noteId) => {
  if (!noteId) {
    return Number.MAX_SAFE_INTEGER
  }

  const notes = getPitchTemplateNotes()
  const noteIndex = notes.findIndex((note) => note.id === noteId)
  return noteIndex >= 0 ? noteIndex : Number.MAX_SAFE_INTEGER
}

const commitLineScore = (noteId) => {
  if (!noteId || lineScores.value.some((item) => item.noteId === noteId)) {
    return null
  }

  const result = noteScoreAccumulator.finalize(noteId)
  if (!result) {
    return null
  }

  lineScores.value = [
    ...lineScores.value,
    {
      noteId,
      score: result.totalScore,
      pitchScore: result.pitchScore,
      rhythmScore: result.rhythmScore,
    },
  ].sort((a, b) => getNoteSortIndex(a.noteId) - getNoteSortIndex(b.noteId))
  return result
}

const commitCurrentPitchNoteScore = () => {
  if (!currentScoredNoteId) {
    return
  }

  commitLineScore(currentScoredNoteId)
  currentScoredNoteId = ''
}

const finalizeAllPendingLineScores = () => {
  commitCurrentPitchNoteScore()

  getPitchTemplateNotes().forEach((note) => {
    commitLineScore(note.id)
  })
}

const stopPitchMonitoring = () => {
  if (pitchMonitorFrame) {
    cancelAnimationFrame(pitchMonitorFrame)
    pitchMonitorFrame = null
  }
}

const runPitchMonitoringFrame = () => {
  stopPitchMonitoring()

  const tick = () => {
    pitchMonitorFrame = requestAnimationFrame(tick)

    if (recordingState.value !== 'recording') {
      lastPitchSampleTime = 0
      return
    }

    const metrics = karaokeConsole.getLiveMetrics()
    if (!metrics) {
      return
    }

    const sampleTimeMs = Math.max((audioStore.currentTime || 0) * 1000, 0)
    if (lastPitchSampleTime > 0 && sampleTimeMs - lastPitchSampleTime < 96) {
      return
    }

    lastPitchSampleTime = sampleTimeMs

    const snapshot = calculateRealtimeScore({
      detectedFrequency: metrics.pitch || 0,
      currentTimeMs: sampleTimeMs,
      templateNotes: getPitchTemplateNotes(),
      rhythmToleranceMs: 220,
    })

    const nextNoteId = snapshot.activeNote?.id || ''
    if (currentScoredNoteId && currentScoredNoteId !== nextNoteId) {
      commitLineScore(currentScoredNoteId)
    }

    currentScoredNoteId = nextNoteId

    if (nextNoteId) {
      noteScoreAccumulator.add(nextNoteId, snapshot)
    }

    realtimePitchScore.value = snapshot.totalScore || 0
    realtimePitchBreakdown.value = {
      pitchScore: snapshot.pitchScore || 0,
      rhythmScore: snapshot.rhythmScore || 0,
      totalScore: snapshot.totalScore || 0,
      centOffset: snapshot.centOffset,
    }

    appendPitchPoint(metrics, snapshot, sampleTimeMs)
  }

  pitchMonitorFrame = requestAnimationFrame(tick)
}

const stopPreparationProgressTimer = () => {
  if (preparationProgressTimer) {
    clearInterval(preparationProgressTimer)
    preparationProgressTimer = null
  }
}

const stopPreparationUnlockTimer = () => {
  if (preparationUnlockTimer) {
    clearTimeout(preparationUnlockTimer)
    preparationUnlockTimer = null
  }
}

const stopAutoPrepareTimer = () => {
  if (autoPrepareTimer) {
    clearTimeout(autoPrepareTimer)
    autoPrepareTimer = null
  }
}

const syncPreparationOverlayProgress = (target) => {
  const normalizedTarget = Math.min(Math.max(Math.round(target || 0), 0), 100)
  stopPreparationProgressTimer()

  if (normalizedTarget === preparationOverlayProgress.value) {
    return
  }

  preparationProgressTimer = setInterval(() => {
    if (preparationOverlayProgress.value === normalizedTarget) {
      stopPreparationProgressTimer()
      return
    }

    const delta =
      normalizedTarget > preparationOverlayProgress.value
        ? Math.max(
            Math.ceil(
              (normalizedTarget - preparationOverlayProgress.value) / 8
            ),
            1
          )
        : -1

    const nextValue = preparationOverlayProgress.value + delta

    if (
      (delta > 0 && nextValue >= normalizedTarget) ||
      (delta < 0 && nextValue <= normalizedTarget)
    ) {
      preparationOverlayProgress.value = normalizedTarget
      stopPreparationProgressTimer()
      return
    }

    preparationOverlayProgress.value = nextValue
  }, 28)
}

const startPreparationLock = () => {
  preparationOverlayProgress.value = 0
}

const releasePreparationLock = ({ delay = 0 } = {}) => {
  stopPreparationUnlockTimer()

  const finalize = () => {
    preparationOverlayProgress.value = 0
  }

  if (delay > 0) {
    preparationUnlockTimer = setTimeout(() => {
      finalize()
      preparationUnlockTimer = null
    }, delay)
    return
  }

  finalize()
}

const stopMixRenderTimer = () => {
  if (mixRenderTimer) {
    clearTimeout(mixRenderTimer)
    mixRenderTimer = null
  }
}

const revokeMixPreviewUrl = () => {
  if (mixPreviewUrl.value) {
    URL.revokeObjectURL(mixPreviewUrl.value)
    mixPreviewUrl.value = ''
  }
}

const pauseMixPreviewAudio = () => {
  if (!mixPreviewAudio) {
    return
  }

  mixPreviewAudio.pause()
  mixPreviewIsPlaying.value = false
}

const resetMixPreview = ({ preserveMessage = true } = {}) => {
  stopMixRenderTimer()
  mixRenderToken += 1
  pauseMixPreviewAudio()
  revokeMixPreviewUrl()
  mixPreviewBlob.value = null
  mixPreviewCurrentTime.value = 0
  mixPreviewDuration.value = 0
  karaokeStageView.value = 'perform'
  mixRenderState.value = 'idle'

  if (!preserveMessage) {
    mixRenderMessage.value = ''
  }
}

const mountMixPreview = async ({
  blob,
  autoplay = true,
  preserveTime = false,
} = {}) => {
  if (!blob || !mixPreviewAudio) {
    return
  }

  const targetTime = preserveTime ? mixPreviewCurrentTime.value : 0
  pauseMixPreviewAudio()
  revokeMixPreviewUrl()

  const previewUrl = URL.createObjectURL(blob)
  mixPreviewUrl.value = previewUrl
  mixPreviewBlob.value = blob
  mixPreviewAudio.src = previewUrl
  mixPreviewAudio.load()

  const applyTime = () => {
    if (!mixPreviewAudio) {
      return
    }

    try {
      mixPreviewAudio.currentTime = Math.max(targetTime, 0)
      mixPreviewCurrentTime.value = mixPreviewAudio.currentTime
    } catch {}
  }

  if (mixPreviewAudio.readyState >= 1) {
    applyTime()
  } else {
    mixPreviewAudio.addEventListener('loadedmetadata', applyTime, {
      once: true,
    })
  }

  if (!autoplay) {
    return
  }

  try {
    await mixPreviewAudio.play()
    mixPreviewIsPlaying.value = true
  } catch {
    mixPreviewIsPlaying.value = false
  }
}

const resetMixControls = () => {
  mixVocalGain.value = 1.08
  mixAccompanimentGain.value = 1
  mixVocalPan.value = 0
  mixVocalTone.value = 0
}

const revokeTakeUrl = () => {
  if (takeUrl.value) {
    URL.revokeObjectURL(takeUrl.value)
    takeUrl.value = ''
  }
}

const clearRecordedTake = ({ preserveMessage = true } = {}) => {
  revokeTakeUrl()
  resetMixPreview({ preserveMessage: true })
  stopPitchMonitoring()
  takeBlob.value = null
  takeMeta.value = null
  activeRecordingSourceUrl.value = ''
  activeRecordingStartTime.value = 0
  resetPerformanceScoring()

  if (!preserveMessage) {
    recordingMessage.value = ''
  }
}

const cleanupKaraokeBeforeLeave = async () => {
  stopRecordingCountdown()
  stopPitchMonitoring()
  showTunePanel.value = false
  showLeaveConfirm.value = false
  showStopConfirm.value = false
  showRestartConfirm.value = false

  const activeRecorder = karaokeConsole.getRecorderInstance()
  if (
    activeRecorder &&
    ['recording', 'paused'].includes(recordingState.value)
  ) {
    try {
      await activeRecorder.stop()
    } catch {}
  }

  clearRecordedTake({ preserveMessage: false })
  recordingState.value = 'idle'
  recordingMessage.value = ''
  setRecordCueIndex(-1)
  audioStore.suppressEndedAutoAdvance = false
  try {
    await karaokeConsole.closeMicrophone()
  } catch {}
}

const finishLeaveTo = async (target = null) => {
  await cleanupKaraokeBeforeLeave()
  await restorePreviousPlayerSession()
  allowRouteLeaveOnce = true

  if (target?.fullPath) {
    await router.push(target.fullPath)
    return
  }

  if (window.history.length > 1) {
    router.back()
    return
  }

  await router.push('/')
}

const requestLeave = async () => {
  pendingLeaveTarget = null
  showLeaveConfirm.value = true
}

const cancelLeave = () => {
  pendingLeaveTarget = null
  showLeaveConfirm.value = false
}

const confirmLeave = async () => {
  const target = pendingLeaveTarget
  pendingLeaveTarget = null
  await finishLeaveTo(target)
}

const requestRestartRecording = () => {
  showTunePanel.value = false
  showRestartConfirm.value = true
}

const cancelRestartRecording = () => {
  showRestartConfirm.value = false
}

const confirmRestartRecording = async () => {
  showRestartConfirm.value = false
  await handleRestartRecording()
}

const requestSubmitRecording = () => {
  if (!canSubmitCurrentRecording.value) {
    return
  }

  finalizeAllPendingLineScores()

  if (!songEndedDuringRecording.value && !hasReachedSubmitScore.value) {
    recordingMessage.value = '您唱的分数太低了，再加加油。'
    toastWarning('您唱的分数太低了，再加加油')
    return
  }

  showTunePanel.value = false
  if (songEndedDuringRecording.value) {
    void stopRecording()
    return
  }

  showStopConfirm.value = true
}

const cancelStopRecording = () => {
  showStopConfirm.value = false
}

const confirmStopRecording = async () => {
  showStopConfirm.value = false
  await stopRecording()
}

const stopRecordingCountdown = () => {
  if (recordCountdownTimer) {
    clearInterval(recordCountdownTimer)
    recordCountdownTimer = null
  }

  if (resolveRecordingCountdown) {
    resolveRecordingCountdown(false)
    resolveRecordingCountdown = null
  }

  recordingCountdown.value = 0

  if (recordingState.value === 'countdown') {
    recordingState.value = isMicReady.value ? 'ready' : 'idle'
  }
}

const getRecordingSourceUrl = () => {
  if (selectedMode.value === 'karaoke' && getPreferredPlaybackSourceUrl()) {
    return getPreferredPlaybackSourceUrl()
  }

  if (karaokeTask.value?.assets?.instrumentalUrl) {
    return karaokeTask.value.assets.instrumentalUrl
  }

  if (currentTrack.value?.isDownloaded && currentDownloadUrl.value) {
    return currentDownloadUrl.value
  }

  return (
    audioStore.audioElement?.currentSrc ||
    audioStore.audioElement?.src ||
    currentTrack.value?.audioUrl ||
    ''
  )
}

const ensureRecorderReady = async ({ silent = false } = {}) => {
  const result = await karaokeConsole.openMicrophone()

  if (!result.success) {
    recordingMessage.value = result.message || '麦克风准备失败'
    if (!silent) {
      toastError(recordingMessage.value)
    }
    return false
  }

  recordingMessage.value = result.message || '麦克风已就绪。'

  if (!isRecordingBusy.value) {
    recordingState.value = 'ready'
  }

  return true
}

const setRecordCueIndex = (index) => {
  if (index >= 0 && lyrics.value[index]) {
    recordCueIndex.value = index
  } else {
    recordCueIndex.value = -1
  }
}

const armCurrentLyricLine = () => {
  setRecordCueIndex(currentLyricIndex.value)
  if (effectiveRecordCueIndex.value >= 0) {
    toastInfo(`已把第 ${effectiveRecordCueIndex.value + 1} 句设为录唱起点`)
    return
  }

  toastInfo('当前没有命中的歌词句子，会从当前播放位置开始录')
}

const seekToRecordCue = () => {
  audioStore.updateCurrentTime(recordCueTimeSeconds.value)
}

const handleConsoleMainAction = async () => {
  if (recordingState.value === 'recording') {
    pauseRecording()
    return
  }

  if (recordingState.value === 'paused') {
    resumeRecording()
    return
  }

  await beginRecording()
}

const toggleOriginalMode = async () => {
  await selectMode(selectedMode.value === 'original' ? 'karaoke' : 'original')
}

const toggleTunePanel = () => {
  showTunePanel.value = !showTunePanel.value
}

const scheduleMixPreviewRender = ({
  autoplay = true,
  preserveTime = true,
  immediate = false,
} = {}) => {
  if (!takeBlob.value || !takeMeta.value) {
    return
  }

  stopMixRenderTimer()

  const execute = async () => {
    if (!takeBlob.value || !takeMeta.value) {
      return
    }

    const renderToken = ++mixRenderToken
    mixRenderState.value = 'rendering'
    mixRenderMessage.value = '正在生成当前调音版本...'

    try {
      const { renderKaraokeWork } = await getAudioExportModule()
      const renderedWork = await renderKaraokeWork({
        accompanimentUrl: takeMeta.value.accompanimentUrl,
        vocalBlob: takeBlob.value,
        vocalOffsetSeconds: takeMeta.value.startTime || 0,
        accompanimentGain: mixAccompanimentGain.value,
        vocalGain: mixVocalGain.value,
        vocalPan: mixVocalPan.value,
        vocalTone: mixVocalTone.value,
      })

      if (renderToken !== mixRenderToken) {
        return
      }

      mixPreviewDuration.value = renderedWork.duration || 0
      mixRenderState.value = 'ready'
      mixRenderMessage.value = '当前录音已经准备好，可以继续细调。'
      karaokeStageView.value = 'mix'
      await mountMixPreview({
        blob: renderedWork.blob,
        autoplay,
        preserveTime,
      })
    } catch (error) {
      if (renderToken !== mixRenderToken) {
        return
      }

      mixRenderState.value = 'error'
      mixRenderMessage.value = error?.message || '当前试听生成失败'
      toastError(mixRenderMessage.value)
    }
  }

  if (immediate) {
    void execute()
    return
  }

  mixRenderTimer = setTimeout(() => {
    mixRenderTimer = null
    void execute()
  }, 260)
}

const openMixDesk = ({ autoplay = true, preserveTime = false } = {}) => {
  karaokeStageView.value = 'mix'
  scheduleMixPreviewRender({
    autoplay,
    preserveTime,
    immediate: true,
  })
}

const toggleMixPreviewPlayback = async () => {
  if (!mixPreviewAudio || !mixPreviewUrl.value) {
    return
  }

  if (mixPreviewIsPlaying.value) {
    pauseMixPreviewAudio()
    return
  }

  try {
    await mixPreviewAudio.play()
    mixPreviewIsPlaying.value = true
  } catch {
    mixPreviewIsPlaying.value = false
  }
}

const handleHearSelfVoiceToggle = async (event) => {
  const nextValue = Boolean(event.target.checked)

  if (nextValue && !isMicReady.value) {
    const ready = await ensureRecorderReady({ silent: true })
    if (!ready) {
      return
    }
  }

  hearSelfVoice.value = nextValue
}

const adjustPitchOffset = (delta) => {
  pitchOffset.value = Math.min(Math.max(pitchOffset.value + delta, -4), 4)
}

const applyPitchOffset = async () => {
  await withKaraokeEngine((engine) => engine.setPitchSemitones(pitchOffset.value))
}

const resetPitchOffset = async () => {
  pitchOffset.value = 0
  await withKaraokeEngine((engine) => engine.setPitchSemitones(0))
}

const normalizeComparableUrl = (value) => {
  if (!value || typeof value !== 'string') {
    return ''
  }

  try {
    return new URL(value, window.location.origin).toString()
  } catch {
    return value
  }
}

const stopKaraokeStatusPolling = () => {
  if (karaokePollTimer) {
    clearInterval(karaokePollTimer)
    karaokePollTimer = null
  }
}

const getComparableAudioId = (track) => {
  if (!track) {
    return ''
  }

  if (track.audioId != null && track.audioId !== '') {
    return String(track.audioId)
  }

  if (typeof track.id === 'string' && track.id.startsWith('downloaded_')) {
    return track.id.slice('downloaded_'.length)
  }

  return track.id != null ? String(track.id) : ''
}

const resolveDownloadTaskForTrack = async (track) => {
  if (!track) {
    return null
  }

  const result = await downloadApi.getDownloadList()
  if (!result.success || !Array.isArray(result.data)) {
    return null
  }

  const normalizedTrackUrl = normalizeComparableUrl(
    normalizeDownloadUrl(track.downloadUrl, track.filename)
  )
  const targetAudioId = getComparableAudioId(track)
  const tasks = result.data.filter(Boolean)

  const matchedTask =
    tasks.find((task) => task.id === track.downloadTaskId) ||
    tasks.find((task) => {
      const taskUrl = normalizeComparableUrl(
        normalizeDownloadUrl(task.downloadUrl, task.filename)
      )
      return normalizedTrackUrl && taskUrl === normalizedTrackUrl
    }) ||
    tasks.find(
      (task) => targetAudioId && String(task.audioId ?? '') === targetAudioId
    ) ||
    tasks.find((task) => task.title === track.title)

  return matchedTask || null
}

const buildDownloadedTrackFromTask = (task) => {
  if (!task) {
    return null
  }

  return {
    id: task.audioId ? `downloaded_${task.audioId}` : task.id,
    audioId: task.audioId,
    downloadTaskId: task.id,
    title: task.title,
    artist: currentTrack.value?.artist || '已下载',
    cover: task.cover || currentTrack.value?.cover || '',
    filename: task.filename,
    audioUrl: normalizeDownloadUrl(task.downloadUrl, task.filename),
    isDownloaded: true,
    downloadUrl: normalizeDownloadUrl(task.downloadUrl, task.filename),
    bvid: task.bvid || currentTrack.value?.bvid,
    cid: task.cid || currentTrack.value?.cid,
  }
}

const switchToDownloadedTrack = async (task) => {
  const downloadedTrack = buildDownloadedTrackFromTask(task)
  if (!downloadedTrack) {
    return false
  }

  const alreadyUsingDownloadedTrack =
    currentTrack.value?.isDownloaded &&
    currentTrack.value?.downloadTaskId === task.id

  matchedDownloadTask.value = task
  resolvedDownloadTaskId.value = task.id

  if (alreadyUsingDownloadedTrack) {
    return true
  }

  await audioStore.playAudio(downloadedTrack, {
    preserveFailures: true,
    addToHistory: false,
    startAt: audioStore.currentTime,
    autoPlay: audioStore.isPlaying,
  })
  currentTrack.value = {
    ...(currentTrack.value || {}),
    ...downloadedTrack,
  }

  return true
}

const setLineRef = (el, index) => {
  if (el) {
    lineRefs.value[index] = el
  }
}

const updateCurrentLyricIndex = () => {
  if (lyrics.value.length === 0) {
    currentLyricIndex.value = -1
    return
  }

  const activeIndex = lyrics.value.findIndex((line, index) => {
    if (index === lyrics.value.length - 1) {
      return currentMs.value >= line.time
    }

    return (
      currentMs.value >= line.time &&
      currentMs.value <
        (lyrics.value[index + 1]?.time ?? Number.POSITIVE_INFINITY)
    )
  })

  currentLyricIndex.value = activeIndex
}

const scrollToActiveLine = () => {
  if (
    isUserScrolling.value ||
    currentLyricIndex.value < 0 ||
    !lyricsContainer.value ||
    !lineRefs.value[currentLyricIndex.value]
  ) {
    return
  }

  const target = lineRefs.value[currentLyricIndex.value]
  const container = lyricsContainer.value
  const offset =
    target.offsetTop - container.clientHeight / 2 + target.clientHeight / 2
  const maxScrollTop = Math.max(
    container.scrollHeight - container.clientHeight,
    0
  )
  const nextTop = Math.min(Math.max(offset, 0), maxScrollTop)

  if (Math.abs(container.scrollTop - nextTop) < 4 && maxScrollTop > 0) {
    return
  }

  if (autoScrollTimeout) {
    clearTimeout(autoScrollTimeout)
  }

  isAutoScrolling.value = true

  if (maxScrollTop > 0) {
    container.scrollTo({
      top: nextTop,
      behavior: 'smooth',
    })
  } else {
    target.scrollIntoView({
      block: 'center',
      behavior: 'smooth',
    })
  }

  autoScrollTimeout = setTimeout(() => {
    isAutoScrolling.value = false
    autoScrollTimeout = null
  }, 420)
}

const handleLyricsScroll = () => {
  if (isAutoScrolling.value) {
    return
  }

  isUserScrolling.value = true

  if (scrollTimeout) {
    clearTimeout(scrollTimeout)
  }

  scrollTimeout = setTimeout(() => {
    isUserScrolling.value = false
    scrollToActiveLine()
  }, 1200)
}

const seekToLine = (time, index = -1) => {
  if (isRecordingBusy.value) {
    return
  }

  if (index >= 0) {
    setRecordCueIndex(index)
  }

  audioStore.updateCurrentTime(time / 1000)
}

const startRecordingCountdown = () => {
  stopRecordingCountdown()
  recordingState.value = 'countdown'
  recordingCountdown.value = 3

  return new Promise((resolve) => {
    resolveRecordingCountdown = resolve
    recordCountdownTimer = setInterval(() => {
      recordingCountdown.value -= 1

      if (recordingCountdown.value <= 0) {
        if (recordCountdownTimer) {
          clearInterval(recordCountdownTimer)
          recordCountdownTimer = null
        }
        recordingCountdown.value = 0
        recordingState.value = isMicReady.value ? 'ready' : 'idle'
        resolveRecordingCountdown = null
        resolve(true)
      }
    }, 1000)
  })
}

const beginRecording = async ({
  skipPreflight = false,
  forceStartAt = null,
} = {}) => {
  if (!currentTrack.value || isRecordingBusy.value) {
    return
  }

  karaokeStageView.value = 'perform'
  showStopConfirm.value = false
  pauseMixPreviewAudio()

  let recordingSourceUrl = ''

  if (!skipPreflight) {
    await syncPreferredPlaybackSource()

    const ready = await ensureRecorderReady()
    if (!ready) {
      return
    }

    recordingSourceUrl = getRecordingSourceUrl()
    if (!recordingSourceUrl) {
      toastError('当前没拿到可录制的伴奏音源')
      return
    }
  } else {
    recordingSourceUrl = getRecordingSourceUrl()
  }

  clearRecordedTake()
  resetMixControls()
  songEndedDuringRecording.value = false
  audioStore.pauseAudio()
  const targetStartTime = Number.isFinite(forceStartAt)
    ? Math.max(forceStartAt, 0)
    : recordCueTimeSeconds.value
  audioStore.updateCurrentTime(targetStartTime)
  await nextTick()

  recordingMessage.value = `将从 ${formatTime(targetStartTime)} 开始录制`
  const countdownCompleted = await startRecordingCountdown()
  if (!countdownCompleted) {
    return
  }

  const startTime = targetStartTime
  activeRecordingSourceUrl.value = recordingSourceUrl
  activeRecordingStartTime.value = startTime
  audioStore.updateCurrentTime(startTime)

  const activeRecorder = karaokeConsole.getRecorderInstance()
  if (!activeRecorder) {
    recordingState.value = 'idle'
    toastError('麦克风当前不可用，请重新打开后再试')
    return
  }

  const result = await activeRecorder.start({
    startTime,
  })

  if (!result.success) {
    recordingState.value = 'ready'
    toastError(result.message || '开始录制失败')
    return
  }

  recordingState.value = 'recording'
  recordingMessage.value = '录制中，暂停后可以继续接着唱。'
  audioStore.resumeAudio()
  runPitchMonitoringFrame()
}

const pauseRecording = () => {
  const activeRecorder = karaokeConsole.getRecorderInstance()
  if (!activeRecorder || recordingState.value !== 'recording') {
    return
  }

  activeRecorder.pause()
  audioStore.pauseAudio()
  recordingState.value = 'paused'
  recordingMessage.value = '录制已暂停，可以继续或结束本次录音。'
}

const resumeRecording = () => {
  const activeRecorder = karaokeConsole.getRecorderInstance()
  if (!activeRecorder || recordingState.value !== 'paused') {
    return
  }

  activeRecorder.resume()
  audioStore.resumeAudio()
  recordingState.value = 'recording'
  recordingMessage.value = '继续录制中。'
}

const finalizeRecordingTake = async ({
  stopAtOverride = null,
  silentSuccess = false,
} = {}) => {
  const activeRecorder = karaokeConsole.getRecorderInstance()
  if (
    !activeRecorder ||
    !['recording', 'paused'].includes(recordingState.value)
  ) {
    return false
  }

  audioStore.pauseAudio()
  stopPitchMonitoring()
  const stopAt = Number.isFinite(stopAtOverride)
    ? stopAtOverride
    : audioStore.currentTime
  const result = await activeRecorder.stop()

  if (!result.success) {
    recordingState.value = 'ready'
    toastError(result.message || '录制失败')
    return false
  }

  revokeTakeUrl()
  finalizeAllPendingLineScores()
  takeBlob.value = result.blob
  takeUrl.value = URL.createObjectURL(result.blob)
  takeMeta.value = {
    startTime: result.startTime || activeRecordingStartTime.value,
    duration: Math.max(
      stopAt - (result.startTime || activeRecordingStartTime.value),
      0
    ),
    accompanimentUrl: activeRecordingSourceUrl.value || getRecordingSourceUrl(),
    recordedAt: Date.now(),
    mode: selectedMode.value,
  }
  recordingState.value = isMicReady.value ? 'ready' : 'idle'
  recordingMessage.value = '这段已经录好了，正在进入调音台。'
  resetMixControls()
  openMixDesk({
    autoplay: true,
    preserveTime: false,
  })

  if (!silentSuccess) {
    toastSuccess('录唱片段已保存')
  }

  return true
}

const stopRecording = async () => {
  await finalizeRecordingTake()
}

const redoRecording = () => {
  clearRecordedTake()
  recordingMessage.value = '已清空上一次录音，可以重新开唱。'
}

const handleRestartRecording = async () => {
  stopRecordingCountdown()
  showStopConfirm.value = false
  stopPitchMonitoring()
  songEndedDuringRecording.value = false

  await syncPreferredPlaybackSource()
  const ready = await ensureRecorderReady()
  if (!ready) {
    return
  }

  const recordingSourceUrl = getRecordingSourceUrl()
  if (!recordingSourceUrl) {
    toastError('当前没拿到可录制的伴奏音源')
    return
  }

  if (['recording', 'paused'].includes(recordingState.value)) {
    const activeRecorder = karaokeConsole.getRecorderInstance()
    if (activeRecorder) {
      try {
        await activeRecorder.stop()
      } catch {}
    }
  }

  redoRecording()
  audioStore.pauseAudio()
  setRecordCueIndex(-1)
  audioStore.updateCurrentTime(0)
  recordingState.value = 'idle'
  recordingMessage.value = '已从歌曲开头重新开始录制。'
  await beginRecording({
    skipPreflight: true,
    forceStartAt: 0,
  })
}

const openSearchModal = () => {
  if (!currentTrack.value) {
    return
  }

  showTunePanel.value = false
  searchModalKey.value += 1
  showSearchModal.value = true
}

const handleSearchModalClose = () => {
  showSearchModal.value = false
  hasAutoSearched.value = false
}

const applyLyricsData = async (parsedLyrics, overrideTitle = '') => {
  lyrics.value = parsedLyrics
  updateCurrentLyricIndex()

  if (currentTrack.value && parsedLyrics.length > 0) {
    audioStore.saveLyricsCache(currentTrack.value.id, parsedLyrics)
    saveLyricCache(
      currentTrack.value,
      overrideTitle || currentTrack.value.title,
      parsedLyrics
    )
  }
}

const handleSelectLyrics = async (lyricsData) => {
  showSearchModal.value = false
  hasAutoSearched.value = true

  let parsedLyrics = []

  if (lyricsData.parsedLyrics) {
    parsedLyrics = await convertLyricsLines(lyricsData.parsedLyrics)
  } else if (lyricsData.syncedLyrics) {
    const result = await lyricsApi.parseLyrics(lyricsData.syncedLyrics)
    if (result.success) {
      parsedLyrics = await convertLyricsLines(result.data)
    } else {
      parsedLyrics = await convertLyricsLines(
        parseSyncedLyricsContent(lyricsData.syncedLyrics)
      )
    }
  } else if (lyricsData.plainLyrics) {
    parsedLyrics = normalizeLyricsLines(
      lyricsData.plainLyrics
        .split('\n')
        .filter((line) => line.trim())
        .map((line, index) => ({
          time: index * 5000,
          text: convertTraditionalText(line.trim()),
        }))
    )
  }

  await applyLyricsData(
    parsedLyrics,
    lyricsData.title || lyricsData.song || currentTrack.value?.title
  )
}

const tryLoadCachedLyrics = (track) => {
  if (!track) {
    return false
  }

  const localCache = getLyricCache(track)
  if (localCache?.lyrics?.length) {
    lyrics.value = localCache.lyrics
    hasAutoSearched.value = true
    updateCurrentLyricIndex()

    if (localCache.title) {
      track.title = localCache.title
    }

    if (!track.artist && localCache.artist) {
      track.artist = localCache.artist
    }

    return true
  }

  const storeCache = audioStore.getLyricsCache(track.id)
  if (storeCache?.length) {
    lyrics.value = storeCache
    hasAutoSearched.value = true
    updateCurrentLyricIndex()
    return true
  }

  return false
}

const autoFetchLyrics = async (track) => {
  if (!track) {
    return
  }

  loading.value = true
  try {
    const result = await lyricsApi.searchLyrics(track.title, track.artist)
    if (
      !result.success ||
      !Array.isArray(result.data) ||
      result.data.length === 0
    ) {
      return
    }

    const firstResult = result.data[0]

    if (firstResult.syncedLyrics) {
      const parsed = await lyricsApi.parseLyrics(firstResult.syncedLyrics)
      if (parsed.success) {
        await applyLyricsData(
          await convertLyricsLines(parsed.data),
          firstResult.song || track.title
        )
      } else {
        await applyLyricsData(
          await convertLyricsLines(
            parseSyncedLyricsContent(firstResult.syncedLyrics)
          ),
          firstResult.song || track.title
        )
      }
      return
    }

    if (firstResult.plainLyrics) {
      const plainLyrics = normalizeLyricsLines(
        firstResult.plainLyrics
          .split('\n')
          .filter((line) => line.trim())
          .map((line, index) => ({
            time: index * 5000,
            text: convertTraditionalText(line.trim()),
          }))
      )
      await applyLyricsData(plainLyrics, firstResult.song || track.title)
    }
  } finally {
    loading.value = false
  }
}

const loadLyricsForTrack = async (track, { allowAutoSearch = false } = {}) => {
  lyrics.value = []
  lineRefs.value = {}
  hasAutoSearched.value = false

  if (!track) {
    return
  }

  if (tryLoadCachedLyrics(track)) {
    return
  }

  if (allowAutoSearch) {
    await autoFetchLyrics(track)
  }
}

const refreshPitchTemplate = async (track = currentTrack.value) => {
  if (!track || lyrics.value.length === 0) {
    pitchTemplate.value = null
    return
  }

  const inferredDurationMs = Math.max(
    Math.round((audioStore.duration || 0) * 1000),
    Number(lyrics.value[lyrics.value.length - 1]?.time || 0) + 3200
  )

  const result = await karaokeApi.getPitchTemplate({
    trackId: track.downloadTaskId || track.audioId || track.id,
    title: track.title,
    artist: track.artist || '',
    durationMs: inferredDurationMs,
    lyrics: lyrics.value.map((line) => ({
      time: Number(line.time || 0),
      text: line.text || '',
    })),
  })

  if (!result.success) {
    return
  }

  pitchTemplate.value = result.data || null
}

const applyProviderStatus = (providers) => {
  if (providers) {
    providerStatus.value = providers
  }
}

const refreshProviderStatus = async () => {
  if (lightweightKaraokeMode.value) {
    providerStatus.value = null
    return
  }

  const result = await karaokeApi.getProviders()
  if (result.success) {
    applyProviderStatus(result.providers)
  }
}

const refreshKaraokeStatus = async (
  track = currentTrack.value,
  { forceLookup = false } = {}
) => {
  if (lightweightKaraokeMode.value) {
    matchedDownloadTask.value = null
    resolvedDownloadTaskId.value = ''
    karaokeTask.value = null
    karaokeStatusError.value = ''
    stopKaraokeStatusPolling()
    return
  }

  if (!track) {
    matchedDownloadTask.value = null
    resolvedDownloadTaskId.value = ''
    karaokeTask.value = null
    karaokeStatusError.value = ''
    stopKaraokeStatusPolling()
    await refreshProviderStatus()
    return
  }

  karaokeStatusLoading.value = true
  karaokeStatusError.value = ''

  try {
    const matchedTask =
      !forceLookup && matchedDownloadTask.value
        ? matchedDownloadTask.value
        : await resolveDownloadTaskForTrack(track)

    matchedDownloadTask.value = matchedTask
    resolvedDownloadTaskId.value = matchedTask?.id || ''

    if (!matchedTask) {
      karaokeTask.value = null
      stopKaraokeStatusPolling()
      await refreshProviderStatus()
      return
    }

    if (
      matchedTask.status === 'waiting' ||
      matchedTask.status === 'downloading'
    ) {
      karaokeTask.value = null

      if (!karaokePollTimer) {
        karaokePollTimer = setInterval(() => {
          void refreshKaraokeStatus(currentTrack.value, { forceLookup: true })
        }, 2000)
      }
      return
    }

    if (matchedTask.status !== 'completed') {
      karaokeTask.value = null
      stopKaraokeStatusPolling()
      return
    }

    if (autoPrepareTrueKaraoke.value && !track.isDownloaded) {
      const switched = await switchToDownloadedTrack(matchedTask)
      if (switched) {
        return
      }
    }

    const result = await karaokeApi.getDownloadKaraokeStatus(matchedTask.id)
    if (!result.success) {
      karaokeStatusError.value = result.message || '读取伴奏状态失败'
      stopKaraokeStatusPolling()
      return
    }

    applyProviderStatus(result.providers)
    karaokeTask.value = result.data

    if (
      karaokeTask.value?.status === 'waiting' ||
      karaokeTask.value?.status === 'processing'
    ) {
      if (!karaokePollTimer) {
        karaokePollTimer = setInterval(() => {
          void refreshKaraokeStatus(currentTrack.value)
        }, 2000)
      }
    } else {
      stopKaraokeStatusPolling()
    }

    if (
      autoPrepareTrueKaraoke.value &&
      track.isDownloaded &&
      !isGeneratingStems.value &&
      !hasGeneratedStems.value
    ) {
      autoPrepareTrueKaraoke.value = false
      await handleGenerateKaraoke()
      return
    }

    if (hasGeneratedStems.value) {
      autoPrepareTrueKaraoke.value = false
    }
  } finally {
    karaokeStatusLoading.value = false
  }
}

const handleGenerateKaraoke = async () => {
  const track = currentTrack.value
  if (!track?.isDownloaded) {
    karaokeStatusError.value = '请先准备下载版歌曲，再继续生成真伴奏'
    return
  }

  karaokeStatusError.value = ''
  karaokeStatusLoading.value = true

  try {
    const taskId =
      resolvedDownloadTaskId.value ||
      (await resolveDownloadTaskForTrack(track))?.id

    resolvedDownloadTaskId.value = taskId

    if (!taskId) {
      karaokeStatusError.value =
        '没找到这首歌的下载记录，建议从下载列表播放这首歌后再回来生成'
      return
    }

    const result = await karaokeApi.generateDownloadKaraoke(taskId, {
      force:
        hasGeneratedStems.value &&
        (karaokeTask.value?.quality !== 'experimental' ||
          hasDemucsProvider.value),
    })

    if (!result.success) {
      applyProviderStatus(result.providers)
      karaokeStatusError.value = result.message || '伴奏生成失败'
      return
    }

    applyProviderStatus(result.providers)
    karaokeTask.value = result.data
    if (
      karaokeTask.value?.status === 'waiting' ||
      karaokeTask.value?.status === 'processing'
    ) {
      if (!karaokePollTimer) {
        karaokePollTimer = setInterval(() => {
          void refreshKaraokeStatus(currentTrack.value)
        }, 2000)
      }
    } else {
      stopKaraokeStatusPolling()
      await syncPreferredPlaybackSource()
    }
  } finally {
    karaokeStatusLoading.value = false
  }
}

const handlePrimaryTrueKaraokeAction = async () => {
  const track = currentTrack.value
  if (!track || primaryActionBusy.value) {
    return
  }

  karaokeStatusError.value = ''

  if (
    !track.isDownloaded &&
    (!matchedDownloadTask.value ||
      ['failed', 'cancelled'].includes(matchedDownloadTask.value?.status))
  ) {
    karaokeStatusLoading.value = true
    autoPrepareTrueKaraoke.value = true

    try {
      const result = await downloadApi.downloadAudio(track)
      if (!result.success || !result.taskId) {
        karaokeStatusError.value = result.message || '歌曲下载失败'
        autoPrepareTrueKaraoke.value = false
        return
      }

      matchedDownloadTask.value = {
        id: result.taskId,
        title: track.title,
        audioId: getComparableAudioId(track),
        cover: track.cover,
        status: 'waiting',
        progress: 0,
      }
      resolvedDownloadTaskId.value = result.taskId
    } finally {
      karaokeStatusLoading.value = false
    }

    await refreshKaraokeStatus(track, { forceLookup: true })
    return
  }

  if (isDownloadPreparing.value) {
    autoPrepareTrueKaraoke.value = true
    await refreshKaraokeStatus(track, { forceLookup: true })
    return
  }

  if (isDownloadReady.value && !track.isDownloaded) {
    autoPrepareTrueKaraoke.value = true
    const switched = await switchToDownloadedTrack(matchedDownloadTask.value)
    if (!switched) {
      autoPrepareTrueKaraoke.value = false
      karaokeStatusError.value = '切换到下载版失败，请稍后重试'
    }
    return
  }

  autoPrepareTrueKaraoke.value = false
  await handleGenerateKaraoke()
}

const maybeAutoPrepareTrueKaraoke = async (track = currentTrack.value) => {
  if (!track || primaryActionBusy.value) {
    return
  }

  if (hasGeneratedStems.value || isGeneratingStems.value) {
    return
  }

  autoPrepareTrueKaraoke.value = true
  await handlePrimaryTrueKaraokeAction()
}

const scheduleAutoPrepareTrueKaraoke = (track = currentTrack.value) => {
  stopAutoPrepareTimer()

  if (
    lightweightKaraokeMode.value ||
    !track ||
    hasGeneratedStems.value ||
    isGeneratingStems.value
  ) {
    return
  }

  const targetTrackId = track.id
  autoPrepareTimer = setTimeout(() => {
    autoPrepareTimer = null

    if (!currentTrack.value || currentTrack.value.id !== targetTrackId) {
      return
    }

    void maybeAutoPrepareTrueKaraoke(currentTrack.value)
  }, 900)
}

const getPreferredPlaybackSourceUrl = () => {
  if (!currentTrack.value?.isDownloaded) {
    return ''
  }

  if (
    hasGeneratedStems.value &&
    selectedMode.value === 'karaoke' &&
    shouldUseGuideTrack.value &&
    karaokeTask.value?.assets?.guideUrl
  ) {
    return karaokeTask.value.assets.guideUrl
  }

  if (
    hasGeneratedStems.value &&
    selectedMode.value === 'karaoke' &&
    karaokeTask.value?.assets?.instrumentalUrl
  ) {
    return karaokeTask.value.assets.instrumentalUrl
  }

  if (
    hasGeneratedStems.value &&
    selectedMode.value === 'vocal' &&
    karaokeTask.value?.assets?.vocalsUrl
  ) {
    return karaokeTask.value.assets.vocalsUrl
  }

  return currentDownloadUrl.value || ''
}

const syncPreferredPlaybackSource = async () => {
  if (
    lightweightKaraokeMode.value ||
    !currentTrack.value?.isDownloaded ||
    !audioStore.audioElement
  ) {
    return
  }

  const preferredSourceUrl = getPreferredPlaybackSourceUrl()
  if (!preferredSourceUrl) {
    return
  }

  const normalizedTargetUrl = normalizeComparableUrl(preferredSourceUrl)
  const normalizedCurrentUrl = normalizeComparableUrl(
    audioStore.audioElement.currentSrc || audioStore.audioElement.src
  )

  if (normalizedTargetUrl === normalizedCurrentUrl || sourceSwitching.value) {
    return
  }

  sourceSwitching.value = true
  try {
    await audioStore.playAudio(currentTrack.value, {
      preserveFailures: true,
      sourceUrlOverride: preferredSourceUrl,
      addToHistory: false,
      startAt: audioStore.currentTime,
      autoPlay: audioStore.isPlaying,
    })
    currentTrack.value = {
      ...(currentTrack.value || {}),
      ...(audioStore.currentAudio || {}),
      downloadUrl:
        audioStore.currentAudio?.downloadUrl ||
        currentTrack.value?.downloadUrl ||
        '',
    }
  } finally {
    sourceSwitching.value = false
  }
}

const syncKaraokeEngine = async () => {
  if (lightweightKaraokeMode.value) {
    engineReady.value = false
    engineMessage.value = '当前设备已进入轻量模式，不自动加载混音、录制和真伴奏。'
    return
  }

  if (!audioStore.audioElement) {
    engineReady.value = false
    engineMessage.value = '当前还没有可接管的播放实例，歌词功能仍可使用。'
    return
  }

  const result = await withKaraokeEngine((engine) =>
    engine.attach(audioStore.audioElement)
  )

  if (!result?.success) {
    engineReady.value = false
    engineMessage.value = '设备暂不支持实验 K歌混音，已保留歌词跟唱模式。'
    return
  }

  engineReady.value = true
  engineMessage.value = result.pitchSupported
    ? 'K歌混音和实时变调已接入。'
    : 'K歌混音已接入，实时变调会按浏览器能力自动降级。'
  await withKaraokeEngine((engine) =>
    engine.applyLevels({
      vocal: vocalLevel.value,
      accompaniment: accompanimentLevel.value,
      ambience: ambienceLevel.value,
    })
  )
  await withKaraokeEngine((engine) => engine.setPitchSemitones(pitchOffset.value))
}

const selectMode = async (mode) => {
  selectedMode.value = mode
  const preset = KARAOKE_PRESETS[mode] || KARAOKE_PRESETS.karaoke
  vocalLevel.value = preset.vocal
  accompanimentLevel.value = preset.accompaniment
  ambienceLevel.value = preset.ambience

  if (lightweightKaraokeMode.value) {
    return
  }

  await withKaraokeEngine((engine) => engine.applyPreset(mode))
  await syncPreferredPlaybackSource()
}

const startFreshRecordingSession = async () => {
  if (lightweightKaraokeMode.value || !currentTrack.value) {
    return
  }

  showTunePanel.value = false
  showStopConfirm.value = false
  showRestartConfirm.value = false
  setRecordCueIndex(-1)

  await beginRecording({
    forceStartAt: 0,
  })
}

const togglePlay = () => {
  if (audioStore.isPlaying) {
    audioStore.pauseAudio()
    return
  }

  audioStore.resumeAudio()
}

const playPrevious = async () => {
  await audioStore.playPrevious()
}

const playNext = async () => {
  await audioStore.playNext()
}

const handleDocumentClick = (event) => {
  if (showTunePanel.value && !event.target.closest('.tone-console-control')) {
    showTunePanel.value = false
  }
}

onBeforeRouteLeave((to) => {
  if (allowRouteLeaveOnce) {
    allowRouteLeaveOnce = false
    return true
  }

  if (!shouldWarnBeforeLeave.value) {
    return true
  }

  pendingLeaveTarget = to
  showLeaveConfirm.value = true
  return false
})

watch(
  () => currentTrack.value?.id,
  async () => {
    const track = currentTrack.value
    stopAutoPrepareTimer()
    releasePreparationLock()
    preparationOverlayProgress.value = 0
    showStopConfirm.value = false
    if (['countdown', 'recording', 'paused'].includes(recordingState.value)) {
      await karaokeConsole.closeMicrophone()
    }
    stopRecordingCountdown()
    clearRecordedTake()
    recordingState.value = isMicReady.value ? 'ready' : 'idle'
    recordingMessage.value = ''
    setRecordCueIndex(-1)
    stopKaraokeStatusPolling()
    matchedDownloadTask.value = null
    resolvedDownloadTaskId.value = ''
    karaokeTask.value = null
    karaokeStatusError.value = ''
    await loadLyricsForTrack(track, { allowAutoSearch: true })
    if (lightweightKaraokeMode.value) {
      engineReady.value = false
      engineMessage.value = '当前设备已进入轻量模式，仅保留歌词和音准条。'
      return
    }
    await refreshKaraokeStatus(track, { forceLookup: true })
    await syncKaraokeEngine()
    await syncPreferredPlaybackSource()
    scheduleAutoPrepareTrueKaraoke(track)
  }
)

watch(
  () => [
    currentTrack.value?.id,
    lyrics.value.length,
    lyrics.value.length > 0
      ? lyrics.value[lyrics.value.length - 1]?.time || 0
      : 0,
    Math.round((audioStore.duration || 0) * 1000),
  ],
  async ([trackId, lyricCount]) => {
    if (!trackId || !lyricCount) {
      pitchTemplate.value = null
      return
    }

    await refreshPitchTemplate(currentTrack.value)
  },
  { immediate: true }
)

watch(
  () => audioStore.audioElement,
  async () => {
    if (lightweightKaraokeMode.value) {
      return
    }

    await syncKaraokeEngine()
    await syncPreferredPlaybackSource()
    applyPitchOffset()
  }
)

watch(
  [vocalLevel, accompanimentLevel, ambienceLevel],
  ([vocal, accompaniment, ambience]) => {
    if (lightweightKaraokeMode.value) {
      return
    }

    void withKaraokeEngine((engine) =>
      engine.applyLevels({
        vocal,
        accompaniment,
        ambience,
      })
    )
  }
)

watch(shouldUseGuideTrack, async () => {
  if (lightweightKaraokeMode.value) {
    return
  }

  await syncPreferredPlaybackSource()
})

watch(pitchOffset, () => {
  if (lightweightKaraokeMode.value) {
    return
  }

  void applyPitchOffset()
})

watch(
  preparationOverlayTargetProgress,
  (target) => {
    if (!showPreparationOverlay.value && target < 100) {
      return
    }

    syncPreparationOverlayProgress(
      showPreparationOverlay.value ? Math.max(target, 1) : target
    )
  },
  { immediate: true }
)

watch(showPreparationOverlay, (visible) => {
  if (visible) {
    syncPreparationOverlayProgress(
      Math.max(preparationOverlayTargetProgress.value, 1)
    )
    return
  }

  stopPreparationProgressTimer()
})

watch(
  hasGeneratedStems,
  (ready) => {
    if (!ready) {
      return
    }

    preparationOverlayProgress.value = 100
    releasePreparationLock({ delay: 220 })
  },
  { immediate: true }
)

watch(
  () => karaokeTask.value?.status,
  (status) => {
    if (status === 'completed') {
      preparationOverlayProgress.value = 100
      releasePreparationLock({ delay: 220 })
      return
    }

    if (status === 'failed') {
      releasePreparationLock()
    }
  }
)

watch(karaokeStatusError, (error) => {
  if (error) {
    releasePreparationLock()
  }
})

watch(
  currentMs,
  () => {
    updateCurrentLyricIndex()
  },
  { immediate: true }
)

watch(
  currentLyricIndex,
  () => {
    nextTick(() => {
      scrollToActiveLine()
    })
  },
  { immediate: true }
)

watch([mixVocalGain, mixAccompanimentGain, mixVocalPan, mixVocalTone], () => {
  if (!isMixDeskView.value || !hasRecordedTake.value) {
    return
  }

  scheduleMixPreviewRender({
    autoplay: false,
    preserveTime: true,
  })
})

watch(
  () => audioStore.endedEventNonce,
  async () => {
    if (!audioStore.suppressEndedAutoAdvance) {
      return
    }

    if (
      !currentTrack.value ||
      audioStore.lastEndedTrackId !== currentTrack.value.id
    ) {
      return
    }

    if (['recording', 'paused'].includes(recordingState.value)) {
      songEndedDuringRecording.value = true
      await finalizeRecordingTake({
        stopAtOverride:
          audioStore.lastEndedTime ||
          audioStore.duration ||
          audioStore.currentTime,
        silentSuccess: true,
      })
    }
  }
)

watch(
  () => karaokeTask.value?.status,
  async (status) => {
    if (lightweightKaraokeMode.value) {
      return
    }

    if (status === 'completed') {
      await syncPreferredPlaybackSource()
    }
  }
)

const handlePageVisibilityChange = () => {
  if (document.visibilityState === 'hidden') {
    stopKaraokeStatusPolling()
    stopPitchMonitoring()
    stopPreparationProgressTimer()
    return
  }

  if (lightweightKaraokeMode.value) {
    return
  }

  if (recordingState.value === 'recording') {
    runPitchMonitoringFrame()
  }

  if (currentTrack.value) {
    void refreshKaraokeStatus(currentTrack.value)
  }
}

onMounted(async () => {
  capturePreviousPlayerSession()
  document.addEventListener('click', handleDocumentClick)
  document.addEventListener('visibilitychange', handlePageVisibilityChange)
  mixPreviewAudio = new Audio()
  mixPreviewAudio.preload = 'auto'
  mixPreviewAudio.addEventListener('loadedmetadata', () => {
    mixPreviewDuration.value = mixPreviewAudio?.duration || 0
  })
  mixPreviewAudio.addEventListener('timeupdate', () => {
    mixPreviewCurrentTime.value = mixPreviewAudio?.currentTime || 0
  })
  mixPreviewAudio.addEventListener('play', () => {
    mixPreviewIsPlaying.value = true
  })
  mixPreviewAudio.addEventListener('pause', () => {
    mixPreviewIsPlaying.value = false
  })
  mixPreviewAudio.addEventListener('ended', () => {
    mixPreviewIsPlaying.value = false
    mixPreviewCurrentTime.value = 0
  })
  audioStore.suppressEndedAutoAdvance = true
  await loadLyricsForTrack(currentTrack.value, { allowAutoSearch: true })
  if (lightweightKaraokeMode.value) {
    selectedMode.value = 'original'
    await selectMode('original')
    engineReady.value = false
    engineMessage.value = '当前设备已进入轻量模式，不自动加载混音、录制和真伴奏。'
  } else {
    await refreshProviderStatus()
    await refreshKaraokeStatus(currentTrack.value, { forceLookup: true })
    await syncKaraokeEngine()
    await selectMode(selectedMode.value)
    scheduleAutoPrepareTrueKaraoke(currentTrack.value)

    if (currentTrack.value) {
      await startFreshRecordingSession()
    }
  }
})

onUnmounted(() => {
  document.removeEventListener('click', handleDocumentClick)
  document.removeEventListener('visibilitychange', handlePageVisibilityChange)
  stopKaraokeStatusPolling()
  stopRecordingCountdown()
  stopPreparationProgressTimer()
  stopPreparationUnlockTimer()
  stopAutoPrepareTimer()
  showLeaveConfirm.value = false
  showRestartConfirm.value = false
  showStopConfirm.value = false
  pendingLeaveTarget = null
  clearRecordedTake()
  resetPitchOffset()
  stopMixRenderTimer()
  audioStore.suppressEndedAutoAdvance = false
  audioStore.pauseAudio()
  void karaokeConsole.closeMicrophone()

  if (mixPreviewAudio) {
    mixPreviewAudio.pause()
    mixPreviewAudio.removeAttribute('src')
    mixPreviewAudio.load()
    mixPreviewAudio = null
  }

  if (scrollTimeout) {
    clearTimeout(scrollTimeout)
    scrollTimeout = null
  }

  if (autoScrollTimeout) {
    clearTimeout(autoScrollTimeout)
    autoScrollTimeout = null
  }

  void restorePreviousPlayerSession()
  if (karaokeEngineModulePromise) {
    void karaokeEngineModulePromise
      .then(({ default: engine }) => engine.reset())
      .catch(() => {})
  }
})
</script>

<style scoped>
.karaoke-page {
  --karaoke-primary: #38bdf8;
  --karaoke-primary-strong: #0ea5e9;
  --karaoke-primary-soft: #93c5fd;
  --karaoke-primary-deep: #2563eb;
  --karaoke-primary-border: rgba(96, 165, 250, 0.22);
  --karaoke-primary-surface: rgba(59, 130, 246, 0.12);
  --karaoke-primary-surface-strong: rgba(37, 99, 235, 0.2);
  --karaoke-primary-text: #dbeafe;
  position: relative;
  min-height: var(--app-viewport-height);
  padding: calc(24px + var(--safe-area-top))
    calc(24px + var(--safe-area-right))
    calc(150px + var(--safe-area-bottom))
    calc(24px + var(--safe-area-left));
  overflow-x: hidden;
  overflow-y: auto;
  background: radial-gradient(
      circle at top,
      rgba(56, 189, 248, 0.16),
      transparent 34%
    ),
    linear-gradient(180deg, #09111f 0%, #0d1726 45%, #111827 100%);
}

.karaoke-backdrop {
  position: absolute;
  inset: 0;
  pointer-events: none;
}

.backdrop-orb {
  position: absolute;
  border-radius: 999px;
  filter: blur(90px);
  opacity: 0.5;
}

.orb-a {
  width: 320px;
  height: 320px;
  top: -80px;
  right: -60px;
  background: rgba(14, 165, 233, 0.25);
}

.orb-b {
  width: 280px;
  height: 280px;
  left: -90px;
  bottom: 20%;
  background: rgba(59, 130, 246, 0.18);
}

.backdrop-grid {
  position: absolute;
  inset: 0;
  background-image: linear-gradient(
      rgba(255, 255, 255, 0.03) 1px,
      transparent 1px
    ),
    linear-gradient(90deg, rgba(255, 255, 255, 0.03) 1px, transparent 1px);
  background-size: 26px 26px;
  mask-image: linear-gradient(
    180deg,
    transparent,
    rgba(0, 0, 0, 0.7) 20%,
    black 80%,
    transparent
  );
}

.karaoke-shell {
  position: relative;
  z-index: 1;
  max-width: 1120px;
  margin: 0 auto;
}

.karaoke-back-btn {
  position: fixed;
  top: calc(var(--safe-area-top) + 18px);
  left: calc(var(--safe-area-left) + 18px);
  z-index: 8;
  display: inline-flex;
  align-items: center;
  gap: 8px;
  min-height: 42px;
  padding: 10px 14px;
  border: 1px solid rgba(148, 163, 184, 0.14);
  border-radius: 999px;
  background: rgba(11, 16, 24, 0.78);
  color: var(--text-primary);
  backdrop-filter: blur(16px);
  cursor: pointer;
  transition: all 0.2s ease;
}

.karaoke-back-btn:hover {
  background: rgba(18, 32, 57, 0.9);
  border-color: var(--karaoke-primary-border);
}

.lyrics-stage {
  min-height: calc(var(--app-viewport-height) - 126px);
  padding: 0;
}

.stage-lyrics-scroll {
  min-height: calc(var(--app-viewport-height) - 126px);
  max-height: calc(var(--app-viewport-height) - 126px);
  padding: 28px 0 156px;
}

.stage-line {
  grid-template-columns: 1fr;
  justify-items: center;
  text-align: center;
  width: min(860px, 100%);
  margin: 0 auto;
  padding: 18px 18px;
}

.stage-line .line-text-wrap {
  align-items: center;
}

.stage-line .line-text {
  font-size: clamp(20px, 2.4vw, 30px);
  line-height: 1.5;
}

.stage-line.active {
  transform: none;
  background: linear-gradient(
    135deg,
    rgba(56, 189, 248, 0.18),
    rgba(37, 99, 235, 0.12)
  );
}

.karaoke-pitch-dock {
  position: fixed;
  left: 50%;
  bottom: calc(96px + var(--safe-area-bottom));
  z-index: 7;
  width: min(
    1120px,
    calc(100vw - 40px - var(--safe-area-left) - var(--safe-area-right))
  );
  transform: translateX(-50%);
  pointer-events: none;
}

.karaoke-pitch-dock :deep(.pitch-line-card) {
  width: 100%;
  margin: 0;
  pointer-events: auto;
}

.mix-stage {
  min-height: calc(var(--app-viewport-height) - 126px);
  padding: 78px 0 156px;
  display: grid;
  grid-template-columns: minmax(280px, 360px) minmax(0, 1fr);
  gap: 22px;
  align-items: start;
}

.mix-preview-panel,
.mix-control-panel {
  border-radius: 28px;
  border: 1px solid rgba(96, 165, 250, 0.14);
  background: rgba(11, 18, 31, 0.88);
  box-shadow: 0 24px 60px rgba(2, 6, 23, 0.32);
  backdrop-filter: blur(18px);
}

.mix-preview-panel {
  padding: 20px;
  display: flex;
  flex-direction: column;
  gap: 18px;
}

.mix-preview-artwork {
  aspect-ratio: 1 / 1;
  border-radius: 24px;
  overflow: hidden;
  background: rgba(15, 23, 42, 0.9);
  border: 1px solid rgba(255, 255, 255, 0.05);
}

.mix-preview-artwork img,
.mix-preview-artwork .mix-preview-fallback {
  width: 100%;
  height: 100%;
}

.mix-preview-artwork img {
  object-fit: cover;
  display: block;
}

.mix-preview-fallback {
  display: flex;
  align-items: center;
  justify-content: center;
  color: rgba(191, 219, 254, 0.88);
  background: linear-gradient(
    135deg,
    rgba(37, 99, 235, 0.24),
    rgba(14, 165, 233, 0.12)
  );
}

.mix-preview-meta {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.mix-preview-tag {
  margin: 0;
  font-size: 12px;
  font-weight: 700;
  letter-spacing: 0.18em;
  color: rgba(125, 211, 252, 0.82);
  text-transform: uppercase;
}

.mix-preview-meta h2 {
  margin: 0;
  color: white;
  font-size: clamp(24px, 2.2vw, 32px);
}

.mix-preview-meta span {
  color: rgba(186, 230, 253, 0.8);
  font-size: 15px;
}

.mix-preview-meta p {
  margin: 0;
  color: rgba(226, 232, 240, 0.72);
  line-height: 1.75;
  font-size: 14px;
}

.mix-control-panel {
  padding: 26px;
  display: flex;
  flex-direction: column;
  gap: 18px;
}

.mix-control-card {
  display: grid;
  gap: 18px;
}

.mix-control-row {
  display: grid;
  grid-template-columns: 96px minmax(0, 1fr) 70px;
  align-items: center;
  gap: 16px;
  color: #f8fafc;
  font-size: 15px;
}

.mix-control-row span {
  color: rgba(191, 219, 254, 0.9);
  font-weight: 600;
}

.mix-control-row input[type='range'] {
  width: 100%;
  accent-color: var(--karaoke-primary);
}

.mix-control-row strong {
  justify-self: end;
  color: #f8fafc;
  font-size: 14px;
}

.mix-render-status {
  display: inline-flex;
  align-items: center;
  gap: 10px;
  padding: 12px 14px;
  border-radius: 18px;
  background: rgba(37, 99, 235, 0.12);
  border: 1px solid rgba(96, 165, 250, 0.12);
  color: rgba(219, 234, 254, 0.88);
  font-size: 14px;
}

.mix-render-status.rendering {
  background: rgba(14, 165, 233, 0.14);
}

.mix-render-status.error {
  background: rgba(239, 68, 68, 0.12);
  color: rgba(254, 226, 226, 0.92);
}

.mix-console-bar {
  width: min(
    980px,
    calc(100vw - 28px - var(--safe-area-left) - var(--safe-area-right))
  );
}

.karaoke-console-bar {
  position: fixed;
  left: 50%;
  bottom: calc(18px + var(--safe-area-bottom));
  transform: translateX(-50%);
  width: min(
    1120px,
    calc(100vw - 28px - var(--safe-area-left) - var(--safe-area-right))
  );
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  padding: 14px 18px;
  border-radius: 22px;
  background: rgba(16, 21, 31, 0.94);
  border: 1px solid rgba(96, 165, 250, 0.14);
  box-shadow: 0 18px 50px rgba(2, 6, 23, 0.38);
  backdrop-filter: blur(18px);
  z-index: 20;
}

.console-left,
.console-right {
  display: flex;
  align-items: center;
  gap: 12px;
}

.console-right {
  justify-content: flex-end;
  flex-wrap: wrap;
}

.console-main-btn,
.console-pill-btn {
  border: none;
  cursor: pointer;
  transition: all 0.2s ease;
}

.console-main-btn {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  min-width: 108px;
  justify-content: center;
  min-height: 46px;
  padding: 12px 18px;
  border-radius: 999px;
  background: linear-gradient(
    135deg,
    var(--karaoke-primary-strong),
    var(--karaoke-primary-deep)
  );
  color: white;
  font-weight: 700;
  box-shadow: 0 12px 30px rgba(37, 99, 235, 0.28);
}

.console-pill-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-height: 44px;
  padding: 10px 16px;
  border-radius: 999px;
  border: 1px solid rgba(96, 165, 250, 0.12);
  background: rgba(37, 99, 235, 0.1);
  color: var(--text-primary);
  font-weight: 600;
}

.console-pill-btn.ghost {
  background: rgba(30, 41, 59, 0.72);
}

.console-pill-btn.danger {
  background: rgba(37, 99, 235, 0.18);
  color: var(--karaoke-primary-text);
}

.console-pill-btn:disabled,
.console-main-btn:disabled {
  opacity: 0.45;
  cursor: not-allowed;
}

.console-time-group {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  color: rgba(226, 232, 240, 0.76);
  font-size: 15px;
  font-weight: 600;
}

.time-separator {
  color: rgba(148, 163, 184, 0.72);
}

.tone-console-control {
  position: relative;
}

.tone-panel {
  position: absolute;
  bottom: calc(100% + 12px);
  right: 0;
  min-width: 248px;
  padding: 14px 14px 12px;
  border-radius: 14px;
  background: rgba(10, 18, 34, 0.98);
  border: 1px solid rgba(96, 165, 250, 0.14);
  box-shadow: 0 18px 34px rgba(0, 0, 0, 0.42);
}

.tone-row {
  display: grid;
  grid-template-columns: 42px 1fr;
  align-items: center;
  gap: 12px;
  margin-bottom: 12px;
  color: #f8fafc;
  font-size: 14px;
}

.tone-row input[type='range'] {
  width: 100%;
  accent-color: var(--karaoke-primary);
}

.tone-stepper-row {
  margin-bottom: 10px;
}

.tone-stepper {
  display: inline-flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 5px 8px;
  border-radius: 10px;
  background: rgba(255, 255, 255, 0.04);
}

.tone-stepper button {
  width: 26px;
  height: 26px;
  border: none;
  border-radius: 8px;
  background: rgba(37, 99, 235, 0.2);
  color: var(--karaoke-primary-text);
  cursor: pointer;
}

.tone-stepper strong {
  min-width: 24px;
  text-align: center;
}

.tone-check {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  color: #f8fafc;
  font-size: 14px;
}

.tone-check input {
  accent-color: var(--karaoke-primary);
}

.tone-panel-enter-active,
.tone-panel-leave-active {
  transition: all 0.18s ease;
}

.tone-panel-enter-from,
.tone-panel-leave-to {
  transform: translateY(10px);
  opacity: 0;
}

.karaoke-preparing-overlay {
  position: fixed;
  inset: 0;
  z-index: 18;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 24px;
  background: rgba(0, 0, 0, 0.56);
  backdrop-filter: blur(6px);
  pointer-events: auto;
}

.leave-confirm-overlay {
  z-index: 22;
  background: rgba(0, 0, 0, 0.62);
}

.leave-confirm-card {
  width: min(420px, calc(100vw - 40px));
  padding: 28px 26px 24px;
  border-radius: 24px;
  background: rgba(14, 18, 28, 0.97);
  border: 1px solid rgba(255, 255, 255, 0.08);
  box-shadow: 0 24px 64px rgba(0, 0, 0, 0.44);
  display: flex;
  flex-direction: column;
  gap: 16px;
  text-align: center;
}

.leave-confirm-card h3 {
  margin: 0;
  color: white;
  font-size: 24px;
}

.leave-confirm-card p {
  margin: 0;
  color: rgba(226, 232, 240, 0.78);
  line-height: 1.75;
  font-size: 14px;
}

.leave-confirm-actions {
  display: flex;
  gap: 12px;
  justify-content: center;
}

.karaoke-preparing-card {
  width: min(420px, calc(100vw - 40px));
  padding: 30px 28px 26px;
  border-radius: 28px;
  background: rgba(14, 18, 28, 0.94);
  border: 1px solid rgba(255, 255, 255, 0.08);
  box-shadow: 0 24px 64px rgba(0, 0, 0, 0.42);
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 18px;
  text-align: center;
}

.karaoke-preparing-ring {
  --prepare-progress: 1%;
  width: 138px;
  height: 138px;
  padding: 10px;
  border-radius: 50%;
  background: conic-gradient(
    #1d4ed8 0,
    #0ea5e9 calc(var(--prepare-progress) * 0.45),
    #7dd3fc var(--prepare-progress),
    rgba(255, 255, 255, 0.08) 0
  );
  display: flex;
  align-items: center;
  justify-content: center;
  box-shadow: 0 0 0 1px rgba(255, 255, 255, 0.04);
}

.karaoke-preparing-ring-core {
  width: 100%;
  height: 100%;
  border-radius: 50%;
  background: rgba(10, 14, 21, 0.98);
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 4px;
  color: white;
}

.karaoke-preparing-ring-core strong {
  font-size: 28px;
  line-height: 1;
}

.karaoke-preparing-ring-core span {
  font-size: 12px;
  color: rgba(226, 232, 240, 0.68);
  letter-spacing: 0.08em;
}

.karaoke-preparing-card h3 {
  margin: 0;
  font-size: 24px;
  color: white;
}

.karaoke-preparing-card p {
  margin: 0;
  color: rgba(226, 232, 240, 0.78);
  line-height: 1.7;
  font-size: 14px;
}

.prepare-overlay-fade-enter-active,
.prepare-overlay-fade-leave-active {
  transition: opacity 0.2s ease;
}

.prepare-overlay-fade-enter-from,
.prepare-overlay-fade-leave-to {
  opacity: 0;
}

.karaoke-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 18px;
  margin-bottom: 24px;
}

.karaoke-title-group {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 6px;
  text-align: center;
  flex: 1;
}

.karaoke-badge {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  padding: 10px 16px;
  border-radius: 999px;
  background: rgba(249, 115, 22, 0.14);
  border: 1px solid rgba(249, 115, 22, 0.25);
  color: #fdba74;
  font-size: 14px;
  font-weight: 700;
  letter-spacing: 0.08em;
  text-transform: uppercase;
}

.karaoke-subtitle {
  color: rgba(226, 232, 240, 0.68);
  font-size: 14px;
}

.header-actions {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  flex: 1;
}

.nav-btn,
.primary-btn,
.mini-action {
  border: none;
  cursor: pointer;
  transition: all 0.22s ease;
}

.nav-btn {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  padding: 12px 16px;
  border-radius: 16px;
  background: rgba(15, 23, 42, 0.82);
  color: var(--text-primary);
  border: 1px solid rgba(148, 163, 184, 0.18);
  box-shadow: 0 10px 28px rgba(2, 6, 23, 0.24);
}

.nav-btn.ghost {
  background: rgba(14, 165, 233, 0.12);
  color: #7dd3fc;
}

.nav-btn:hover:not(:disabled),
.primary-btn:hover,
.mini-action:hover {
  transform: translateY(-2px);
}

.nav-btn:disabled {
  opacity: 0.45;
  cursor: not-allowed;
}

.engine-message {
  display: flex;
  align-items: center;
  gap: 10px;
  margin-bottom: 18px;
  padding: 14px 16px;
  border-radius: 18px;
  background: rgba(14, 165, 233, 0.12);
  border: 1px solid rgba(56, 189, 248, 0.22);
  color: #bae6fd;
}

.engine-message.warning {
  background: rgba(249, 115, 22, 0.1);
  border-color: rgba(249, 115, 22, 0.2);
  color: #fed7aa;
}

.karaoke-topbar {
  display: block;
  margin-bottom: 24px;
}

.mic-stage-bar {
  margin-bottom: 24px;
}

.topbar-card {
  padding: 18px 20px;
  border-radius: 24px;
  background: rgba(8, 15, 27, 0.82);
  border: 1px solid rgba(148, 163, 184, 0.12);
  box-shadow: 0 24px 60px rgba(2, 6, 23, 0.28);
  backdrop-filter: blur(20px);
}

.topbar-header {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 14px;
}

.topbar-header h3 {
  margin: 0;
  color: white;
  font-size: 20px;
}

.topbar-mode-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 12px;
}

.topbar-mode-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  padding: 14px 12px;
  border-radius: 18px;
  border: 1px solid rgba(148, 163, 184, 0.14);
  background: rgba(255, 255, 255, 0.04);
  color: var(--text-primary);
  font-size: 14px;
  font-weight: 700;
}

.topbar-mode-btn.active {
  border-color: rgba(56, 189, 248, 0.42);
  background: linear-gradient(
    135deg,
    rgba(14, 165, 233, 0.18),
    rgba(249, 115, 22, 0.16)
  );
  box-shadow: inset 0 0 0 1px rgba(125, 211, 252, 0.16);
  color: white;
}

.topbar-mode-btn:disabled,
.mini-action:disabled,
.primary-btn:disabled,
.transport-btn:disabled,
.monitor-mode-btn:disabled {
  opacity: 0.5;
  cursor: not-allowed;
  transform: none;
}

.topbar-summary {
  margin: 0;
  color: rgba(226, 232, 240, 0.78);
  font-size: 13px;
  line-height: 1.7;
}

.karaoke-layout {
  display: grid;
  grid-template-columns: minmax(320px, 440px) minmax(0, 1fr);
  gap: 24px;
  align-items: start;
}

.stage-panel,
.lyrics-panel,
.track-card,
.control-card {
  background: rgba(8, 15, 27, 0.78);
  border: 1px solid rgba(148, 163, 184, 0.12);
  box-shadow: 0 24px 60px rgba(2, 6, 23, 0.32);
  backdrop-filter: blur(20px);
}

.stage-panel {
  display: flex;
  flex-direction: column;
  gap: 24px;
  background: transparent;
  border: none;
  box-shadow: none;
  backdrop-filter: none;
}

.track-card,
.control-card,
.lyrics-panel {
  border-radius: 28px;
}

.track-card {
  padding: 28px;
}

.cover-frame {
  width: 100%;
  aspect-ratio: 1 / 1;
  border-radius: 24px;
  overflow: hidden;
  background: linear-gradient(
    135deg,
    rgba(14, 165, 233, 0.35),
    rgba(249, 115, 22, 0.18)
  );
  display: flex;
  align-items: center;
  justify-content: center;
  margin-bottom: 22px;
  box-shadow: inset 0 0 0 1px rgba(255, 255, 255, 0.06);
}

.cover-frame img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.cover-frame.spinning img {
  animation: stageSpin 14s linear infinite;
}

@keyframes stageSpin {
  from {
    transform: rotate(0deg) scale(1.03);
  }
  to {
    transform: rotate(360deg) scale(1.03);
  }
}

.fallback-cover {
  color: white;
}

.track-copy {
  margin-bottom: 20px;
}

.track-kicker,
.panel-kicker {
  color: rgba(148, 163, 184, 0.76);
  font-size: 12px;
  letter-spacing: 0.14em;
  text-transform: uppercase;
  margin-bottom: 10px;
}

.track-name {
  margin: 0;
  font-size: 30px;
  font-weight: 800;
  line-height: 1.08;
  color: white;
}

.track-artist {
  margin: 10px 0 0;
  font-size: 15px;
  color: rgba(226, 232, 240, 0.74);
}

.transport-card {
  display: flex;
  justify-content: center;
  gap: 14px;
  margin-bottom: 18px;
}

.transport-btn {
  width: 54px;
  height: 54px;
  border-radius: 18px;
  border: 1px solid rgba(148, 163, 184, 0.16);
  background: rgba(255, 255, 255, 0.04);
  color: var(--text-primary);
  display: inline-flex;
  align-items: center;
  justify-content: center;
}

.transport-btn.play {
  width: 66px;
  height: 66px;
  background: linear-gradient(135deg, #0ea5e9, #f97316);
  border: none;
  box-shadow: 0 16px 36px rgba(14, 165, 233, 0.28);
}

.time-strip {
  display: grid;
  grid-template-columns: auto 1fr auto;
  align-items: center;
  gap: 12px;
  font-size: 13px;
  color: rgba(226, 232, 240, 0.66);
}

.time-progress {
  height: 8px;
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.08);
  overflow: hidden;
}

.time-progress-fill {
  height: 100%;
  border-radius: inherit;
  background: linear-gradient(90deg, #22d3ee, #fb923c);
}

.control-card {
  padding: 24px;
}

.card-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 18px;
}

.card-header h3,
.lyrics-panel-header h3 {
  margin: 0 0 6px;
  color: white;
  font-size: 24px;
}

.card-header p {
  margin: 0;
  color: rgba(226, 232, 240, 0.66);
  font-size: 14px;
}

.stem-status-badge {
  flex-shrink: 0;
  padding: 8px 12px;
  border-radius: 999px;
  border: 1px solid rgba(148, 163, 184, 0.16);
  background: rgba(255, 255, 255, 0.05);
  color: rgba(226, 232, 240, 0.78);
  font-size: 12px;
  font-weight: 700;
}

.stem-status-badge.waiting,
.stem-status-badge.processing {
  color: #7dd3fc;
  border-color: rgba(56, 189, 248, 0.28);
  background: rgba(14, 165, 233, 0.12);
}

.stem-status-badge.completed {
  color: #86efac;
  border-color: rgba(74, 222, 128, 0.28);
  background: rgba(34, 197, 94, 0.12);
}

.stem-status-badge.failed {
  color: #fdba74;
  border-color: rgba(249, 115, 22, 0.28);
  background: rgba(249, 115, 22, 0.12);
}

.stem-provider,
.stem-error {
  margin: 0;
  font-size: 13px;
  line-height: 1.7;
}

.stem-provider {
  margin-top: 10px;
  color: rgba(148, 163, 184, 0.8);
}

.stem-error {
  margin-top: 10px;
  color: #fdba74;
}

.stem-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
  margin-top: 14px;
}

.stem-generate-btn {
  min-width: 168px;
}

.mode-tile {
  display: grid;
  grid-template-columns: auto 1fr;
  gap: 14px;
  align-items: center;
  width: 100%;
  padding: 16px;
  border-radius: 20px;
  border: 1px solid rgba(148, 163, 184, 0.14);
  background: rgba(255, 255, 255, 0.04);
  color: var(--text-primary);
  text-align: left;
}

.mode-tile.active {
  border-color: rgba(56, 189, 248, 0.4);
  background: linear-gradient(
    135deg,
    rgba(14, 165, 233, 0.18),
    rgba(249, 115, 22, 0.16)
  );
  box-shadow: inset 0 0 0 1px rgba(125, 211, 252, 0.16);
}

.mode-icon {
  width: 46px;
  height: 46px;
  border-radius: 16px;
  display: flex;
  align-items: center;
  justify-content: center;
  background: rgba(255, 255, 255, 0.06);
  color: #7dd3fc;
}

.mode-meta {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.mode-meta strong {
  font-size: 15px;
}

.mode-meta span {
  font-size: 13px;
  color: rgba(226, 232, 240, 0.66);
  line-height: 1.5;
}

.slider-list {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.slider-item {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.slider-copy {
  display: flex;
  align-items: center;
  justify-content: space-between;
  color: var(--text-secondary);
  font-size: 14px;
}

.slider-copy strong {
  color: white;
  font-size: 13px;
}

.slider-item input[type='range'] {
  width: 100%;
  accent-color: #38bdf8;
}

.stage-tip {
  display: flex;
  gap: 10px;
  align-items: flex-start;
  margin-top: 20px;
  padding: 14px 16px;
  border-radius: 18px;
  background: rgba(255, 255, 255, 0.04);
  color: rgba(226, 232, 240, 0.76);
  font-size: 14px;
  line-height: 1.6;
}

.recorder-card {
  display: flex;
  flex-direction: column;
  gap: 18px;
}

.mic-stage-card {
  padding: 24px;
}

.mic-stage-layout {
  display: grid;
  grid-template-columns: minmax(0, 1.1fr) minmax(320px, 0.9fr);
  gap: 16px 18px;
  align-items: start;
}

.mic-stage-layout .recording-note {
  grid-column: 1 / -1;
}

.mic-stage-layout .monitor-grid,
.mic-stage-layout .recorder-sliders {
  grid-column: 1 / -1;
}

.mic-power-card {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  padding: 18px;
  border-radius: 22px;
  border: 1px solid rgba(56, 189, 248, 0.16);
  background: linear-gradient(
    135deg,
    rgba(14, 165, 233, 0.12),
    rgba(249, 115, 22, 0.08)
  );
}

.mic-power-copy {
  display: flex;
  flex-direction: column;
  gap: 8px;
  min-width: 0;
}

.mic-power-copy strong {
  color: white;
  font-size: 20px;
}

.mic-power-copy p {
  margin: 0;
  color: rgba(226, 232, 240, 0.74);
  line-height: 1.6;
  font-size: 14px;
}

.mic-power-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
}

.record-status-badge {
  flex-shrink: 0;
  padding: 8px 12px;
  border-radius: 999px;
  border: 1px solid rgba(148, 163, 184, 0.16);
  background: rgba(255, 255, 255, 0.05);
  color: rgba(226, 232, 240, 0.78);
  font-size: 12px;
  font-weight: 700;
}

.record-status-badge.ready,
.record-status-badge.idle {
  color: #fef08a;
  border-color: rgba(250, 204, 21, 0.28);
  background: rgba(250, 204, 21, 0.1);
}

.record-status-badge.countdown,
.record-status-badge.recording {
  color: #7dd3fc;
  border-color: rgba(56, 189, 248, 0.28);
  background: rgba(14, 165, 233, 0.12);
}

.record-status-badge.paused {
  color: #fdba74;
  border-color: rgba(249, 115, 22, 0.28);
  background: rgba(249, 115, 22, 0.12);
}

.record-status-badge.exporting {
  color: #86efac;
  border-color: rgba(74, 222, 128, 0.28);
  background: rgba(34, 197, 94, 0.12);
}

.recording-note,
.record-cue-card,
.take-card {
  border-radius: 22px;
  border: 1px solid rgba(148, 163, 184, 0.12);
  background: rgba(255, 255, 255, 0.04);
}

.recording-note {
  display: flex;
  align-items: flex-start;
  gap: 10px;
  padding: 14px 16px;
  color: rgba(226, 232, 240, 0.82);
  line-height: 1.6;
}

.recording-note.warning {
  color: #fed7aa;
  background: rgba(249, 115, 22, 0.08);
  border-color: rgba(249, 115, 22, 0.18);
}

.record-cue-card {
  display: flex;
  flex-direction: column;
  gap: 14px;
  padding: 18px;
}

.record-cue-copy strong,
.take-copy strong {
  display: block;
  color: white;
  font-size: 18px;
  margin-bottom: 8px;
}

.record-cue-copy p,
.take-copy p {
  margin: 0;
  color: rgba(226, 232, 240, 0.72);
  line-height: 1.6;
  font-size: 14px;
}

.record-cue-actions,
.record-actions,
.take-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
}

.monitor-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 12px;
}

.monitor-mode-btn {
  display: flex;
  align-items: flex-start;
  gap: 10px;
  padding: 14px;
  border-radius: 20px;
  border: 1px solid rgba(148, 163, 184, 0.14);
  background: rgba(255, 255, 255, 0.04);
  color: var(--text-primary);
  text-align: left;
}

.monitor-mode-btn.active {
  border-color: rgba(56, 189, 248, 0.36);
  background: linear-gradient(
    135deg,
    rgba(14, 165, 233, 0.16),
    rgba(249, 115, 22, 0.14)
  );
  box-shadow: inset 0 0 0 1px rgba(125, 211, 252, 0.12);
  color: white;
}

.monitor-mode-copy {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.monitor-mode-copy strong {
  font-size: 14px;
}

.monitor-mode-copy span {
  color: rgba(226, 232, 240, 0.66);
  font-size: 12px;
  line-height: 1.5;
}

.recorder-sliders {
  gap: 14px;
}

.record-countdown {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 6px;
  min-height: 110px;
  border-radius: 24px;
  background: radial-gradient(
    circle at top,
    rgba(14, 165, 233, 0.18),
    rgba(255, 255, 255, 0.02)
  );
  border: 1px solid rgba(56, 189, 248, 0.16);
  color: white;
}

.record-countdown span {
  font-size: 52px;
  font-weight: 800;
  line-height: 1;
}

.record-countdown p {
  margin: 0;
  color: rgba(226, 232, 240, 0.72);
  letter-spacing: 0.12em;
  text-transform: uppercase;
}

.take-card {
  display: flex;
  flex-direction: column;
  gap: 14px;
  padding: 18px;
}

.take-preview {
  width: 100%;
}

.lyrics-panel {
  display: flex;
  flex-direction: column;
  height: min(74vh, 920px);
  min-height: 620px;
  padding: 24px;
  overflow: hidden;
}

.lyrics-panel-header {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 16px;
  margin-bottom: 18px;
}

.mini-action,
.primary-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
}

.mini-action {
  padding: 12px 14px;
  border-radius: 16px;
  background: rgba(255, 255, 255, 0.05);
  color: var(--text-primary);
}

.mini-action.danger-ghost {
  background: rgba(248, 113, 113, 0.08);
  color: #fecaca;
}

.primary-btn {
  padding: 14px 18px;
  border-radius: 18px;
  background: linear-gradient(135deg, #0ea5e9, #60a5fa);
  color: white;
  box-shadow: 0 16px 36px rgba(14, 165, 233, 0.26);
}

.lyrics-state {
  flex: 1;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 20px;
  color: rgba(226, 232, 240, 0.7);
  text-align: center;
}

.lyrics-state.empty {
  border: 1px dashed rgba(148, 163, 184, 0.18);
  border-radius: 24px;
  background: rgba(255, 255, 255, 0.02);
}

.spinner {
  width: 52px;
  height: 52px;
  border-radius: 50%;
  border: 4px solid rgba(255, 255, 255, 0.08);
  border-top-color: #38bdf8;
  animation: spin 0.9s linear infinite;
}

@keyframes spin {
  from {
    transform: rotate(0deg);
  }
  to {
    transform: rotate(360deg);
  }
}

.lyrics-scroll {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  overscroll-behavior: contain;
  -webkit-overflow-scrolling: touch;
  touch-action: pan-y;
  padding: clamp(32px, 10vh, 96px) 6px clamp(120px, 24vh, 220px) 0;
  scrollbar-width: none;
  -ms-overflow-style: none;
}

.lyrics-scroll::-webkit-scrollbar {
  display: none;
  width: 0;
  height: 0;
}

.lyrics-line {
  color: rgba(226, 232, 240, 0.56);
  cursor: pointer;
  border: 1px solid transparent;
}

.lyrics-line:hover {
  background: rgba(255, 255, 255, 0.03);
  color: rgba(226, 232, 240, 0.82);
}

.lyrics-line.active {
  background: linear-gradient(
    135deg,
    rgba(56, 189, 248, 0.18),
    rgba(37, 99, 235, 0.12)
  );
  border-color: rgba(96, 165, 250, 0.22);
  color: white;
  transform: none;
}

.lyrics-line.armed {
  border-color: rgba(96, 165, 250, 0.24);
  box-shadow: inset 0 0 0 1px rgba(96, 165, 250, 0.12);
}

.line-index {
  color: rgba(148, 163, 184, 0.62);
  font-size: 12px;
  font-weight: 700;
  padding-top: 3px;
}

.line-text {
  font-size: clamp(19px, 1.7vw, 28px);
  line-height: 1.55;
  font-weight: 600;
  word-break: break-word;
}

.line-text-wrap {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.karaoke-empty-state {
  min-height: calc(var(--app-viewport-height) - 220px);
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 18px;
  color: rgba(226, 232, 240, 0.72);
  text-align: center;
}

.karaoke-empty-state h2 {
  margin: 0;
  color: white;
}

.karaoke-empty-state p {
  margin: 0;
  font-size: 15px;
}

@media (max-width: 1100px) {
  .mix-stage {
    grid-template-columns: 1fr;
  }

  .karaoke-console-bar {
    width: calc(100vw - 24px - var(--safe-area-left) - var(--safe-area-right));
  }
}

@media (max-width: 768px) {
  .karaoke-page {
    padding: calc(14px + var(--safe-area-top))
      calc(14px + var(--safe-area-right))
      calc(190px + var(--safe-area-bottom))
      calc(14px + var(--safe-area-left));
  }

  .karaoke-backdrop {
    opacity: 0.78;
  }

  .backdrop-orb {
    filter: blur(64px);
    opacity: 0.34;
  }

  .backdrop-grid {
    opacity: 0.22;
  }

  .karaoke-back-btn {
    top: calc(var(--safe-area-top) + 12px);
    left: calc(var(--safe-area-left) + 12px);
    padding: 9px 12px;
    backdrop-filter: blur(10px);
  }

  .karaoke-preparing-overlay {
    padding: 18px;
  }

  .leave-confirm-card {
    width: min(340px, calc(100vw - 24px));
    padding: 24px 18px 20px;
  }

  .leave-confirm-actions {
    flex-direction: column;
  }

  .karaoke-preparing-card {
    width: min(360px, calc(100vw - 24px));
    padding: 24px 20px 22px;
    border-radius: 24px;
  }

  .karaoke-preparing-ring {
    width: 124px;
    height: 124px;
  }

  .lyrics-stage {
    min-height: calc(var(--app-viewport-height) - 142px);
  }

  .stage-lyrics-scroll {
    min-height: calc(var(--app-viewport-height) - 142px);
    max-height: calc(var(--app-viewport-height) - 142px);
    padding-top: 22px;
  }

  .stage-line {
    padding: 18px 10px;
  }

  .stage-line .line-text {
    font-size: clamp(17px, 5vw, 26px);
  }

  .karaoke-pitch-dock {
    bottom: calc(204px + var(--safe-area-bottom));
    width: calc(100vw - 18px - var(--safe-area-left) - var(--safe-area-right));
  }

  .mix-stage {
    min-height: auto;
    padding: 70px 0 calc(162px + var(--safe-area-bottom));
    gap: 16px;
  }

  .mix-preview-panel,
  .mix-control-panel {
    padding: 18px;
    border-radius: 24px;
  }

  .mix-control-row {
    grid-template-columns: 1fr;
    gap: 8px;
  }

  .mix-control-row strong {
    justify-self: start;
  }

  .karaoke-console-bar {
    bottom: calc(12px + var(--safe-area-bottom));
    width: calc(100vw - 20px - var(--safe-area-left) - var(--safe-area-right));
    padding: 14px;
    border-radius: 22px;
    flex-direction: column;
    align-items: stretch;
    backdrop-filter: blur(10px);
    box-shadow: 0 14px 32px rgba(2, 6, 23, 0.34);
  }

  .mix-preview-panel,
  .mix-control-panel,
  .topbar-card,
  .track-card,
  .control-card,
  .lyrics-panel {
    backdrop-filter: blur(10px);
    box-shadow: 0 16px 40px rgba(2, 6, 23, 0.28);
  }

  .console-left,
  .console-right {
    justify-content: space-between;
    flex-wrap: wrap;
  }

  .console-time-group {
    justify-content: center;
  }

  .console-main-btn,
  .console-pill-btn {
    flex: 1 1 auto;
  }

  .tone-panel {
    right: 0;
    left: auto;
    min-width: min(260px, calc(100vw - 40px));
  }
}
</style>
