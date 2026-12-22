<template>
  <Teleport to="body">
    <div class="modal-overlay"
         @click="emit('close')">
      <div class="modal-container"
           @click.stop>
        <div class="modal-header">
          <div class="modal-title-group">
            <h3>导入 LRC 歌词</h3>
            <p class="modal-subtitle">{{ trackTitle || '当前歌曲' }}</p>
          </div>
          <button class="close-btn"
                  @click="emit('close')"
                  title="关闭">
            <Icon icon="mdi:close"
                  width="20"
                  height="20" />
          </button>
        </div>

        <div class="modal-body">
          <div class="helper-row">
            <button class="secondary-btn"
                    @click="triggerLrcImport">
              导入 LRC 文件
            </button>
            <button class="secondary-btn"
                    @click="applyOrganizedLrc">
              智能整理歌词
            </button>
            <button v-if="hasExistingLyrics"
                    class="secondary-btn"
                    @click="fillLrcFromExistingLyrics">
              载入当前歌词
            </button>
            <input ref="lrcInputRef"
                   type="file"
                   accept=".lrc,.txt,text/plain"
                   class="hidden-input"
                   @change="handleLrcFileChange" />
          </div>

          <p class="mode-hint">
            支持直接粘贴带时间标签的 LRC 内容，或导入 `.lrc/.txt` 文件。保存后会自动缓存，同名歌曲下次可直接复用。智能整理会自动清理空行、重复句和头尾说明。
          </p>

          <textarea v-model="lrcText"
                    class="lyrics-textarea"
                    placeholder="[00:12.34]第一句歌词&#10;[00:16.80]第二句歌词" />
        </div>

        <div class="modal-footer">
          <button class="footer-btn secondary"
                  @click="emit('close')">
            取消
          </button>
          <button class="footer-btn primary"
                  @click="handleSave">
            保存歌词
          </button>
        </div>
      </div>
    </div>
  </Teleport>
</template>

<script setup>
import { computed, ref, Teleport } from 'vue'
import { Icon } from '@iconify/vue'
import { convertTraditionalText } from '../utils/chineseText'
import {
  buildSyncedLyricsContent as buildLrcFromLines,
  normalizeLyricsLines,
  organizeImportedLrcText,
  parseSyncedLyricsContent,
} from '../utils/lyrics'
import { toastError, toastInfo, toastSuccess } from '../utils/toast'

const props = defineProps({
  trackTitle: {
    type: String,
    default: '',
  },
  existingLyrics: {
    type: Array,
    default: () => [],
  },
})

const emit = defineEmits(['close', 'save'])

const lrcInputRef = ref(null)
const lrcText = ref('')

const normalizedExistingLyrics = computed(() =>
  normalizeLyricsLines(props.existingLyrics)
)
const hasExistingLyrics = computed(() => normalizedExistingLyrics.value.length > 0)

const fillLrcFromExistingLyrics = () => {
  lrcText.value = buildLrcFromLines(normalizedExistingLyrics.value)
}

const buildOrganizeSummary = (stats = {}, defaultLabel = '已智能整理歌词') => {
  const details = []

  if (stats.outputLineCount > 0) {
    details.push(`保留 ${stats.outputLineCount} 行`)
  }

  if (stats.mergedWrappedCount > 0) {
    details.push(`合并 ${stats.mergedWrappedCount} 行`)
  }

  if (stats.removedDuplicateCount > 0) {
    details.push(`去重 ${stats.removedDuplicateCount} 行`)
  }

  if (stats.removedLineCount > 0) {
    details.push(`清理 ${stats.removedLineCount} 行`)
  }

  if (details.length === 0) {
    return defaultLabel
  }

  return `${defaultLabel}：${details.join('，')}`
}

const applyOrganizedLrc = ({ showToast = true, imported = false } = {}) => {
  const sourceText = String(lrcText.value || '').trim()

  if (!sourceText) {
    if (showToast) {
      toastInfo('请先输入或导入 LRC 歌词')
    }
    return {
      text: '',
      lines: [],
      hasTimingTags: false,
      stats: {
        changed: false,
      },
    }
  }

  const result = organizeImportedLrcText(sourceText)
  lrcText.value = result.text

  if (!showToast) {
    return result
  }

  if (!result.hasTimingTags) {
    toastInfo('已整理歌词，但未检测到时间标签，请导入带时间标签的 LRC 内容')
    return result
  }

  if (!result.stats.changed) {
    toastInfo(imported ? 'LRC 已导入，可直接保存' : '歌词已经很整齐了，无需额外整理')
    return result
  }

  const summary = buildOrganizeSummary(
    result.stats,
    imported ? 'LRC 已导入并智能整理' : '已智能整理歌词'
  )
  toastSuccess(summary)
  return result
}

const triggerLrcImport = () => {
  lrcInputRef.value?.click()
}

const handleLrcFileChange = async (event) => {
  const file = event.target?.files?.[0]
  event.target.value = ''

  if (!file) {
    return
  }

  try {
    lrcText.value = await file.text()
    applyOrganizedLrc({ imported: true })
  } catch {
    toastError('读取歌词文件失败，请重试')
  }
}

const buildManualLyricsPayload = (lines = []) =>
  normalizeLyricsLines(
    lines.map((line) => ({
      ...line,
      text: convertTraditionalText(line.text || ''),
    }))
  )

const handleSave = () => {
  const rawLrcText = String(lrcText.value || '').trim()

  if (!rawLrcText) {
    toastInfo('请先输入或导入 LRC 歌词')
    return
  }

  const organizedResult = applyOrganizedLrc({ showToast: false })

  if (!organizedResult.hasTimingTags) {
    toastInfo('未检测到时间标签，请导入带时间标签的 LRC 歌词')
    return
  }

  const parsedLyrics = buildManualLyricsPayload(
    organizedResult.lines.length > 0
      ? organizedResult.lines
      : parseSyncedLyricsContent(rawLrcText)
  )

  if (parsedLyrics.length === 0) {
    toastInfo('未检测到可用歌词，请检查 LRC 内容后重试')
    return
  }

  emit('save', {
    title: props.trackTitle,
    parsedLyrics,
  })
}

if (hasExistingLyrics.value) {
  fillLrcFromExistingLyrics()
}
</script>

<style scoped>
.modal-overlay {
  position: fixed;
  inset: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 20px;
  background: rgba(2, 6, 23, 0.76);
  backdrop-filter: blur(10px);
  z-index: 1000000;
}

.modal-container {
  width: min(920px, 100%);
  max-height: min(88vh, 900px);
  display: flex;
  flex-direction: column;
  background: rgba(15, 23, 42, 0.96);
  border: 1px solid rgba(255, 255, 255, 0.08);
  border-radius: 24px;
  box-shadow: 0 30px 80px rgba(0, 0, 0, 0.45);
  overflow: hidden;
}

.modal-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  padding: 20px 24px 16px;
  border-bottom: 1px solid rgba(255, 255, 255, 0.06);
}

.modal-title-group h3 {
  margin: 0;
  font-size: 20px;
  color: var(--text-primary);
}

.modal-subtitle {
  margin: 6px 0 0;
  color: var(--text-secondary);
  font-size: 13px;
}

.close-btn {
  width: 38px;
  height: 38px;
  display: flex;
  align-items: center;
  justify-content: center;
  border: none;
  border-radius: 12px;
  background: rgba(255, 255, 255, 0.06);
  color: var(--text-secondary);
  cursor: pointer;
  transition: all 0.2s ease;
}

.close-btn:hover {
  background: rgba(239, 68, 68, 0.18);
  color: #fff;
}

.modal-body {
  padding: 20px 24px 0;
  overflow-y: auto;
}

.helper-row {
  display: flex;
  align-items: center;
  gap: 12px;
  flex-wrap: wrap;
}

.secondary-btn,
.footer-btn {
  padding: 10px 16px;
  border: 1px solid rgba(255, 255, 255, 0.08);
  border-radius: 12px;
  background: rgba(255, 255, 255, 0.05);
  color: var(--text-primary);
  cursor: pointer;
  transition: all 0.2s ease;
}

.secondary-btn:hover,
.footer-btn.secondary:hover {
  background: rgba(255, 255, 255, 0.08);
}

.secondary-btn:disabled,
.footer-btn:disabled {
  opacity: 0.45;
  cursor: not-allowed;
}

.mode-hint {
  margin: 14px 0 0;
  color: var(--text-muted);
  line-height: 1.6;
  font-size: 13px;
}

.lyrics-textarea {
  width: 100%;
  min-height: 320px;
  margin-top: 16px;
  padding: 16px 18px;
  border: 1px solid rgba(255, 255, 255, 0.08);
  border-radius: 18px;
  background: rgba(2, 6, 23, 0.5);
  color: var(--text-primary);
  font-size: 14px;
  line-height: 1.75;
  resize: vertical;
  outline: none;
}

.lyrics-textarea:focus {
  border-color: rgba(14, 165, 233, 0.35);
  box-shadow: 0 0 0 3px rgba(14, 165, 233, 0.08);
}

.modal-footer {
  display: flex;
  justify-content: flex-end;
  gap: 12px;
  padding: 18px 24px 24px;
}

.footer-btn.primary {
  background: linear-gradient(135deg, var(--primary), #38bdf8);
  border-color: transparent;
  color: #fff;
}

.hidden-input {
  display: none;
}

@media (max-width: 768px) {
  .modal-overlay {
    padding: 0;
  }

  .modal-container {
    height: var(--app-viewport-height);
    max-height: var(--app-viewport-height);
    border-radius: 0;
  }

  .modal-header {
    padding-top: calc(16px + var(--safe-area-top));
  }

  .modal-body,
  .modal-footer {
    padding-left: 16px;
    padding-right: 16px;
  }

  .modal-body {
    padding-bottom: calc(20px + var(--safe-area-bottom));
  }

  .modal-footer {
    padding-bottom: calc(24px + var(--safe-area-bottom));
  }
}
</style>
