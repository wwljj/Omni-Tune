# OmniTune 改动记录

## 2026-12-22 移动端音频诊断 + 后台播放声明

目标：定位 iPhone 上「改播放速度后 5–8 秒才出声」和「切后台偶尔停止播放」。这一版只加观测和开关，不改播放架构。

### 新增
- `src/utils/audioDiagnostics.js`：内存中的音频诊断日志（最多 600 条），记录：
  - `<audio>` 事件：loadstart / loadedmetadata / loadeddata / canplay / canplaythrough / play / playing / pause / waiting / stalled / seeking / seeked / ratechange / ended / error / suspend / abort / emptied
  - `HTMLMediaElement.play()` / `pause()` 调用及 play() 的 resolved / rejected
  - `playbackRate` 每次赋值（`rate-> from=... to=... paused=... t=...`）
  - 页面 visibilitychange、pageshow/pagehide/focus/blur/online/offline
  - `formatDiagSummary()` 生成「头部摘要 + 关键耗时 + 时间线」，关键耗时如：
    - `rate-> 1->1.5 at +12.34s, waiting +0.05s, playing +5.20s`
    - `play() at +12.30s, play() resolved +0.10s, playing +5.20s`
    - `visibility hidden at +20.00s, next pause +0.02s`
  - `ensurePlaybackAudioSession()`：支持时设置 `navigator.audioSession.type = 'playback'`（iOS Safari 16.4+ 声明为后台播放）
  - 全局入口 `window.__omniTuneDiag`（log / entries / format / summary / ensureAudioSession / clear）

### 修改
- `src/main.js`：启动时 `installAudioDiagnostics()`
- `src/stores/audio.js`：
  - `createAudioElement` 中 `attachAudioDiagnostics(audioElement)`
  - `playAudio`（autoPlay 时）与 `resumeAudio` 中、`audioElement.play()` 之前调用 `ensurePlaybackAudioSession()`
  - `setPlaybackRate` / `handlePlaybackFailure` / `resumeAudio(fromRecovery)` 加诊断日志点
- `src/components/PlayerBar.vue`：「功能设置（⋯）」面板新增两个按钮：
  - 「声明为后台播放」：手动触发 `audioSession.type = 'playback'`
  - 「复制音频诊断日志」：把 `formatDiagSummary()` 复制到剪贴板

### 关闭开关（用于 A/B 对比）
- URL 加 `?audioSession=0`，或 `localStorage.setItem('omnitune_disable_audio_session', '1')`

## 验证
- `node ./scripts/check-encoding.js` 通过
- `vite build` 通过
