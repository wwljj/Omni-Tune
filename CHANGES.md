# OmniTune 改动记录

## 2026-12-23 移除通行密钥，改为邮箱 + 密码账号登录

背景：用户使用临时隧道（无固定 HTTPS 域名），WebAuthn 无法长期使用；按用户要求彻底移除 Passkey 体系，改为最简单的「邮箱 + 密码」自建账号，并把 B 站扫码设为默认推荐登录方式。

### 服务端

- 删除 Passkey 体系：`server/utils/passkeyStore.js`、`server/utils/pairingCodes.js`、`server/user-data/passkeys.json`、`tests/passkeyAuth.test.js`、`tests/pairingCode.test.js`。
- 新建 `server/utils/accountStore.js`：邮箱账号存储（`server/user-data/accounts.json`，env `OMNITUNE_ACCOUNT_STORE_FILE`）；密码用 `scrypt`（salt + 64 字节摘要，`timingSafeEqual` 校验）；校验邮箱格式、邮箱去重、密码 8–72 位；头像为渐变首字母 SVG。
- 重写 `server/routes/auth.js`：`GET /api/auth/me`、`POST /api/auth/logout`、`POST /api/auth/register`（注册并自动登录）、`POST /api/auth/login`（邮箱 + 密码）；不再有 Passkey/配对码路由。
- `server/utils/sessionState.js`：移除 `pendingPasskey` 字段与相关过滤，会话只保存 `bilibiliCookie` 与 `userInfo`；支持 `OMNITUNE_SESSION_STATE_FILE` 便于测试隔离。
- 移除依赖：`server/` 的 `@simplewebauthn/server`、根目录的 `@simplewebauthn/browser`。

### 前端

- `src/api/auth.js` 精简为 `getSession()` / `logout()` / `register({email,password,username})` / `login({email,password})`。
- 重写 `src/components/BilibiliLoginModal.vue`：默认 tab 为 **B 站扫码**（带「推荐」徽标），第二个 tab 为「邮箱密码」（邮箱 / 密码 / 昵称 + 登录 / 注册新账号）。
- `src/views/Settings.vue` 删除「设备配对」卡（配对码生成/倒计时/复制）与相关样式、逻辑；`src/utils/iconifyIcons.js` 删除不再使用的 `fingerprint`，新增 `account-outline`。

### 文档与测试

- 文档：`README.md` 功能概览「账号登录：B 站扫码登录（推荐）与邮箱 + 密码账号登录」，环境变量改为 `OMNITUNE_ACCOUNT_STORE_FILE`，新增「账号登录」小节，API 概览改为 `/api/auth/register|login|me|logout`；`.env.example` 删除 `PASSKEY_*` / `OMNITUNE_PAIRING_*` / `OMNITUNE_PASSKEY_STORE_FILE`，新增 `OMNITUNE_ACCOUNT_STORE_FILE`。
- 新建 `tests/accountAuth.test.js`（5 项）：账号存储校验（邮箱去重、密码长度、邮箱格式）、注册后自动登录 + `/me` + 退出、重复邮箱 400 / 密码错误 401 / 正确密码 200、密码过短 400。
- 恢复 `less` 开发依赖：上一轮清理误删，4 个组件（`DownloadList.vue`、`PlaybackToolbar.vue`、`PlayHistory.vue`、`SearchResults.vue`）使用 `<style lang="less">`，缺少时 `vite build` 会失败。

### 验证

- `npm run check`：132 tests pass（lint 0 error 0 warning）
- `npm run build`：通过
- 后端已重启并验证 `/api/auth/me`、注册/登录接口。

## 2026-12-23 收尾清理：移除诊断链路、死代码与废弃依赖

背景：iOS 播放问题已定位并修复（首播、倍速、后台播放均实测正常），收尾阶段按用户要求彻底清理诊断/日志类临时代码、未用依赖与资源。

### 移除

- **音频诊断链路**：删除 `src/utils/audioDiagnostics.js`（诊断日志、monkey-patch、`window.__omniTuneDiag`）、`src/utils/playbackAudioSession.js` 仅保留 iOS 后台播放必需的 `ensurePlaybackAudioSession()`；`src/main.js` 去掉 `installAudioDiagnostics()`；`src/stores/audio.js` 移除全部 `diagLog`/`attachAudioDiagnostics` 打点（使能逻辑不变）。
- **诊断上传接口**：删除 `server/routes/diagnostics.js`、`/api/diagnostics` 挂载与限流规则、`tests/diagnosticsRoute.test.js`、`server/temp/diagnostics/`。
- **设置页「音频调试」卡**：删除；「键盘快捷键」入口移到「关于」卡。
- **未用依赖**：`package.json` 移除 `@capacitor/android`、`@capacitor/cli`、`@capacitor/core`、`typescript`、`unplugin-auto-import`、`unplugin-icons`、`unplugin-vue-components`（仓库内无任何引用）；删除根目录 `android/` 原生工程、`auto-imports.d.ts`、`components.d.ts`、`.playwright-mcp/`（2.3G 测试产物）、`.codex`。
- **死代码**：`useAudioCacheBadge.refreshAudioCacheBadge`、`api.isIOSDesktopMode`、`dataPortability.applyBackupFromText`、`lyricOffset.LYRIC_OFFSET_BUTTON_STEP_MS`、`lyrics.hasTranslationLines`、`playbackCacheReadyStore.clearPlaybackCacheReadyStorage`、`syncData.clearScopedSyncStorage`/`removeScopedStorageItem`、`time.formatPlayCount`。
- **未用图标**：`iconifyIcons.js` 移除 `bug-outline`、`email-outline`、`account-key-outline`（85 个，全部被引用）。

### 环境与文档

- `server/.env` 还原为本地默认值（清除临时隧道域名）；`vite.config.js` `allowedHosts` 仅保留 `qq781732825.gicp.net` 与 `muse.jdyun.fun`。
- 新增根目录 `.env.example`（后端全部环境变量说明，含 Passkey / 配对码 / 播放缓存 / 限流 / 安全项）。
- `README.md`：功能概览加入通行密钥登录、环境变量章节指向 `.env.example` 并补全常用项、新增「通行密钥（Passkey）登录」说明、API 概览补 `/api/auth/*`。

### 验证

- `npm run check` 138 tests pass（lint 0 error 0 warning）→ `vite build` 通过（index-DtkXUSCi.js 160.93 kB gzip 54.82）。

## 2026-12-23 我的歌单列表 + 各面板工具栏/导航抽屉统一样式

背景：用户反馈歌单详情页重做后很舒服，希望把「我的歌单」列表页及其他列表面板（播放历史 / 下载列表 / 云端音乐 / 我的最爱 / 播放队列）和移动端「内容分类」抽屉的样式与结构也统一起来。

### 改动

- `src/components/PlaybackToolbar.vue`：重写为统一面板工具栏——第一行（播放全部 primary / 随机播放 / 排序 select），第二行次级 chip 插槽（`<slot />`）；props `modelValue/trackCount/sortOptions`，样式统一圆角、按钮高度与 480/768 断点。
- `src/style.css`：新增全局共享类 `.toolbar-btn`（含 `.primary`）、`.toolbar-chip`（含 `.active`）、`.panel-summary`——歌单详情与各列表面板共用，避免每个组件重复定义；768/480 断点统一缩小。
- `src/components/PlayHistory.vue` / `DownloadList.vue` / `CloudMusicPanel.vue` / `MyFavorites.vue` / `PlayQueue.vue`：把原先各自的 `.list-header`/`.top-actions`/`.btn`/`.toolbar-btn` 操作栏改为 `<PlaybackToolbar>` 插槽 + `.toolbar-chip` 按钮；批量操作（全选/删除/添加到歌单）从工具栏里拆出来放进独立的 `<transition name="fade"><div class="batch-actions">`；空态统一为 56–64px 图标 + 主提示 + 副提示；删除各自重复的按钮样式与 `PlaybackToolbar` 的重复实例（CloudMusicPanel 原有两处工具栏）。
- `src/components/PlaylistManager.vue`：我的歌单列表头部重做为「我的歌单 + 共 N 个」标题行 + 右侧「导入歌单」（chip）/「新建歌单」（primary）按钮；歌单卡片 56px 封面、14px 圆角、`--surface-1` 底色 + `--border-subtle` 边框，hover 改为 `--surface-2`，去掉 `backdrop-filter` 与 `transform: translateX(4px)`；删除废弃的 `.create-btn` 规则。
- `src/views/Home.vue`：移动端「内容分类」底部抽屉 `.nav-sheet` 圆角 22px、标题/间距调整，`.nav-sheet-item` min-height 48px、14px 圆角、`--border-subtle` 边框，hover/active 统一（active 用 primary 边框 + 12% primary 底色 + primary 文字），480 断点 item 44px/14px。
- `src/utils/iconifyIcons.js`：新增离线图标 `import`（导入歌单 chip 使用），共 84 个 icons。

### 验证

- `npx prettier --write "src/**/*.{vue,js,css}"` → `npm run check` **129 tests pass**（lint + format:check 全过）→ `vite build` 通过（index-MCZp6vBt.js 173.49 kB gzip 59.21）。
- Playwright（dev 5173，420×800 移动视口）截图确认：我的歌单列表（含 2 个测试歌单）、歌单详情、我的最爱（空/有数据）、播放历史、下载列表空态、云端音乐未登录态、播放队列空态、内容分类底部抽屉均显示正常。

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

## 2026-12-22 移动端体验、可访问性与功能补齐

### 移动端播放器减负

- `src/components/PlayerBar.vue`：手机端控制栏隐藏音量按钮（音量用侧键），保留歌词按钮；⋯ 面板里的播放速度改为 3×2 分段控件；底栏 padding、歌曲信息卡与封面尺寸收紧。
- `src/style.css`：`--player-bar-reserved-height` 手机端由 172px / 154px 降到 148px / 134px，减少底栏预留空白。

### 诊断入口迁移

- 诊断按钮从播放器 ⋯ 面板移到 `src/views/Settings.vue` 的「音频调试」卡（声明为后台播放 / 复制音频诊断日志）。

### 响应式与动效

- `src/style.css` + PlayerBar 新增 `@media (max-height: 520px) and (orientation: landscape)` 横屏矮屏断点（预留高度 96px、面板可滚动）。
- 全局 `@media (prefers-reduced-motion: reduce)`：关闭过渡动画、隐藏装饰光晕和脉冲。

### 可访问性

- `index.html`：`lang="zh-CN"`、`theme-color`、`color-scheme`、apple-mobile-web-app 系列标签、`manifest`。
- 移动端字号提升到 12–15px。
- 新增 `src/composables/usePlaybackShortcuts.js` 并在 `src/App.vue` 接入：空格播放/暂停，←/→ 快退/快进 5 秒，↑/↓ 音量 ±5%；输入框、弹窗打开时不触发。

### 功能补齐

- 睡眠定时：`src/composables/useSleepTimer.js` + PlayerBar ⋯ 面板「睡眠定时」（30/60/90 分钟、播完本曲、关闭）；`src/stores/audio.js` 新增 `sleepStopAfterTrackId`，`ended` 监听在到时后拦截 `playNext`。
- 播放队列：新增 `src/components/PlayQueue.vue`，`src/views/Home.vue` 新增「播放队列」标签页（长按拖拽排序、下一首播放、移出、清空确认）；store 的 `removeFromQueue` / `clearQueue` 加 toast 提示。
- 亮/暗主题：新增 `src/utils/theme.js`（`theme-mode` 存储、`data-theme="light"`、theme-color 同步），Settings 主题卡新增「界面模式」切换，`src/style.css` 增加浅色变量与核心表面覆盖，`src/main.js` 启动时 `initThemeMode()`。
- PWA：新增 `public/manifest.webmanifest`、`public/sw.js`（静态资源缓存、/api 与音频流跳过）、`public/icon-192.png`、`public/icon-192-round.png`；`src/main.js` 生产环境注册 service worker。

### 本次验证

- `node ./scripts/check-encoding.js` 通过
- `node ./node_modules/vite/bin/vite.js build` 通过

## 2026-12-22 移除 K 歌模式、移动端倍速面板修复

### 移动端倍速面板

- `src/components/PlayerBar.vue`：手机端 ⋯ 面板的播放速度按钮由 6 列挤成一行改为 `grid-template-columns: repeat(3, minmax(0,1fr))` 两行 3×2 排列，按钮加大（padding 8px 0 / min-height 36px / 13px）；380px 以下 11px。
- 手机端恢复歌词按钮（`.lyrics-btn` 不再隐藏），音量按钮仍隐藏。

### 删除 K 歌模式

- 前端删除：`src/views/Karaoke.vue`、`src/components/PitchLine.vue`、`src/utils/karaokeEngine.js`、`src/utils/karaokeRecorder.js`、`src/utils/audioExport.js`、`src/utils/pitchTemplate.js`、`src/utils/scoreUtils.js`、`src/utils/audioUtils.js`、`src/composables/useKaraokeConsole.js`、`src/constants/karaokePresets.js`、`src/api/karaoke.js`；`src/utils/localMusicService.js` 删除仅 K 歌使用的 `createGeneratedTrackTitle` / `saveGeneratedLocalTrack`。
- 路由 `/karaoke` 与 `src/views/Home.vue` 的 `karaokeBlocked` 提示逻辑已移除；`src/components/PlayerBar.vue` 移除 K 歌按钮、`openKaraokePage` 与相关样式。
- 后端删除：`server/routes/karaoke.js`、`server/scripts/run_demucs.py`；`server/server.js` 移除 `/api/karaoke` 挂载；`server/routes/download.js` 移除 `KARAOKE_DIR` / `KARAOKE_STATE_FILE` / `cleanupKaraokeAssets`。
- 依赖：从 `package.json`、`package-lock.json` 移除 `@soundtouchjs/audio-worklet`（仅 K 歌变速使用）。

### 验证

- `node ./scripts/check-encoding.js`、`vite build` 通过；390×844 手机视口截图确认：控制栏含词按钮、无 K 歌按钮，倍速面板 3×2 排列正常。

## 2026-12-22 样式变量收口、死代码清理与可访问性

### 样式变量收口（P0）

- `src/style.css`：`:root` 成为唯一变量源，新增表面层 token `--surface-1/2/3/-hover/-strong`、`--border-subtle/-default/-strong`、`--panel-bg-soft/-mid/-/-strong`、`--overlay-backdrop`、`--page-bg`、`--bg-hover`、`--text-on-accent`；`html[data-theme='light']` 为全部 token 提供浅色值。
- `src/App.vue`：删除内联 `<style>` 里重复定义的一套 `:root`（--dark、--border、--text-* 等），`body` 背景改用 `var(--page-bg)`；添加歌单浮层/弹窗改用 token。
- 22 个 `.vue` 文件共 195 处硬编码 `rgba(255,255,255,.0x)` 收为 `--surface-*` / `--text-*`，12 个文件 28 处 `rgba(30,41,59,.x)` / `rgba(15,23,42,.x)` 收为 `--panel-bg*`，PlayerBar 三个浮层渐变面板改用 `--panel-bg-strong`。
- `.confirm-modal*` 改用变量（浅色下为白底 + 深色文字）。

### 死代码与版本号

- 删除无引用的 `src/components/Search.vue`、`src/api/audio.js`。
- `package.json` / `package-lock.json` 版本号改为 `1.0.0`；`vite.config.js` 注入 `__APP_VERSION__`（来自 package.json），Settings「关于」显示 `版本 {{ appVersion }}` 不再写死。

### 可访问性

- `src/style.css`：新增全局 `:focus-visible` 可见焦点环（按钮、链接、`[role=tab]` 等；浅色主题用 --primary-dark）。
- `src/components/PlayerBar.vue`：上一首/播放/下一首/播放模式/功能设置/音量/歌词/隐藏按钮补 `aria-label`（播放键按状态读「播放」/「暂停」，面板按钮带 `aria-expanded`）。
- `src/views/Home.vue`：`.tabs` 加 `role="tablist"` + `aria-label`，7 个 tab 按钮加 `role="tab"` 与 `:aria-selected`。
- `src/views/Settings.vue`：返回按钮补 `aria-label`。
- `src/utils/theme.js`：无本地主题设置时首次访问跟随系统 `prefers-color-scheme: light`，并监听系统切换；用户手动选择后以本地设置为准。

### 验证

- `node ./scripts/check-encoding.js` 通过
- `node ./node_modules/vite/bin/vite.js build` 通过
- Playwright 1280×900 与 390×844 截图确认深/浅两套主题在首页、设置页、手机功能面板下均正常；设置页显示「版本 1.0.0」。

## 2026-12-22 P1：队列持久化、歌词双语/偏移、PWA 细节、搜索结果体验

### 播放队列持久化

- `src/stores/audio.js`：新增 `PLAY_QUEUE_STORAGE_KEY = 'bili-audio-play-queue'`、`QUEUE_PERSIST_FIELDS`、`persistQueueTrack()`、`savePlayQueueToStorage()`；`playQueue` 初始值从 localStorage 恢复；`addToQueue`/`addToQueueNext`/`removeFromQueue`/`moveQueueItem`/`clearQueue`/`refreshPlaybackContextDownloadSources`/`playNext` 变更后写回；新增 `persistPlayQueue()`。
- `src/components/PlayQueue.vue`：新增「播放全部」按钮、当前播放项高亮与 `mdi:volume-high` 图标；切歌/重排后持久化。

### 歌词双语与时间偏移

- `src/utils/lyrics.js`：新增 `parseLrcWithTranslation()` / `hasTranslationLines()` / `attachTranslationEntries()`，识别 `[译]`/`【译】`/`[翻译]`/`[译文]`/`[translation]` 标记行并按时间对齐到原文；`parseSyncedLyricsContent()` 改为走双语解析；恢复并保留 `normalizeLyricsLines()`。
- `src/components/LyricsPage.vue`：歌词行渲染 `line.translation`（`.lyric-translation`）；新增「双语歌词」开关（localStorage `lyrics-show-translation`）与「歌词偏移」±0.5s（localStorage `lyrics-offset-ms`，范围 ±5s，影响高亮与点击跳转）；`resolveSyncedLyrics()` 在获取歌词时优先解析带译文原文。
- 已知限制：无（下一轮 P2 已补齐整理时保留译文与后端双语解析）。

### PWA / iOS 安装细节

- 新增 `public/icon-512.png`（512×512）；`public/manifest.webmanifest` 增加 `categories`、512 图标、`shortcuts`（播放队列 `/?tab=queue`、设置 `/settings`）。
- `index.html`：`apple-touch-icon` 改为 `sizes="192x192" href="/icon-192.png"`。
- `src/views/Home.vue`：支持 `?tab=queue` 等初始 tab（`resolveInitialTab` + `route.query.tab` watch）。
- 新增 `src/composables/usePwaInstall.js`：`beforeinstallprompt` 捕获、`navigator.standalone`/`display-mode: standalone` 检测、iOS 引导文案；`src/views/Settings.vue` 新增「安装到桌面」卡片（立即安装 / 查看方法）。

### 搜索结果体验

- `src/views/Home.vue`：搜索 tab 新增工具条：播放全部、随机播放、排序（默认 / 歌名 / 作者 / 时长），`sortedTracks` 计算属性统一供列表、播放全部与随机使用。
- 新增 `src/components/SearchResults.vue`：搜索 tab 的列表、工具条、分页、加载与空态整体拆出为异步组件（Home.vue 内对应死样式已删除）。

### 移动端性能降级

- `src/style.css`：`@media (max-width: 768px)` 下关闭 `.tabs`、`.setting-card`、`.player-bar`、各弹窗/浮层/overlay 的 `backdrop-filter`，改用 `--panel-bg*` 与 `--overlay-backdrop` 实底；减少移动端合成开销。
- 移动端各组件 `backdrop-filter` 仍保留桌面端效果，仅在小屏关闭。

### 验证

- `node ./scripts/check-encoding.js` 通过；`node ./node_modules/vite/bin/vite.js build` 通过。
- `src/utils/lyrics.js` 双语解析单测（临时脚本）：`[00:12.34]Hello world` + `[00:12.34][译]你好世界` 输出 `translation: 你好世界`，`【译】第二行` 同理。
- Playwright（preview 5199）：桌面/手机搜索结果工具条、排序切换、播放队列 tab（`/?tab=queue`）空态与移动端布局正常；未做真机测试。

## 2026-12-22 P2：歌词收尾、数据备份、快捷键帮助、工程质量

### 歌词双语收尾

- `src/utils/lyrics.js`：`buildSyncedLyricsContent(lines, { includeTranslation = true })` 默认在每行下方输出 `[ts][译]译文` 行（可关闭）；`organizeImportedLrcText()` 识别译文行并单独收集，整理结果保留译文（去重 key 改为 time+text+translation）。
- 新增 `server/utils/lrcParser.js`：`parseLrc(lrcContent)` 独立模块并支持双语解析（`[译]`/`【译】`/`[翻译]`/`[译文]`/`[translation]` 标记行按时间戳对齐，±300ms 最近邻兜底，只有译文时回退普通行）；`server/routes/lyrics.js` 改为 require 该模块，`/api/lyrics/get` 与 `/api/lyrics/parse` 返回带 `translation` 的行。

### 设置数据导出/导入

- 新增 `src/utils/dataPortability.js`：`buildBackupPayload()`、`serializeBackupPayload()`、`parseBackupText()`、`summarizeBackupPayload()`、`applyBackupPayload()`、`applyBackupFromText()`；备份包含历史/歌单/收藏/下载记录/歌词缓存与偏好（播放队列、主题模式、主题色、歌词偏移/双语开关、音量、播放模式、倍速），app 标识 `omni-tune`、schemaVersion 1。
- `src/views/Settings.vue`：新增「数据备份」卡片（导出 JSON 文件 / 选择文件恢复），导入前 `window.confirm` 展示备份统计，恢复后刷新页面；样式 `.backup-file-input{display:none}`。

### 快捷键帮助面板

- 新增 `src/composables/useShortcutsHelp.js`（模块级 `isShortcutsHelpVisible`、`SHORTCUT_ITEMS`）与 `src/components/ShortcutsHelpModal.vue`（Teleport 弹窗，列出 空格 / ←→ / ↑↓ / ?）。
- `src/composables/usePlaybackShortcuts.js`：`?` 打开/关闭帮助面板、`Esc` 关闭；弹窗打开时快捷键自动停用（overlay 选择器新增 `.shortcuts-help-overlay`）。
- `src/App.vue` 挂载 `<ShortcutsHelpModal />`；`src/views/Settings.vue` 音频调试卡片新增「键盘快捷键」行（按钮「查看快捷键」）。

### 工程质量

- 新增 `scripts/check-syntax.js`：对 src/server/scripts/public 下全部 .js/.cjs/.mjs 跑 `node --check`（跳过 node_modules/dist/运行时数据目录）。
- 新增 `tests/`（node:test，无新依赖）：`tests/helpers.js`（把 src 相对导入补全 .js 后临时落盘再 import，临时目录在进程退出时删除）、`tests/lyrics.test.js`（7 项：双语解析/最近邻对齐/全译文回退/输出 LRC/整理保留译文/translation 透传）、`tests/lrcParser.test.js`（5 项）、`tests/dataPortability.test.js`（5 项）。
- `package.json` scripts：新增 `check:syntax`、`test`、`check`（encoding+syntax+test）；`verify` 改为 encoding+syntax+test+build；`.gitignore` 增加 `.tmp-test-*`。

### 验证

- `npm run check` 通过（编码检查、66 个文件语法检查、17 项单测全部通过）；`node ./node_modules/vite/bin/vite.js build` 通过。
- 未做 Playwright 截图（浏览器 MCP 本次超时），改动仅涉及歌词解析工具、设置页新卡片与帮助弹窗，均已构建通过。

## 2026-12-22 P3：播放进度续播、封面取色主题、搜索排序下沉、歌词块

### 播放进度记忆与续播

- 新增 `src/utils/playbackProgress.js`：本地额度化保存每首歌的播放进度（key `bili-audio-progress`，最多 60 首；<5s 或距结尾 ≤5s 不记录）。
- `src/stores/audio.js`：`playAudio()` 在未显式传 `startAt`、非自动切歌/失败重试时自动读取续播点，并通过 `restoreStartTime()` 定位（同时 `toastInfo("已从 m:ss 继续播放")` + `diagLog('progress:resume')`）；`timeupdate`（5s 节流）、`pause`、`seeking`/`seeked`、`updateCurrentTime`、切歌前、`stopAudio` 记录进度；`ended` 清除该曲进度；新增 `recordPlaybackProgress` / `clearTrackProgress` / `getTrackResumeTime`。
- `src/utils/dataPortability.js`：备份偏好增加 `bili-audio-progress`、`theme-follow-cover`。
- 新增 `tests/playbackProgress.test.js`（5 项）。

### 封面取色主题

- 新增 `src/utils/coverColor.js`：纯函数 `rgbToHsl`/`hslToRgb`/`deriveAccentPalette`/`pickDominantColor`；`extractAccentFromImage(url)` 用 32x32 canvas 读取像素，按色相桶加权找主色并派生 `--primary` / `--primary-light` / `--primary-dark`（带缓存、超时 4s、失败回退预设色）。
- `src/utils/theme.js`：新增 `PRESET_THEMES`、`applyAccentPalette`、`derivePresetPalette`、`getFollowCoverAccent`/`setFollowCoverAccent`（localStorage `theme-follow-cover`）；`initThemeMode()` 启动时恢复上次主题色；预设色同时更新三档主色变量。
- 新增 `src/composables/useCoverAccent.js`：监听 `currentAudio`，封面跟随开启时取色换肤（跨域失败时回退 `/api/proxy/image`）；`src/App.vue` 挂载。
- `src/views/Settings.vue` 主题卡片新增「封面跟随」开关（开启时手动选预设色会自动关闭跟随）。
- 新增 `tests/searchSort.test.js` 中 4 项取色/色彩转换单测。

### 搜索排序下沉后端

- 新增 `server/utils/searchSort.js`：`normalizeSearchSort` / `sortSearchResults`（default/title/artist/duration）。
- `server/routes/search.js`：接受 `sort` 参数并对结果排序后返回（响应附 `sort`）。
- `src/api/bilibili.js`：`searchAudio(keyword, page, limit, { sort })`，缓存 key 带上 sort。
- `src/views/Home.vue`：请求携带 `searchSort`，切换排序时重新搜索（使多页结果也能按排序；列表仍做一次保底排序）。

### 验证

- `npm run check` 通过：编码检查、语法检查、27 项单测全部通过；`node ./node_modules/vite/bin/vite.js build` 通过。
- Playwright 本次 MCP 导航超时，未做页面截图验证（preview 5199 已验证接口 200 后停止）。

## 2026-12-23 列表播放工具条：搜索区移除，其他列表补齐

### 搜索结果

- `src/components/SearchResults.vue`：移除「播放全部 / 随机播放 / 排序」工具栏及其样式，组件只保留分页与列表展示。
- `src/views/Home.vue`：搜索不再维护 `searchSort` / `sortedTracks` / `handlePlayAll` / `handleShufflePlay`，搜索结果保持 B 站返回顺序；`src/api/bilibili.js` 与 `server/routes/search.js` 的 `sort` 参数保留（接口兼容，搜索页不再传）。

### 可复用工具条

- 新增 `src/utils/trackSort.js`：`TRACK_SORT_OPTIONS`、`normalizeTrackSort`、`sortTracks`（按歌名/作者/时长）、`shuffleTracks`（Fisher-Yates，返回新数组）。
- 新增 `src/components/PlaybackToolbar.vue`：播放全部 / 随机播放 / 排序下拉（默认顺序、按歌名、按作者、按时长）。

### 接入列表

- `src/components/PlayHistory.vue`：播放历史接入工具条（排序后列表用于展示、播放与播放全部）。
- `src/components/DownloadList.vue`：下载列表接入工具条（仅已完成且可播放的任务参与排序/播放，默认顺序仍保持最新在前）。
- `src/components/PlaylistManager.vue`：歌单详情接入工具条；非默认排序时禁用长按拖拽排序。
- `src/components/MyFavorites.vue`：我的最爱接入工具条（移除原「播放全部」按钮，保留清空列表）；非默认排序时禁用拖拽。
- `src/components/CloudMusicPanel.vue`：云端音乐接入工具条；非默认排序时关闭虚拟化并禁用拖拽。
- `src/components/PlayQueue.vue`：播放队列接入工具条（按排序结果播放/随机播放首项，移除/播放在排序状态下仍按真实队列索引操作）；非默认排序时禁用拖拽。

### 验证

- `npm run check` 通过（编码检查、语法检查、27 项单测全部通过）；`node ./node_modules/vite/bin/vite.js build` 通过。
- 未提交 git（按用户要求手动查看）。

## 2026-12-23 播放队列收进功能面板 + 移动端导航收纳

### 播放队列

- 新增 `src/composables/useQueuePanel.js`（模块级 `isQueuePanelVisible` + open/close/toggle）与 `src/components/PlayQueuePanel.vue`（Teleport 居中弹窗 / 移动端底部抽屉，复用 `PlayQueue.vue`，`:title` 计数、Esc 关闭、点遮罩关闭），并挂到 `src/App.vue`。
- `src/components/PlayerBar.vue`：功能设置面板（⋯）顶部新增「播放队列」入口按钮（带数量徽标），点击后关闭面板并打开队列弹窗。
- `src/views/Home.vue`：移除顶部「播放队列」tab、`PlayQueue` 异步组件与 `v-else-if activeTab === 'queue'` 分支；`HOME_TABS` 只保留 6 项。兼容旧链接：`?tab=queue` 仍会打开队列弹窗（`resolveInitialTab` / `route.query.tab` 监听 / `onMounted` 均做兜底），随后 URL 可正常停留。
- `src/composables/usePlaybackShortcuts.js`：`OVERLAY_SELECTOR` 增加 `.queue-panel-overlay`、`.nav-sheet-overlay`，弹窗打开时快捷键自动停用。

### 移动端导航收纳

- `src/views/Home.vue`：顶部 7 个 tab 改为数据驱动 `NAV_TABS`（6 项）；桌面端仍显示原横排 tabs，≤768px 时隐藏 `.tabs`，替换为一行 `.tabs-mobile-trigger`（当前分类图标 + 名称 + 下拉箭头，`aria-expanded`）。
- 点击触发器弹出底部 `nav-sheet`（Teleport，`.nav-sheet-overlay` / `.nav-sheet-list` / `.nav-sheet-item`，当前项高亮带对勾），选择后关闭；支持点遮罩、Esc 关闭。原 ≤480 / ≤375 的多行 tabs grid 规则已清除。

### 验证

- `npm run check` 通过（编码、语法、27 项单测）；`node ./node_modules/vite/bin/vite.js build` 通过。
- 本机 `vite preview` 起 5199 确认首页 200 与构建产物；Playwright MCP 本轮仍超时，未做页面截图。
- 未提交 git（按用户要求手动查看）。

## 2026-12-23 浅色主题细节修复

### 修复

- 搜索框后方多出的直角白底：浅色主题规则误把 `.search-input-wrapper`（无圆角外层容器）也染成半透明白；现在只给圆角输入框 `.search-input` 和 `.tabs` 条设置背景。
- 提示字（Toast）在白底上看不见：`.toast-message` 改为 `var(--text-primary)`；MiniPlayer 悬浮按钮、列表悬停态等写死的 `color: white` 改为 token，浅色下仍然是深色可读。
- 歌词页：新增 `--lyric-color`、`--lyric-translation-color`、`--lyrics-overlay-bg` 三个 token（浅色下为 #475569 / #64748b 与浅灰蓝渐变）；歌词页遮罩、容器、滚动区不再固定深色；译文与提示字不再偏淡。
- 其它浅色适配：组件里残留的 `rgba(255,255,255,.05/.1/.2)` 表面/边框替换为 `--surface-*` / `--border-*` token；各弹窗遮罩改用 `--overlay-backdrop`（原先写死 `rgba(0,0,0,.5~.8)`）；`BilibiliLoginModal` 原先整块写死白底与浅灰字，改为 token 以同时适配深浅主题。
- 浅色下语义色加深：下载/云端曲目的播放状态（ready/working/pending/failed）、播放历史标签、设置页状态值、HighlightedText 高亮等补充 `html[data-theme=light]` 规则或改为更清晰的色值。
- 浅色面板补充：`playlist-detail` / `detail-header` / `search-history` / `toast-item` / `lyrics-page-container` / `lyrics-page-header` / `lyrics-content` / `mini-player-button` / `mini-btn` 以及激活行（track-item/history-item/queue-item/favorite-item）等。

### 验证

- `npm run check` 通过（编码检查、语法检查、27 项单测）；`vite build` 通过。

## 2026-12-23 手机端优化：后台恢复、锁屏控制、倍速保真、iPhone 首播加速、PWA/Wake Lock

### 后台播放（`src/stores/audio.js`）

- 新增 `ensureBackgroundResumeOnReturn()`：`visibilitychange` 回到前台时，若播放意图仍是 `playing` 且 `<audio>` 处于暂停（iOS 后台被系统静默挂起时不一定派发 `pause` 事件），直接置 `pendingBackgroundResume = true` 走 `recoverInterruptedPlayback()` 恢复；并在进入后台时写一条 `lifecycle:hidden` 诊断快照（intent/playing/paused/时间点）+ 兜底恢复时 `lifecycle:resume-on-return`。
- MediaSession 补注册 `seekforward`（默认 +10s）/`seekbackward`（默认 -5s），锁屏/耳机快进快退可用；带 `details.seekOffset` 时按系统值走。

### 倍速（`src/stores/audio.js`）

- 新增 `applyPlaybackRateToElement(el, rate)`：统一显式设 `preservesPitch = true`（及 `webkitPreservesPitch`）、同时写 `defaultPlaybackRate` 与 `playbackRate`。createAudioElement / prepareAudioElement / playAudio / setPlaybackRate 全部改走它。
- `resumeAudio` 在 `play()` 前重设倍速；`playing` 事件里若发现实际 `playbackRate` 与 store 不一致（iOS 重建元素/恢复后回退 1x）记 `rate:reapply` 并补设。

### 诊断（`src/utils/audioDiagnostics.js`）

- `ensurePlaybackAudioSession()` 成功后挂 `audioSession` 的 `statechange` 监听（active / interrupted / inactive），写 `audioSession:state` 日志，用于真机确认后台停播是否由系统打断引起。

### iPhone 首播加速（`src/stores/audio.js`）

- `prepareOnlinePlaybackCache()` 新增 `fastFallback`：用户主动点播时最多等 `IOS_PLAYBACK_CACHE_FAST_FALLBACK_MS = 1500ms`，超时不再阻塞，直接回退原始流地址（`/api/proxy` stream，支持 Range）立即开播；`prepare` 请求已在服务端排队，随后照常由 2.5s 后的 `scheduleOnlinePlaybackCacheWarmup` 轮询接管缓存就绪。记 `playbackCache:fastFallback` 日志。自动切歌（`fromAutoAdvance`）仍走原来的完整等待。

### PWA / 屏幕常亮

- `public/manifest.webmanifest`：移除 `orientation: "portrait-primary"`（安装后不再锁死竖屏）；新增 512 maskable 图标 `/icon-512-maskable.png`。
- 新生成 `public/icon-512-maskable.png`（512x512，唱片图案缩至安全区 70%）。
- `public/sw.js`：`CACHE_VERSION` 升到 `omni-tune-v2`，预缓存加入 `icon-512.png` 与 `icon-512-maskable.png`。
- `src/components/LyricsPage.vue`：歌词页可见时申请 `navigator.wakeLock.request('screen')`，关闭/卸载释放，回到前台且仍可见时重新申请（不支持则静默）。

### 验证

- `npm run check` 通过（编码、语法、27 项单测）；`vite build` 通过。

## 2026-12-23 第一轮工程化：拖拽排序复用、Home 拆分、服务端边界收紧、前端请求层

### 拖拽排序统一（`src/composables/useDragSort.js`）

- 新增 `useDragSort(options)`：统一处理桌面/触屏长按拖拽（阈值 18/10、长按 650/500）、拖拽落点、实时重排（`live`）与松手提交（`onDrop`）、悬停/按下时的交互元素排除、拖拽中 `preventDefault` 与光标状态，返回 `isDragSortMode / dragSortIndex / overSortIndex / hasTriggeredDrag / handleDragSortMouseDown / handleContainerMouseMove / handleContainerTouchMove / handleContainerMouseUp`。
- 接入 5 个列表组件，删掉各处重复的 `startY/startX/longPressTimer/DRAG_THRESHOLD` 与判点代码（模板未改）：`MyFavorites.vue`（松手重排并本地持久化 + 云同步）、`PlayQueue.vue`（松手 `moveQueueItem`）、`DownloadList.vue`（实时重排）、`PlaylistManager.vue`（实时重排 `currentPlaylist.value.tracks`）、`CloudMusicPanel.vue`（实时重排 + 松手持久化与列表缓存同步）。

### Home.vue 拆分

- 新建 `src/components/TopNavAccount.vue`：迁出顶部导航、头像/同步指示、用户菜单（账号信息、同步状态卡、数据统计、操作按钮）、`.menu-header` 等样式与响应式规则。
- 新建 `src/components/SearchSection.vue`：迁出搜索表单、搜索历史/建议浮层与「清空搜索历史」确认弹窗；浮层定位从 JS 逐帧读 `getBoundingClientRect()` 改为容器内 `position: absolute`（删除 resize/scroll 监听与 `historyStyle` 计算），清空确认走 `clear-history` 事件。
- `src/views/Home.vue` 用 `<TopNavAccount>` 与 `<SearchSection v-model:keyword>` 接线，删掉已迁出的模板/脚本/样式。

### 服务端边界（`server/`）

- 新增 `server/utils/corsPolicy.js`：仅允许 `*.jdyun.fun`、显式 `ALLOWED_ORIGINS`（逗号分隔）、非生产环境的本地开发地址，以及无 `Origin` 的同源请求；不再无条件回显任意 `Origin`。
- `server/server.js`：`cors` 改用白名单 origin；手写 CORS 头仅对允许来源回 `Access-Control-Allow-Origin` + `Allow-Credentials`；`express.json` 上限从 `10mb` 收敛为 `JSON_BODY_LIMIT`（默认 `2mb`），表单 `URLENCODED_BODY_LIMIT`（默认 `512kb`）；新增 `/api` 404 JSON（`{ success:false, error:'接口不存在', path }`）与统一错误中间件（413 请求体过大、400 请求体格式错误、5xx 记日志并返回「服务器内部错误」）。
- `server/.env` 增加 `ALLOWED_ORIGINS=` 占位；`README.md` 补充 `ALLOWED_ORIGINS`、`JSON_BODY_LIMIT`、`URLENCODED_BODY_LIMIT` 说明。

### 前端请求层与错误暴露

- 新增 `src/api/http.js`：axios 实例（`timeout: 15000`、`withCredentials: true`）+ 响应拦截器，把超时/断网/取消/服务端错误统一归一化为 `RequestError`（带 `status/code/isCanceled/isTimeout/isNetworkError`），优先采用服务端返回的 `message/error` 文案。
- `src/api/bilibili.js`、`cloudMusic.js`、`download.js`、`lyrics.js`、`playbackCache.js`、`userData.js`、`src/views/Home.vue`、`src/components/BilibiliLoginModal.vue` 统一改用 `http`；`bilibiliApi.searchAudio` 不再静默吞错返回 `[]`（抛给调用方，搜索缓存只在成功时写入）。
- `src/components/SearchResults.vue` 新增 `errorMessage` prop 与 `retry` 事件：搜索失败显示错误原因和「重新搜索」按钮；`Home.vue` 新增 `searchError`，失败时提示并保留可重试入口，`fetchUserInfo` 失败不再直接清空本地登录态，而是保留已存用户并在同步面板显示错误；`confirmLogout` 失败也有提示。
- `DownloadList.vue` 取消/重试/清空失败给出错误 toast；`PlayerBar.vue` 下载失败按返回 message 提示。
- `src/utils/error.js`：`getErrorMessage` 直接返回 `RequestError` 文案。

### 测试与验证

- 新增 `tests/corsPolicy.test.js`（6 项，覆盖白名单/开发环境/生产环境/空 origin）与 `tests/requestError.test.js`（4 项，覆盖服务端文案、超时/断网、幂等、`getErrorMessage` 直出）。
- `npm run check` 通过（编码、语法、37 项单测）；`vite build` 通过。
- 手工启动后端验证：恶意 `Origin` 不返回 `Access-Control-Allow-Origin`；允许来源回显 origin+credentials；`/api/nope` 返回 404 JSON；`2.5MB` JSON 返回 413「请求体过大」；`{bad` 返回 400「请求体格式错误」。

## 2026-12-23 第二轮：桌面端视觉减负与可访问性

### backdrop-filter 减负（全平台）

- `src/style.css`：把原先只在 `@media (max-width: 768px)` 生效的降级块改为全平台规则，常驻大面板与整屏遮罩不再实时模糊：`.tabs`、`.search-input-wrapper`、`.setting-card`、`.player-bar`、`.mini-player`、`.mini-player-button`、`.playlist-item`、`.playlist-detail`、`.detail-header`、`.settings-header`、`.login-link`、`.track-action-dropdown`、`.features-panel`、`.playmode-panel`、`.speed-panel`、`.volume-panel`、`.settings-panel`、`.lyrics-page-header`、`.action-btn`、`.close-btn`、`.settings-close-btn`、`.mini-mode-btn`、`.cache-btn`、`.add-to-playlist-modal`、`.add-to-playlist-overlay`、`.cache-modal`、`.cache-modal-overlay`、`.confirm-modal`、`.confirm-modal-overlay`、`.modal-overlay`、`.title-edit-modal-overlay`、`.login-prompt-overlay`、`.lyrics-page-overlay`、`.lyrics-page-container`、`.queue-panel-overlay`、`.shortcuts-help-overlay`、`.nav-sheet-overlay` 统一 `backdrop-filter: none !important`。
- 仍保留轻量毛玻璃的仅：`SearchSection` 搜索框与历史浮层、`TopNavAccount` 用户菜单、各弹窗内容体（`.add-to-playlist-modal`/`.modal-container`/`.confirm-modal` 等已按主体判断）与桌面歌词小窗。

### gradient-orbs 静态化 + reduced-motion

- `src/views/Home.vue`：去掉 `.orb` 的 `animation: pulse 8s ease-in-out infinite`、三个 `animation-delay` 与 `@keyframes pulse`，改静态 `opacity: 0.6`；768 断点里的 `.orb { animation: none }` 同步清理。
- `src/style.css`：删除重复的 `@media (max-width: 768px) and (prefers-reduced-motion: reduce)` 块（全局 `prefers-reduced-motion` 规则已隐藏 `.gradient-orbs`）。

### 可访问性（aria-label / role）

- 脚本批量给纯图标按钮补 `aria-label`（由已有 `:title`/`title` 生成，共 29 个按钮，覆盖 CloudMusicPanel / DownloadList / LyricsEditorModal / LyricsPage / MiniLyrics / MiniPlayer / MyFavorites / PlayHistory / PlaylistManager / PlayQueue / SearchSection / TrackActionMenu / TrackItem / Settings），与 `aria-label="关闭"` 的 6 个关闭按钮。
- 7 个弹窗内容体补 `role="dialog" aria-modal="true" aria-label="..."`：`SongDetailModal.vue`、`LyricsSearchModal.vue`、`LyricsEditorModal.vue`、`BilibiliLoginModal.vue`、`PlayQueuePanel.vue`、`ShortcutsHelpModal.vue`、`TitleEditModal.vue`。

### 搜索加载骨架屏

- `src/components/SearchResults.vue`：loading 态由 spinner 换成 6 行骨架（封面块 + 两行文字块，`aria-busy`/`aria-label="正在加载搜索结果"`），带 `skeletonShimmer` 动画；`prefers-reduced-motion: reduce` 关闭动画。

### 验证

- `npm run check` 通过（编码、语法、37 项单测）；`vite build` 通过（index-Dz_vgs27.js 156.05 kB）。

## 2026-12-23 第三轮：工程质量（ESLint / Prettier / 单测 / 死代码清理）

### 代码规范工具链

- 新增 ESLint 9 flat config（`eslint.config.js`）：`@eslint/js` recommended + `eslint-plugin-vue` flat/essential，浏览器 + Node 全局，`__APP_VERSION__` 只读；规则侧重未使用变量（warn，允许 `_` 前缀/忽略参数与 catch 参数）、空块（允许空 catch）、关闭 `multi-word-component-names`/`no-v-html`/`no-reserved-component-names`，`vue/no-mutating-props` 设 warn；`server/**/*.cjs` 视作 CommonJS；忽略构建产物、`public/sw.js`、`android/`、自动生成的 `d.ts`。
- 新增 `.prettierrc.json`（无分号、单引号、`printWidth: 100`、`trailingComma: es5`、LF）与 `.prettierignore`；对 `src/**/*.{js,vue}`、`server/**/*.js`、`scripts/*.js`、`tests/*.js`、根目录 `*.js` 统一格式化。
- `package.json` 新增脚本：`lint`、`lint:fix`、`format`、`format:check`；`check` 现在依次执行编码检查 → 语法检查 → **lint** → **format:check** → 单测；`verify` 同样接入 lint/format:check 后再构建。
- Prettier 多语句内联事件属性会被压成多行无分号，导致 Vue 模板编译失败；已将 `MiniLyrics` 的 `@mouseenter/@mouseleave` 与 `SearchSection` 的 `@input` 抽成方法 `handleMouseEnter`/`handleMouseLeave`/`handleInput`，避免未来格式化回归。格式化后必须跑一次 `vite build` 验证模板表达式。

### lint 暴露的真实问题修复

- `CloudMusicPanel.vue`：拖拽 composable 重构后残留了对未定义函数 `clearCloudLongPressTimer()` 的调用（卸载时可能抛 ReferenceError）→ 改用 composable 暴露的 `resetDragState`（重命名为 `resetCloudTrackDragSort`）在 `onUnmounted` 清理长按计时器。
- `DownloadList.vue`：删除已废弃的滚动条拖拽死代码（`startDrag/onDrag/endDrag`、`scrollContainer/isDragging/scrollTop`）。
- `server/routes/bilibiliAuth.js`：同一 case 块内重复 `const cookies` 声明 → 区分 `headerCookies`/`urlCookies` 并删掉未使用的一行（避免运行到该分支时 TDZ/SyntaxError）。
- `src/utils/chineseText.js`：重复字典 key `還`。
- `src/utils/audioDiagnostics.js`：`playbackRate` setter 的 monkey-patch 里 `return` 了原生 setter 的返回值（setter 应返回 undefined）。
- `src/api/bilibili.js`：去掉无语义的 `catch (error) { throw error }`。

### 新增单测

- `tests/trackSort.test.js`（6 项）：排序选项表、非法排序回退、默认顺序不改原数组、按歌名/作者/时长排序、缺失字段容错、`shuffleTracks` 同元素排列且不改原数组。
- `tests/useDragSort.test.js`（3 项）：`canStart=false` 不启动；位移超阈值只置 `hasTriggeredDrag` 不进入拖拽也不调 `onDrop`；`resetDragState` 清空全部状态。
- 单测总数 37 → 46。

### 死代码与未使用变量清理

- 删除未使用的 `Teleport` 导入（`LyricsEditorModal`/`LyricsSearchModal`/`MyFavorites`/`PlayHistory`/`PlaylistManager`/`SongDetailModal`/`TrackActionMenu`/`Home`）、未使用的 `onMounted`/`inject` 导入（`MiniPlayer`/`BilibiliLoginModal`/`MyFavorites`）、未使用的 `const props =`（`PlayerBar`/`MiniPlayer`/`BilibiliLoginModal`）与 `MiniPlayer` 的 `emit`。
- 删除无引用的函数/赋值：`MyFavorites` 的 `scrollContainer`/`isFavorite`/`toggleTrackFavorite`、`PlaylistManager` 的 `formatDate`、`Home.vue` 的 `TrackItem` 导入与 `syncDataToCloud`、`Settings.vue` 的 `removeSingleLyricCache` 与 `removeLyricCache` 导入、`LyricsPage` 的 `fetchLyrics`、`localMusicService` 的 `upsertLocalMusicMeta`、`DownloadList` 的 `addToPlaylistFromStore`、`PlayerBar` 的 `closeFloatingPanels`/`toggleSpeedPanel`、`server/routes/lyrics.js` 的 `NETEASE_API`、`cloudMusic.js` 的 `buildCloudSourceRelativePath`、`download.js` 的 `getDownloadStatus`、`tests/lyrics.test.js` 的 `path` 导入。
- `audio.js` 中 `pollDownloadStatus` 未使用的 `progress` 与多段空 `if/else`、`addToFavorites`/`removeFromFavorites` 的空回调分支收敛为无操作回调（保留 `catch` 防止未处理 rejection），`syncData.js` 两个未使用解析函数/解构重命名为 `_` 前缀。

### 验证

- `npx eslint .`：0 errors 0 warnings。
- `npm run check` 通过（编码、语法、lint、format:check、46 项单测全过）。
- `vite build` 通过（index-CZIPtbnZ.js 155.86 kB）。

## 2026-12-23 第四轮：功能缺口补齐（歌单分享、离线标识、排序同步、虚拟化）

### 歌单分享 / 导入与备份合并

- 新增 `src/utils/playlistShare.js`：`buildPlaylistSharePayload` 只保留轻量曲目字段（`bvid/audioId/title/artist/cover/duration/url/source/provider/isCloud/cloudPath/cloudTrackId/isLocal/localId`），`serializePlaylistShare` 产出单行文本；`parsePlaylistShareText` 逐级校验（空内容 / 非 JSON / 非 Omni-Tune 歌单分享 / 缺曲目列表）并返回可读错误；`createPlaylistFromSharePayload` 生成新歌单（重名追加 ` (2)`、id 冲突避让）。
- `PlaylistManager.vue`：歌单列表头部新增「导入歌单」按钮与导入弹窗（粘贴分享文本 → 校验 → 新建歌单 → 保存），歌单详情操作区新增「分享歌单」按钮（复制分享文本到剪贴板并 toast 曲目数）。
- `Settings.vue` 数据备份新增「合并导入」开关（`backupImportMode: 'replace' | 'merge'`），`applyBackupPayload(payload, { userId, mode })` 支持 `merge`：先 `mergeSyncState(normalizeSyncStateData(getSyncState(userId)), incomingState, userId)` 再写回；确认文案与 toast 随模式变化。
- 新增 `tests/playlistShare.test.js`（3 项）；`tests/dataPortability.test.js` 增加 merge/replace 两项（共 7 项），注意作用域 key 为 `bili-audio-favorites::guest` 且需等待 260ms 让 `scheduleStorageJSONWrite` 落盘。

### 离线已缓存标识 + 歌词译文来源

- `src/utils/audioCache.js` 新增 `getCachedAudioCacheTokens()`：读取 IndexedDB 条目并收集 `stableId/trackId/titleKey/key` 集合。
- 新增 `src/composables/useAudioCacheBadge.js`：模块级共享 `cachedKeys`，首次订阅时刷新并每 20s 轮询 + window focus 刷新，卸载清零后停止轮询；`isTrackCached(track)` 先按 `getAudioCacheKeys(track)` 精确匹配，再退化为去前缀 token 匹配。
- `TrackItem.vue` 在标题前显示 `mdi:cloud-check-outline` 缓存徽标（`title/aria-label="已缓存，可离线播放"`）。
- `LyricsPage.vue` 双语歌词设置项新增「译文来源：…」提示（歌词缓存 / 搜索（LRCLIB 歌词库）/ 手动导入），随当前曲目切换重置。

### 排序模式与播放上下文同步

- `src/utils/trackSort.js` 新增 `hasSameTrackIds(left, right)`（忽略顺序比较两批曲目 id 集合，空列表返回 false）。
- `src/stores/audio.js`：`setPlaylist(tracks)` 在顺序未变时只刷新 `playContext` 并提前返回（不重复预取/刷新下载源）；新增 `syncPlaybackContextOrder(tracks)`：仅当 `playContext` 与传入列表是同一批曲目时原地重排，保证按歌名/作者/时长排序后 `playNext/playPrevious` 跟随新顺序。
- 新增 `src/composables/usePlaybackSortOrder.js`（`handleSortModeChange` 规范化排序模式并调用 `syncPlaybackContextOrder`），接入 `PlayHistory.vue`、`MyFavorites.vue`、`PlaylistManager.vue`、`DownloadList.vue`、`CloudMusicPanel.vue` 的排序切换。

### 列表虚拟化下沉

- 新增 `src/composables/useVirtualList.js`：`items/rowHeight/containerRef/enabled/overscan/defaultViewportHeight`，返回 `visibleItems/range/topSpacerHeight/bottomSpacerHeight/handleScroll/resetScroll`；用 `ResizeObserver` 更新视口高度，无组件实例时跳过生命周期注册。
- `PlayHistory.vue` 接入虚拟化（`.list-content` 绑定 `@scroll`，上下 spacer 撑高度，行高 44px、`overscan 6`），长历史列表只渲染视口附近行。
- `CloudMusicPanel.vue` 原先手写的虚拟化（`cloudScrollTop`/`cloudViewportHeight`/`visibleCloudTrackRange`/`ResizeObserver` 等约 60 行）改为复用 `useVirtualList`，模板与行为不变（超过 40 首、默认排序、非拖拽时启用）。
- 新增 `tests/useVirtualList.test.js`（4 项）与 `tests/trackSort.test.js` 的 `hasSameTrackIds` 用例；单测总数 46 → 56。

### 验证

- `npm run check` 通过（编码、语法、lint、format:check、56 项单测全过）。
- `vite build` 通过（index-B6OkO0HP.js 157.95 kB）。

## 2026-12-23 第五轮：体验与性能深化、细节增强、文档与 CI

### 图片加载与离线图标

- 6 个组件的 9 处 `<img>` 补齐 `loading="lazy"` 与 `decoding="async"`（`LyricsPage.vue`、`MiniPlayer.vue`、`PlayerBar.vue` ×2、`PlaylistManager.vue` ×2、`SongDetailModal.vue`、`TopNavAccount.vue` ×2）。
- 新增 `src/utils/iconifyIcons.js`（81 个 mdi 图标 + `search` 别名，来自 `@iconify-json/mdi`），`src/main.js` 在挂载前 `addCollection(...)`；全部 25 个文件改为 `import ... from '@iconify/vue/offline'`，构建产物不再包含 `api.iconify.design`（首次离线也能显示图标）。
- 修复不存在的图标名 `mdi:cloud-music-outline` → `mdi:cloud-outline`（`CloudMusicPanel.vue` 空状态）；Service Worker `CACHE_VERSION` 升到 `omni-tune-v3`。

### 播放失败一键重试

- 新增 `src/utils/playbackFailure.js`：`stripRuntimePlaybackFlags`、`createPlaybackFailureRecord`、`removeFailedTrackId`。
- `src/stores/audio.js`：新增 state `lastPlaybackFailure`（在连续播放失败/终结失败分支记录 `{track, trackId, message, at}`，成功播放/手动停止时清除），新增 actions `clearPlaybackFailure()` 与 `retryLastFailedPlayback()`（清失败记录、重置自动切歌计数，重新 `playAudio`）。
- `PlayerBar.vue` 顶部失败条 `role="status"`：显示失败文案 + 「重试」（`mdi:refresh`）+ 关闭按钮，带 aria-label。

### 歌词偏移快捷键

- 新增 `src/utils/lyricOffset.js`（`clampLyricOffset`、`loadLyricOffsetMs`、`saveLyricOffsetMs`、`formatLyricOffset`，步长常量 100ms/500ms，上限 ±5000ms）；`LyricsPage.vue` 改用该工具。
- 歌词页内 `Shift + ←/→` 微调歌词偏移 0.1 秒（弹窗/输入态/未打开歌词页时不拦截），设置面板偏移控件下增加提示；`useShortcutsHelp.js` 的 `SHORTCUT_ITEMS` 增加该快捷键说明；`ShortcutsHelpModal.vue` 去掉内层重复的 `role="dialog"`。

### 迷你播放器进度条拖动

- `MiniPlayer.vue` 进度条加入 `role="slider"` + aria 值与 `pointer/touch/mouse` 三路拖动：拖动前暂停并在松手后恢复、支持 pointer capture、`touch-action: none`，拖动过程实时显示进度。

### 文档与 CI

- `README.md`：功能概览补充双语歌词/偏移快捷键、离线徽标、队列面板、睡眠定时、主题、PWA、快捷键、失败重试与续播、备份合并导入、离线图标；根目录脚本补全 15 条；关键前端模块与新增 composables 列表；补充问题排查（`?audioSession=0`、诊断日志）；新增「发布流程」与 CI 说明章节。
- 新增 `.github/workflows/ci.yml`：push/PR 在 Node 22 上执行 `npm ci`、`npm run check`、`npm run build`。

### 验证

- 新增 `tests/playbackFailure.test.js`（4 项）、`tests/lyricOffset.test.js`（4 项）；单测 56 → 64 项全过。
- `npm run check` 通过（编码、语法、ESLint、Prettier check、64 项单测）。
- `vite build` 通过（index-Bxo7ODwt.js 169.12 kB）。

## 2026-12-23 第六轮：歌词多源、歌单封面描述、搜索历史进备份、单测补强

### 歌词多源（LRCLIB / 网易云）

- 新增 `server/utils/lyricsSources.js`（纯函数，便于单测）：`markTranslationLrc`、`mergeTranslationIntoLrc`、`lrcToPlainText`、`normalizeNeteaseSearchResponse`、`normalizeNeteaseLyricResponse`、`normalizeLrclibSearchResponse`；LRC 译文行统一加 `[译]` 标记，供前端 `parseLrcWithTranslation` 对齐。
- 重写 `server/routes/lyrics.js`：支持 `source=lrclib|netease`（默认 lrclib，未知来源报错），网易云走 `/api/search/get/web` 与 `/api/song/lyric?id=&lv=1&kv=1&tv=-1`（带 UA/Referer），返回 `source` 与 `hasTranslation`；无歌词返回「该歌曲暂无歌词」。
- `src/api/lyrics.js` 增加 `SOURCES`（LRCLIB / 网易云）并把 `source` 透传到搜索与获取。
- `LyricsSearchModal.vue` 新增来源切换 tab（`role="tablist"`）、错误态文案、结果里的「双语」徽标；切来源自动重搜；`LyricsPage.vue` 的译文来源文案区分「网易云（含双语）」与「LRCLIB 歌词库」。
- 离线图标集合 `src/utils/iconifyIcons.js` 新增 `translate`（共 82 个）。

### 歌单封面/描述与分享

- `src/utils/playlistShare.js`：分享 payload 携带 `description` 与 `cover`，导入时一并还原；新增 `normalizePlaylistCover`（只接受 http/https/data:image）与 `normalizePlaylistDescription`（空白压缩 + 300 字截断）。
- `PlaylistManager.vue`：详情页新增「编辑歌单」入口与描述展示；编辑弹窗改为自定义模态（名称 / 描述 / 封面地址 + 实时封面预览 + 清空封面 + 地址校验错误提示），校验通过后写入 `description`/`cover`。

### 搜索历史并入备份

- `src/utils/dataPortability.js`：`buildBackupPayload` 导出 `data.searchHistory`（读当前账号作用域 `search-history`，去重截断 20 条）；`summarizeBackupPayload` 增加 `searchHistory` 计数；`applyBackupPayload` 按模式写入（`replace` 覆盖，`merge` 本地在前去重合并）。
- `Settings.vue` 备份卡文案与确认弹窗补上搜索历史条数与说明。

### 单测补强

- 新增 `tests/lyricsSources.test.js`（6 项：译文标记/合并/纯文本/网易云搜索/网易云歌词含译文/LRCLIB 归一化）。
- 新增 `tests/playlistShare.test.js` 用例（描述+封面分享与还原、`normalizePlaylistCover`/`normalizePlaylistDescription` 校验截断）。
- 新增 `tests/usePlaybackSortOrder.test.js`（3 项）；为此 `usePlaybackSortOrder` 改为第三参数注入 store（缺省不再直接调用 `useAudioStore()`，5 个列表组件显式传入 `audioStore`）。
- 新增 `tests/useAudioCacheBadge.test.js`（3 项）；`useAudioCacheBadge` / `useVirtualList` 在无组件实例时不再注册生命周期钩子（消除 node 测试的 Vue warn）。
- 新增 `tests/iconifyIcons.test.js`（3 项：集合结构合法、src 静态引用的全部 mdi 图标均已离线注册、无组件再从 `@iconify/vue` 联网导入）。
- `tests/dataPortability.test.js` 增加 searchHistory 导出/合并/覆盖用例（共 8 项）。

### 验证

- `npm run check` 通过（编码、语法、ESLint、Prettier check、82 项单测全过）。
- `vite build` 通过（index-S_wa5aRg.js 169.45 kB）。

## 2026-12-23 第七轮：歌词来源降级与排序、歌单封面候选、路由测试

### 歌词来源降级（网易云 → LRCLIB）

- `server/routes/lyrics.js` 改为工厂 `createLyricsRouter({ http, timeouts, neteaseLimit })`（默认导出仍是 router 实例，兼容原有挂载），便于测试注入 http 桩。
- 网易云请求超时收敛为 6 秒（`LYRICS_NETEASE_TIMEOUT_MS`），LRCLIB 为 10 秒（`LYRICS_LRCLIB_TIMEOUT_MS`）；网易云搜索失败或无结果时自动回退 LRCLIB，并在响应里带 `requestedSource` / `source` / `fallback`。
- 网易云取歌词失败/无内容时，用 `title`+`artist`+`duration` 回退 LRCLIB 搜索并取最相关的一首；仍无结果才返回「该歌曲暂无歌词」。
- `src/api/lyrics.js`：`searchLyrics(title, artist, source, duration)`、`getLyrics(id, source, meta)` 透传标题/歌手/时长。
- `LyricsSearchModal.vue`：新增 `duration` prop；网易云回退 LRCLIB 时显示「网易云歌词接口暂不可用，已自动改用 LRCLIB 结果」提示条；`LyricsPage.vue` 把当前曲目时长传入弹窗。

### 歌词搜索结果相关性排序

- 新增 `server/utils/lyricsRanking.js`（纯函数）：按标题匹配度（完全一致 > 包含 > 二元组 Dice 相似度）、歌手匹配、时长差（±2s/5s/10s 分档）、是否同步歌词/含译文综合打分，稳定排序且不改原数组。
- 路由 `/search` 在返回前对结果排序。

### 歌单封面从曲目中点选

- `PlaylistManager.vue` 编辑歌单弹窗新增「从曲目中选封面」：列出当前歌单去重后的前 8 个曲目封面缩略图，点击即填入 `editPlaylistCover`，当前选中项高亮。

### 单测

- 新增 `tests/lyricsRanking.test.js`（4 项：标题优先、时长接近、同步+译文加分、不改原数组/空输入/同分稳定）。
- 新增 `tests/lyricsRoute.test.js`（5 项，起临时 express 服务 + 注入 http 桩：网易云超时回退 LRCLIB 搜索、网易云正常返回且排序、取歌词失败回退 LRCLIB、取歌词成功解析译文、参数/来源校验）。
- 单测 82 → 91 项全部通过。

### 验证

- `npm run check` 通过（编码、语法、ESLint、Prettier check、91 项单测）。
- `vite build` 通过（index-DlFglSws.js 169.45 kB）。

## 2026-12-23 诊断日志上传通道（iPhone 真机排查）

目的：真机日志此前只存在手机浏览器内存里（`window.__omniTuneDiag`），用户在手机上无法方便地把日志交给开发者。新增「一键上传」通道，并保留服务端落盘文件供后续分析。

### 服务端

- 新增 `server/routes/diagnostics.js`（工厂 `createDiagnosticsRouter({ dir, now })`）：
  - `POST /api/diagnostics/upload`：接收 `{ summary, entries, clientId, meta }`，落盘 `server/temp/diagnostics/<YYYYMMDD-HHMMSS>-<8位hex>.json`（含 receivedAt / ip / userAgent / meta / summary / entries），返回 `{ success, id, fileName, bytes, entries }`；`summary` 缺失 400「缺少诊断内容」，超过 600KB 返回 413「诊断内容过大」；自动裁剪只保留最近 50 个文件。
  - `GET /api/diagnostics/list`：按文件名倒序列出已上传文件 `{ id, fileName, size, receivedAt }`。
  - `server/server.js` 挂载 `/api/diagnostics`（位于 `/api/playback-cache` 之后、`/health` 之前）。
  - `server/temp/diagnostics/` 在 `server/temp` 下，已被 `.gitignore` 忽略。

### 前端

- `src/utils/audioDiagnostics.js` 新增 `uploadDiagnosticLog(httpClient, apiBaseUrl)`：POST `${apiBaseUrl}/diagnostics/upload`，携带 `formatDiagSummary()`、最近 1500 条 `entries`、`clientId`（localStorage `omnitune_diag_client_id`，随机 12 位）与 `meta`（UA、audioSession 状态、visibility、href、mediaSession 支持）。
- `src/views/Settings.vue`「音频调试」卡：在「复制诊断日志」旁新增「上传诊断日志」按钮（`isUploadingAudioDiag` 上传中禁用并显示「上传中…」）；成功 toastSuccess「诊断日志已上传（编号 …）」，失败 toastWarning 显示服务端/网络错误文案。按钮区包在 `.audio-diag-actions` 纵向排列。

### 测试与验证

- 新增 `tests/diagnosticsRoute.test.js`（4 项：缺 summary 400、上传成功写文件并出现在 `/list`、summary 过大 413、超过 50 个裁剪旧文件）。
- `npm run check` 通过（95 项单测）；`vite build` 通过（index-Di8B0bUN.js 170.16 kB）。
- 本地实测：重启后端（区分生产/开发环境下 `node ./server`）后 `POST http://127.0.0.1:5173/api/diagnostics/upload`（经 vite 代理）200 并落盘，`GET /api/diagnostics/list` 可见；测试文件已清理。

## 2026-12-23 iOS「请求桌面网站」识别修复 + 诊断摘要增强

背景：用户 iPhone 开启「请求桌面网站」后用桌面 UA（`Macintosh; ... Version/27.2 Safari`）访问，只靠 userAgent 正则的 `isIOSDevice()` 返回 false → 所有 iOS 专属音频优化（audioSession 声明、播放缓存预热等）全部未生效，诊断摘要里 `audioSession: type=auto`。

### 改动

- 新增 `src/utils/deviceDetect.js`（纯函数，可在 Node 单测）：`isIOSDesktopModeNavigator(nav)`（`platform` 为 Mac + `maxTouchPoints > 1`）、`isIOSNavigator(nav)`（UA 命中 iPhone/iPad/iPod 或桌面模式）、`isMobileNavigator(nav)`（仅 UA，用于界面布局，桌面模式仍走桌面布局）。
- `src/config/api.js`：`isIOSDevice()` 改用 `isIOSNavigator`（覆盖桌面模式 iPhone），`isMobileDevice()` 改用 `isMobileNavigator`（行为不变），新增 `isIOSDesktopMode()` 导出。
- `src/utils/audioDiagnostics.js`：`formatDiagSummary()` 头部新增 `platform` / `touch` / `iosDetected` / `iosDesktopMode` 四行，便于判断设备识别与 UA 模式。
- 新增 `tests/deviceDetect.test.js`（4 项：普通 iPhone UA、桌面模式 iPhone、移动布局仍按 UA、缺失字段容错）。

### 验证

- `npm run check` 通过（99 项单测）。
- `vite build` 通过（index-BsZBlEBr.js 170.42 kB）。

## 2026-12-23 真机日志根因修复：播放缓存流地址相对化 + 失败重试防死循环

背景：iPhone 真机上传的诊断日志（`server/temp/diagnostics/20261223-122303-fe3480b0.json`、`20261223-122604-9b390104.json`）显示首播 5–8 秒的根因不是倍速——`setPlaybackRate` 后 `ratechange` 立即返回、无重新缓冲。真正问题：后端 `/api/playback-cache/prepare|status` 返回的 `streamUrl` 是绝对地址 `http://localhost:3001/api/playback-cache/stream/<id>`（vite dev 代理 `changeOrigin: true` 把 Host 改写成 localhost），手机访问 `localhost` 即手机自身 → `play()` 立刻 reject `NotSupportedError` → `handlePlaybackFailure` 重试时又带上旧的 `audio.playbackCacheUrl` → 0.2 秒内 44 次失败循环，直到 2.5 秒后 `fastFallback` 用 `/api/proxy/audio` 才播出来。

### 改动

- 新增 `src/utils/streamUrl.js`（纯函数）：`isLoopbackUrl`、`stripLoopbackOrigin`、`getApiOrigin`、`resolveServerStreamUrl(streamUrl, apiBaseUrl='/api')`——把回环绝对地址（localhost/127.0.0.1/0.0.0.0/::1）还原成相对路径，并把 `/api/` 前缀按 `API_BASE_URL` 映射；`blob:`/`data:`/公网绝对地址保持原样。
- `server/routes/playbackCache.js`、`server/routes/cloudMusic.js`：`buildStreamUrl` 改为返回相对路径 `/api/playback-cache/stream/<id>`、`/api/cloud-music/stream/<id>`，不再拼接请求 Host。
- `src/api/playbackCache.js`：新增 `normalizePlaybackCacheResponse`，对 `data.streamUrl` 用 `resolveServerStreamUrl(..., API_BASE_URL)` 归一化。
- `src/config/api.js`：`getAudioProxyUrl` 对回环地址不再直通，改为 `resolveServerStreamUrl(audioUrl, API_BASE_URL)`。
- `src/stores/audio.js`：`rememberOnlinePlaybackCacheReady`、`prepareOnlinePlaybackCacheCandidate`、`playAudio`（两处 `playbackCacheUrl` 读取）统一用 `resolveServerStreamUrl` 归一化并回写；`nextAudio.playbackCacheUrl` 读取加 `!nextAudio._skipPlaybackCache` 守卫。
- `src/stores/audio.js` `handlePlaybackFailure`：`canRetryWithoutPlaybackCache` 与 `canTryBufferedProxyFallback` 两条重试分支先剥离 `playbackCacheUrl`/`playbackCacheId` 再重试，并给 buffered proxy 回退加 `_bufferedProxyRetried` 标记，防止同一首歌无限重试（日志中的 44 次循环）。
- 新增 `tests/streamUrl.test.js`（5 项）。

### 验证

- `npm run check` 通过（104 项单测）；`vite build` 通过（index-BiK7NNGh.js 170.79 kB）。

## 2026-12-23 首播提速：播放缓存准备不再阻塞首播（fastFallback 立即流播）

背景：真机日志（`server/temp/diagnostics/20261223-125038-eddcdf87.json`）显示 streamUrl 相对化修复已生效（无 localhost 重试循环、倍速即时、后台 107.8 秒未中断），但从点击到出声仍有约 4.15 秒：`prepareOnlinePlaybackCache` 的 `fastFallback` 判断写在 `await waitForPlaybackCachePoll()`（固定 1200ms）之后，阈值 1500ms 要被 1200ms 的轮询粒度拖到两轮（日志 `playbackCache:fastFallback waitedMs=2506`），再加上 `play()` → `playing` 约 1.32 秒。此前版本在 iOS 在线曲上会先等 playback-cache 准备（最长 3 分钟），所以用户会感觉「以前正常、后来突然变慢」。

### 改动

- `src/stores/audio.js` `prepareOnlinePlaybackCache`：`prepare` 响应若已 `completed` 且有 `streamUrl` 直接返回缓存记录；否则拿到 `cacheId` 后若 `fastFallback`（首播、非自动切歌）立即 `return null`，不再进入 `while` 状态轮询——首播马上用原始流地址（`/api/proxy/audio`）播放，缓存由 `scheduleOnlinePlaybackCacheWarmup` 在后台继续准备并预热。删除已无用的 `IOS_PLAYBACK_CACHE_FAST_FALLBACK_MS` 常量与循环内的二次判断；`showPreparingToast` 逻辑保持（仅在非 fastFallback 路径可能触发）。
- `src/stores/audio.js`：`prepare` 响应后新增诊断打点 `playbackCache:prepare { status, cacheId }`，便于下次真机日志确认是「已缓存命中」还是「未就绪立刻流播」。

### 验证

- `npm run check` 通过（104 项单测）；`vite build` 通过（index-Dl1H-5EE.js 170.82 kB）。

## 2026-12-23 搜索联想层级修复 + 默认浅色主题

- `src/components/SearchSection.vue`：`.hero-section` 的 `z-index` 由 `1` 提到 `10`（高于 `.results-container` 的 `1`，低于 `.top-nav` 的 `20`），搜索历史/猜你想搜下拉不再被下方搜索结果列表盖住。
- `src/utils/theme.js`：`THEME_MODES` 浅色排前；新增 `DEFAULT_THEME_MODE = 'light'`，`normalizeThemeMode` 未指定时回落 `light`，`getThemeMode` 未存储时直接返回 `light`（不再跟随系统深色），`initThemeMode` 去掉系统配色监听；删除未再使用的 `hasStoredThemeMode`。
- `index.html`：`<html data-theme="light">`，`theme-color` 改 `#f8fafc`，`color-scheme` 改 `light dark`；`public/manifest.webmanifest` 的 `background_color`/`theme_color` 同步浅色；`public/sw.js` 缓存版本 `omni-tune-v4`。
- 新增 `tests/themeDefault.test.js`（3 项）。

### 验证

- `npm run check` 通过（107 项单测）；`vite build` 通过（index-BsnjDEP7.js 170.32 kB）。

## 2026-12-23 真机复测诊断：首播 1.15s、倍速即时、后台 114s 未中断 + 缓存就绪态 sessionStorage 持久化

背景：用户上传新诊断 `server/temp/diagnostics/20261223-132958-cffc3528.json`（45 条事件）。首个点击到出声 `5.70s → 6.85s = 1.15s`（此前 4.15s）：`playbackCache:prepare status=completed` 往返 370ms 直接命中缓存，`play()` → `playing` 0.77s；三次倍速切换（1→2→1.5→1）`ratechange` 均在 0–7ms 内回来，无重缓冲；两次后台累计 114.3 秒无 `audio:pause`、`lifecycle:hidden` 后无中断。

### 改动

- 新建 `src/utils/playbackCacheReadyStore.js`：`rememberOnlinePlaybackCacheReady` 的就绪记录（`{timestamp, record:{...,streamUrl}}`）持久化到 `sessionStorage`（key `omni-tune-playback-cache-ready`），带 TTL 30 分钟修剪、最多 128 条、损坏数据/隐私模式容错；导出 `prunePlaybackCacheReadyEntries` / `loadPlaybackCacheReadyEntries` / `savePlaybackCacheReadyEntries` / `clearPlaybackCacheReadyStorage` / `hydratePlaybackCacheReadyMap`。
- `src/stores/audio.js`：模块加载时 `hydrateOnlinePlaybackCacheReady()` 把未过期的记录恢复进内存 `ONLINE_PLAYBACK_CACHE_READY`；`rememberOnlinePlaybackCacheReady` / `clearOnlinePlaybackCacheReady` / 过期淘汰后同步 `persistOnlinePlaybackCacheReady()`。刷新页面后再次播放已缓存曲目可直接使用持久化的 `streamUrl`，省掉一次 `/prepare` 往返（约 370ms）；失效时仍由既有 stale-cache 剥离 + `_skipPlaybackCache` 回退链路兜底。
- 新增 `tests/playbackCacheReadyStore.test.js`（4 项）。

### 验证

- `npm run check` 通过（111 项单测，含 lint/format-check）；`vite build` 通过（index-qNNLh05s.js 171.61 kB）。

## 2026-12-23 iOS 禁用 IndexedDB 音频缓存作为播放源（真机 NotSupportedError 修复）

背景：用户上传诊断 `server/temp/diagnostics/20261223-134338-6ac6c1a0.json`（36 条事件）。点击到出声 0.70s，但首次 `play()` 使用的是 IndexedDB 音频缓存生成的 `blob:` URL，iOS Safari 立刻抛 `NotSupportedError: The operation is not supported.`（`playbackFailure: reason=playback-init-failed, errorCode=4`），约 30ms 后才由 `canRetryWithoutAudioCache` 分支删掉缓存条目并改走 `/api/playback-cache/stream/...` 成功。即每次播放已缓存曲目都会白失败一次。

### 改动

- 新建 `src/utils/audioCachePolicy.js`：`shouldUseAudioCacheForTrack(audio, { sourceUrlOverride, isIOS })` 纯函数，在原有条件（非本地、未 `_skipAudioCache`、未 `_audioCacheRetried`、无 `sourceUrlOverride`）之外新增 `!isIOS`。
- `src/stores/audio.js`：`shouldUseAudioCacheForTrack` 改为调用该纯函数并传入 `isIOS: isIOSDevice()` → iOS 上 `playAudio` 跳过 `getCachedAudioObjectUrl` 播放源、`scheduleAudioCacheWrite` 也不再写入 IndexedDB；`preCacheAutoAdvanceCandidates` 保留 iOS 的 `prepareOnlinePlaybackCacheCandidate` 预取，仅在写 IndexedDB 前用同一策略判断跳过 `cacheAudioInBackground`。`已缓存` 徽标（`useAudioCacheBadge`）逻辑不变，仍可用于非 iOS。
- 新增 `tests/audioCachePolicy.test.js`（1 项，7 个断言）。

### 验证

- `npm run check` 通过（112 项单测，含 lint/format-check）；`vite build` 通过（index-QvdOuYhD.js 171.74 kB）。

## 2026-12-23 安全与运维加固（P0+P1：SSRF 白名单、接口鉴权、限流、缓存规整）

背景：全仓库体检发现 `/api/proxy/audio` 可被用来请求任意地址（含内网）、诊断日志接口与播放缓存流无鉴权、无请求限流、无优雅停机；86 条播放缓存记录因旧绝对路径失效，缓存目录 2.6GB 超出 2GB 上限却只在完成新缓存时才裁剪。

### 改动

- **SSRF 防护**：新建 `server/utils/urlGuard.js`（`validateAudioProxyUrl` / `validateImageProxyUrl` / `validateRedirectUrl`，音频只允许 `bilivideo.com`、`bilivideo.cn`、`hdslb.com`、`edge.mountaintoys.cn`、`akamaized.net` 及其子域，可用 `ALLOWED_AUDIO_HOSTS` 追加；拒绝非 http(s)、回环/内网/元数据地址、伪造后缀）。`server/routes/proxy.js` 的 `/audio`、`/image` 改用同一校验，且 axios 配置 `beforeRedirect` 让重定向目标也必须通过白名单。
- **接口鉴权**：`server/routes/diagnostics.js` 的 `/upload`、`/list` 需要 `x-user-id`/登录会话（`resolveAuthorizedUserId({ requireUserId: true })`）；`server/routes/playbackCache.js` 的 `/stream/:cacheId` 需要 HMAC token（新建 `server/utils/streamToken.js`，密钥存 `server/temp/playback-cache-stream.key` 或 `OMNITUNE_STREAM_TOKEN_SECRET`，`buildStreamUrl` 自动附带 `?token=`，无/错 token 返回 403），前端无需改动（`resolveServerStreamUrl` 会保留 query）。
- **限流**：新建 `server/utils/rateLimit.js`（内存固定窗口，按「地址+路由前缀」计数，默认 60s；`/api/proxy/audio` 180、`/api/proxy/image` 600、`/api/diagnostics` 20、`/api/playback-cache` 120（仅 POST/DELETE）、`/api/lyrics` 60、`/api/search` 60、`/api/cloud-music` 120、`/api/download` 120，其余 300），返回 `X-RateLimit-Limit/Remaining/Reset`，超限 429 `请求过于频繁，请稍后重试`；`server/server.js` 在 `attachSessionState` 之后挂载。
- **优雅停机**：`server/server.js` 监听 `SIGTERM`/`SIGINT`，`server.close()` 后退出，超时（`SHUTDOWN_GRACE_MS`，默认 8000ms）强制退出。
- **日志降噪**：`server/providers/bilibili.js` 缺 `buvid3` 的告警只在首次 warn，之后降为 debug。
- **播放缓存规整**：`hydratePlaybackCacheRecord` 在旧绝对路径不存在时按 `cacheId` 用 `buildPlaybackPath`/`buildSourcePath` 重算（复活换机器/换目录后的缓存）；启动时执行一次 `prunePlaybackCache()`，并每 30 分钟（`OMNITUNE_PLAYBACK_CACHE_GC_INTERVAL_MS`）定时裁剪；`toPublicPlaybackCacheRecord` 的 `streamUrl` 现在带 token（相对路径）。
- **清空入口**：`server/routes/playbackCache.js` 新增 `DELETE /api/playback-cache`（需登录，返回 `remaining`/`freedBytes`）；`src/api/playbackCache.js` 新增 `clear()`；`src/views/Settings.vue` 缓存卡新增「服务端播放缓存」一块和「清空服务端缓存」按钮（confirm 后调用，toast 提示释放大小）。
- 测试：新增 `tests/urlGuard.test.js`（7）、`tests/streamToken.test.js`（3）、`tests/rateLimit.test.js`（4）、`tests/playbackCacheHydrate.test.js`（2），`tests/diagnosticsRoute.test.js` 补未登录 400 用例。

### 验证

- `npm run check` 通过（129 项单测，含 lint/format-check）；`vite build` 通过（index-BHQvzfBm.js 171.98 kB）。
- 重启后端后实测：`/api/proxy/audio?url=http://127.0.0.1:3001/health` → 400 `不支持代理内网地址`；`/api/diagnostics/list` 未登录 → 400；`/api/playback-cache/prepare`（带 `x-user-id`）返回 `completed` 且 `streamUrl` 含 `?token=`；`/stream/...` 无 token/错 token → 403，正确 token + Range → 206 `audio/mp4`；`DELETE /api/playback-cache` 未登录 → 400；状态文件 83 条全部 `completed`（路径已重写为当前目录），缓存目录由 2.6GB 裁剪到 2.0GB。

## 2026-12-23 歌单详情遮挡、播放历史弹窗、统一应用图标（用户反馈 3 项）

### 1) 歌单详情被搜索区盖住

- 根因：`src/views/Home.vue` 的 `.results-container{z-index:1}` 形成堆叠上下文，把里面的 `.playlist-detail（fixed、z-index:9999）` 锁在 z-index:1 层，而 `SearchSection` 的 `.hero-section` 是 `z-index:10`，于是搜索框/下拉压住了歌单详情的返回按钮。
- 修复：`src/views/Home.vue` 的 `<SearchSection>` 加 `v-if="!hideTopNavActions"`（与 `TopNavAccount :hide-actions` 同一条件：`activeTab==='playlists' && isPlaylistDetailOpen`），进入歌单详情时搜索区整个不渲染。

### 2) 点击歌曲信息区 → 播放历史弹窗（封面仍打开「歌曲详情」）

- 新建 `src/composables/useHistoryPanel.js`（模块级 `isHistoryPanelVisible`，`openHistoryPanel/closeHistoryPanel/toggleHistoryPanel`）与 `src/components/PlayHistoryPanel.vue`（Teleport 弹窗，桌面居中 / 手机底部抽屉，Escape 关闭，内嵌 `<PlayHistory />`，头部显示「播放历史」+ 数量）。
- `src/App.vue`：`<PlayHistoryPanel />` 常驻；`SongDetailModal` 保留，`@toggle-song-detail="showSongDetailModal = true"` 与新事件 `@open-history-panel="openHistoryPanel"` 并存。
- `src/components/PlayerBar.vue`：点击歌曲信息区（`.song-info`，含标题/歌手）改为 `$emit('open-history-panel')`（原来打开歌词）；**点击左侧旋转封面（`.cover-container`）仍 `$emit('toggle-song-detail')` 打开「歌曲详情」**；歌词页入口保留在「词」按钮。emits 新增 `'open-history-panel'`。
- `src/composables/usePlaybackShortcuts.js`：`OVERLAY_SELECTOR` 增加 `.history-panel-overlay`（弹窗打开时全局快捷键不抢键）。
- `src/components/PlayHistory.vue`：scoped 的 `.confirm-modal-overlay` / `.add-to-playlist-overlay` z-index 1000 → 10000，避免被 9000 层的播放历史/播放队列弹窗压在下面。
- `src/components/SongDetailModal.vue` 保留并恢复（曾误删后 git checkout 找回）：`Icon` 改从 `@iconify/vue/offline` 导入、补 `role="dialog" aria-modal="true" aria-label="歌曲详情"` 与关闭按钮 `aria-label="关闭"`、封面图补 `decoding="async"`。

### 3) 统一图标为 `public/Muse.png`

- `public/Muse.png` 用户给的文件实际是 JPEG 数据（1600×1600），已用 ffmpeg 转成真正的 PNG（512×512，371KB）并保留同名。
- 删除 `public/favicon.svg`、`public/icon-192.png`、`public/icon-192-round.png`、`public/icon-512.png`、`public/icon-512-maskable.png`。
- `index.html`：`<link rel="icon" type="image/png" href="/Muse.png">`、`<link rel="apple-touch-icon" sizes="512x512" href="/Muse.png">`。
- `public/manifest.webmanifest`：icons 只保留一条 `/Muse.png`（512×512、image/png、any），两个 shortcuts 的 icons 也改为 `/Muse.png`。
- `public/sw.js`：`PRECACHE_URLS` 换成 `/Muse.png`，`CACHE_VERSION` `omni-tune-v4` → `omni-tune-v5`。

### 验证

- `npx prettier --write "src/**/*.{js,vue}"` → `npm run check` 通过（129 项单测，含 lint/format-check）；`vite build` 通过（index-D78jgAwy.js 172.33 kB）；`dist/` 只剩 `Muse.png`，无旧图标引用。

### 4) 歌曲详情弹窗浅色主题颜色修正

- 用户反馈「歌曲详情」弹窗在浅色模式下颜色不对：标题/按钮区白底、下方信息区深底暗字看不清。
- 根因一：`src/style.css` 的 `html[data-theme='light'] .detail-header { background: var(--panel-bg-strong) }` 是给 PlaylistManager 歌单详情用的全局规则，但 `SongDetailModal.vue` 里也有同名 `.detail-header`，被误染成白底 → 改为 `html[data-theme='light'] .playlist-detail .detail-header` 限定作用域（同时把它从全平台 `backdrop-filter: none` 选择器里保留，不影响 PlaylistManager）。
- 根因二：`SongDetailModal.vue` 的样式全部是硬编码深色（`rgba(30,41,59,.95)` 面板底、`rgba(0,0,0,.7)` 遮罩、`rgba(255,255,255,.1)` 边框、`color: white` 等），浅色主题下文字变成深色但底仍是深色 → 全部替换为设计 token：`--overlay-backdrop`、`--panel-bg`、`--border-default`/`--border-subtle`、`--surface-1/2`/`--surface-hover`、`--text-on-accent`（主按钮文字）。
- 验证：`npm run check` 129 项通过；`vite build` 通过（index-BtgxgNSY.js 172.69 kB）。

## 2026-12-23 歌单详情页重做（头部安全区、工具栏去重、Chip 按钮）

### 背景

- 用户反馈：手机上打开歌单详情，顶部贴得太靠上（刘海/状态栏挡），按钮挤成两行且出现两个「播放全部」。

### 改动（`src/components/PlaylistManager.vue`）

- 头部拆成「返回栏 + Hero」两段：`.detail-header-bar`（返回按钮改为胶囊形，带 `aria-label="返回歌单列表"`），`.detail-hero`（封面 96px 圆角 14px 带阴影，名称最多两行 line-clamp，新增 `歌单曲目 · 总时长` meta 与描述两行截断）。
- 头部 `padding-top` 统一加 `var(--safe-area-top)`（桌面 14px+，768→10px+16，480→10px+12），任何尺寸都不再贴顶。
- 去掉歌单详情里重复的 `<PlaybackToolbar>`，改为自建 `.detail-toolbar`：主行 = 播放全部（渐变主按钮）+ 随机播放 + 排序下拉（窄屏隐藏「排序」字样），副行 = 3 个圆角 chip（编辑歌单 / 分享歌单 / 批量选择，均带图标；空歌单时只留「编辑歌单」）。
- 新增 `playlistDurationText` computed（<=0 空串；<60 分钟显示「N 分钟」；否则「H 小时 M 分钟」）。
- 歌单编辑弹窗里的封面预览改用独立类 `.playlist-edit-cover-preview`（不再误用详情页 96px 的 `.detail-cover`）。
- `src/utils/iconifyIcons.js` 追加离线图标 `share-variant`、`checkbox-multiple-marked-outline`（共 83 个）。

### 验证

- `npx prettier --write src/components/PlaylistManager.vue src/utils/iconifyIcons.js` → `npm run check` 129 项通过；`vite build` 通过（index-pqFvWFuH.js 173.33 kB gzip 59.16）。
- Playwright（420×800，dev 5173）实测：进入「我的歌单 → 测试歌单」，搜索框不再盖住详情，返回按钮/封面/标题/工具栏/空态均正常显示。

## 2026-12-23 分类入口可发现性 + 我的歌单拖拽重写 + 按压反馈

### 1) 移动端「内容分类」入口与抽屉

- 用户反馈：手机上的分类切换条（`播放历史 ∨`）看不出可以展开。`src/views/Home.vue`：
  - `.tabs-mobile-trigger` 改成三段式：左侧渐变底图标 + 中间「当前分类」小字与分类名 + 右侧「切换 ▾」胶囊（`aria-haspopup="dialog"`、`:aria-expanded`）。
  - `NAV_TABS` 每项新增 `desc` 说明（如「最近播放过的歌曲」）；`.nav-sheet` 头部改为「内容分类 / 选择一个分类查看内容」；`.nav-sheet-item` min-height 56、图标 36px、双行文案、当前项 `aria-current="page"` + 蓝色边框 + ✓。
  - 768/480 断点同步收紧尺寸。
- 480 以下 `.tabs-mobile-trigger` padding 9/10、label 14px。

### 2) 我的歌单拖拽排序重写（`src/components/PlaylistManager.vue`）

- 旧实现：固定 `itemHeight=60` 估算换位 + 实时 splice + `TransitionGroup` 0.4s 过渡 + 容器「按住拖动滚动」抢事件，导致跟手性差、跳位。
- 新实现：`pointerdown`（`setPointerCapture`）+ `pointermove` 动态测量各项 `getBoundingClientRect()`（`measurePlaylistItemSlots`），被拖项 `translate3d(0, dy, 0) scale(1.03)` 跟随指针，其余项按 `computeReorderShifts` 平移让位；松手时 `reorderByDrop` 一次性落位并 `savePlaylists()`；拖动中列表项 `pointer-events:none`、`transition: transform .18s`；拖动结束后 120ms 内抑制误触 `openPlaylist`；删除容器上的 `startDragPlaylist/onDragPlaylist/endDragPlaylist` 与 `cursor: grab`；`.drag-handle` 加 `touch-action: none`。
- 新增纯函数 `src/utils/listReorder.js`（`resolveDropIndex` / `computeReorderShifts` / `reorderByDrop`）+ `tests/listReorder.test.js` 4 项。

### 3) 按压反馈

- `src/style.css`：`.toolbar-btn:active:not(:disabled) { transform: scale(0.97) }`、`.toolbar-chip:active:not(:disabled) { transform: scale(0.96) }`；全局 `prefers-reduced-motion` 规则已覆盖。

### 其他

- `src/components/SongDetailModal.vue` 删除未使用的 `Teleport` 导入（lint warning 清零）。

### 验证

- `npx prettier --write "src/**/*.{vue,js,css}" "tests/*.js"` → `npm run check` 133 项通过（lint 0 error 0 warning）；`vite build` 通过（index-9AnKEQBx.js 173.49 kB gzip 59.21）。
- Playwright（420×800，dev 5173）：分类触发条与抽屉截图正常；在我的歌单用 PointerEvent 模拟拖拽（pointerdown → move +90 → up）确认拖拽中让位位移与松手后顺序变化写入正确。

## 2026-12-23 通行密钥（Passkey / WebAuthn）注册与登录 + 鉴权只信 session

### 背景

- 用户需要「每个人都是自己的个体」的账号体系（此前只有 B 站扫码登录）；个人主体短信签名难过，最终选定 Passkey/WebAuthn（纯免费、无密码、支持指纹/面容/设备锁）。

### 服务端

- 依赖：`server/` 新增 `@simplewebauthn/server@^14.2.1`（`engines.node >= 22`），根 `package.json` 新增 `@simplewebauthn/browser@^14.2.0`。
- 新建 `server/utils/passkeyStore.js`（CommonJS，JSON 文件 `server/user-data/passkeys.json`，已被 .gitignore）：`createUser`（uid=`u`+12hex，邮箱重复报 `该邮箱已绑定其他账号，请换一个邮箱或直接登录`）、`toPublicUser`（`{uid,mid,id,email,username,avatar,level:1,isVip:false,accountType:'passkey'}`）、`listCredentialsByUser`/`getCredentialById`/`saveCredential`/`updateCredentialCounter` 等；头像为内联 SVG 渐变首字母 data URL。
- 新建 `server/routes/auth.js`：`GET /api/auth/me`、`POST /api/auth/logout`、`POST /api/auth/register/options`（未登录=新建用户，已登录=给当前用户追加设备；`residentKey:'required'`、`authenticatorAttachment:'platform'`）、`POST /api/auth/register/verify`、`POST /api/auth/login/options`（可选 `email` → 带 `allowCredentials`）、`POST /api/auth/login/verify`。challenge 暂存在 `req.omniTuneSession.pendingPasskey`（`mode/challenge/uid/rpID`），校验通过后写 `req.omniTuneSession.userInfo` 并 `persistSessionState`。RP 配置：`PASSKEY_RP_ID` / `PASSKEY_ORIGINS` 环境变量可覆盖，默认按请求 `Origin` 推导。
- `server/server.js`：挂载 `/api/auth`；CORS `allowedHeaders` 与手写头去掉 `x-user-id`，只留 `Content-Type, Authorization, Range`。
- `server/utils/rateLimit.js`：`/api/auth` 60 次/分钟。
- `server/utils/sessionState.js`：会话记录加 `pendingPasskey` 字段（序列化/清理条件同步放宽）。
- `server/utils/requestUser.js`：**删除 `getHeaderUserId`，鉴权只信服务端 session**；未登录返回 `请先登录账号`（原 `缺少用户ID`）。
- 前端 `src/api/userData.js`、`download.js`、`cloudMusic.js`、`playbackCache.js` 全部删除 `x-user-id` 请求头，只靠 `withCredentials` 带 cookie。

### 前端

- 新建 `src/api/auth.js`（`authApi`：getSession / logout / getRegisterOptions / verifyRegistration / getLoginOptions / verifyLogin）。
- 重写 `src/components/BilibiliLoginModal.vue`：标题「登录 Omni-Tune」，两个 tab —— 「通行密钥」（默认，`mdi:fingerprint`：昵称/邮箱输入 + 「使用通行密钥登录」/「注册新账号」按钮，`browserSupportsWebAuthn()` 不支持时提示需 HTTPS 或 localhost 并引导用 B 站扫码）与「B 站扫码」（原逻辑保留）。`startRegistration({ optionsJSON })` / `startAuthentication({ optionsJSON })`，取消/超时显示「已取消设备验证」。
- `src/views/Home.vue`：`fetchUserInfo` 先查 `/api/auth/me`，未登录再查 `/api/bilibili/user-info`（兼容旧 B 站会话）；`confirmLogout` 先 `POST /api/auth/logout` 再 `POST /api/bilibili/logout`。
- `src/utils/iconifyIcons.js` 新增 `fingerprint`、`account-plus-outline`、`account-key-outline`、`email-outline`（共 88 个离线图标）。

### 测试

- 新增 `tests/passkeyAuth.test.js`（6 项：/me 未登录、register/options 创建用户与邮箱重复/非法邮箱、login/options 与无效凭据 400、无 pending 流程 400、注册校验失败不建凭据）；`tests/diagnosticsRoute.test.js` 改为用中间件注入 session，并新增「仅带 x-user-id 不能通过鉴权」。

### 验证

- `npx prettier --write` → `npm run check` 139 项全部通过（lint 0 error 0 warning）；`vite build` 通过（BilibiliLoginModal 34.08 kB gzip 12.16）。
- 重启后端（pid 29276）后 curl 冒烟：`/api/auth/me` → `{success:false,isLoggedIn:false}`；`/api/auth/login/options` 返回 `rpId:"localhost"` + challenge；`/api/auth/register/options` 返回完整 `PublicKeyCredentialCreationOptionsJSON`（rp/Omni-Tune、user、pubKeyCredParams、authenticatorSelection residentKey required）；`/api/diagnostics/list` 未登录 → `请先登录账号`。

### 修复（同日）

- 用户实测反馈「已保存通行密钥」但点登录提示「该设备的 Passkey 尚未在此站点注册」。
- 根因：`generateRegistrationOptions` 用 `userVerification: 'preferred'`，而 `@simplewebauthn/server` 的 `verifyRegistrationResponse` / `verifyAuthenticationResponse` 默认 `requireUserVerification: true`，Windows Hello / Microsoft 密码管理器返回的断言 UV 标志为 false → 注册校验失败，凭据没写进 `passkeys.json`（账号已建、credentials 为空），随后登录必然找不到。
- 修复：`server/routes/auth.js` 两处校验加 `requireUserVerification: false`（与 options 的 `preferred` 对齐）；`/register/options` 遇到同邮箱但无凭据的「孤儿账号」时复用并更新昵称，不再报「该邮箱已绑定其他账号」。
- 体验：`/login/verify` 找不到凭据时返回 `code: 'credential_not_registered'` + 明确提示「请点注册新账号用同一邮箱完成一次注册」；`BilibiliLoginModal.vue` 对该 code 显示引导文案。
- 测试：`tests/passkeyAuth.test.js` 补「孤儿账号同邮箱重试复用同一 uid」用例，重复邮箱用例改为先 `saveCredential` 再断言 400；`credential_not_registered` 断言同步。
- 验证：`npm run check` 139 通过；`vite build` 通过；后端重启（pid 7772）；`POST /api/auth/register/options`（同邮箱）→ 200 复用 uid `u3f2027779562`、`isNewUser:false`、昵称更新为「鱼」并修复此前写入乱码的昵称。

## 2026-12-23 通行密钥跨设备：配对码绑定 + 域名隔离

### 背景

- WebAuthn 只在安全上下文（HTTPS / localhost）可用，且凭据绑定到 RP ID；用户在 `localhost` 注册的 Passkey 在手机（局域网 IP + http）或其他域名上无法登录，同邮箱再注册又会被「该邮箱已绑定其他账号」拦住。

### 服务端

- 新建 `server/utils/pairingCodes.js`：内存态 6 位配对码（`PAIRING_CODE_TTL_MS` 默认 10 分钟、`PAIRING_CODE_COOLDOWN_MS` 默认 15 秒、`MAX_ACTIVE_CODES = 200`），导出 `createPairingCode` / `peekPairingCode` / `consumePairingCode` / `resetPairingCodesForTest` / `countActivePairingCodes`。
- `server/routes/auth.js`：新增 `POST /api/auth/pairing-code`（需登录，返回 `{ code, expiresAt, ttlMs }`）；`/register/options` 支持 `pairingCode`（复用配对账号并跳过邮箱查重 / `createUser`，响应带 `paired: true`）；`/register/verify` 成功后 `consumePairingCode`，提示文案区分「已通过配对码绑定本设备」；`/login/options` 的 `allowCredentials` 与 `/register/options` 的 `excludeCredentials` 都只包含当前 RP ID 的凭据（`credentialsForRp`）；`/login/verify` 遇到凭据域名不匹配返回 `code: 'credential_domain_mismatch'` 并提示用配对码绑定。
- `server/utils/passkeyStore.js`：`saveCredential` 新增并持久化 `rpID` 字段。

### 前端

- `src/api/auth.js`：新增 `createPairingCode()`。
- `src/views/Settings.vue`：新增「设备配对」卡（`key="pairing"`）——生成/重新生成 6 位配对码、倒计时（`pairingCountdown` / `pairingCountdownText`，每分钟秒数实时刷新）、复制按钮；未登录时禁用并提示。
- `src/components/BilibiliLoginModal.vue`：通行密钥面板新增「配对码（可选，把本设备加入已有账号）」输入（`#passkey-pairing`，`inputmode="numeric"`、`maxlength="6"`），注册时随 `getRegisterOptions` 提交；`handlePasskeyError` 对 `credential_domain_mismatch` 显示引导文案。

### 测试

- 新增 `tests/pairingCode.test.js`（5 项）：配对码生成/校验/一次性消费与空值、未登录不能生成配对码、用配对码在新设备注册复用原账号且不新增用户、无效配对码 400 且不创建账号、跨域名凭据登录返回 `credential_domain_mismatch`。

### 验证

- `npx prettier --write` → `npm run check` **144 项全部通过**（lint 0 error 0 warning）；`vite build` 通过（BilibiliLoginModal 34.34 kB gzip 12.42，Settings 26.83 kB）。
- 后端重启（pid 7772 → 16508）后 curl 冒烟：`POST /api/auth/pairing-code` 未登录 → 401；`POST /api/auth/login/options` 带 `Origin: https://muse.jdyun.fun` → `rpId: "muse.jdyun.fun"`（按 Origin 自动推导 RP ID 正常）。

## 2026-12-24 修复：服务器部署后首播慢/失败的根因（B 站 412 风控）

**现象**：部署到公网服务器后，点击播放要等很久才出声甚至失败（本机一切正常）。

**根因**：服务器出口 IP 未登录时调用 `api.bilibili.com/x/web-interface/view` / `playurl` 被 B 站风控返回 **HTTP 412**（`request was banned`）。原代码只在「用户已登录且 Cookie 缺 buvid3」时才补 buvid3，未登录请求完全不发 Cookie → `/api/audio/url` 恒失败 → 前端重试 3 次（0.5s/1s 退避）+ 播放失败后自动下载回退再失败 + 自动切下一首，形成数秒等待。

**修复**（`server/providers/bilibili.js`）：

- 新增 `ensureFingerprint()`：首次需要时请求官方 `x/frontend/finger/spi` 获取真实 `buvid3/buvid4`，24 小时内存缓存，并发请求合并为一次；失败退化为随机格式 `XY...infoc`。
- `withFingerprint()` 统一补齐：任何请求（包括未登录）Cookie 里没有 `buvid3=` 时自动附加。
- `resolveCookie()` 兜底读取 `process.env.BILIBILI_COOKIE`（此前该环境变量代码里 0 引用）。
- `search / getVideoInfo / getAudioUrl / getAudioUrlByAid` 请求前都先 `await ensureFingerprint()`。
- 新增 `tests/bilibiliProvider.test.js` 5 项（匿名带指纹、指纹只取一次、补齐/保留用户 Cookie、环境变量兜底、失败退化随机格式）。

**验证**：`npm run check` 137 tests pass；服务器实测 `/api/audio/url` 从 412 失败变为 `success:true`，`/api/proxy/audio?mode=stream` 返回 206（ttfb 0.16s）。

## 2026-12-24 手机端首播提速：移动端选小体积音轨 + 回退不再整文件下载

**背景**：412 修复后电脑端正常，手机端仍明显偏慢。实测根因有两条：

1. 公网服务器出口带宽只有 ~525–590 KB/s（~4.7 Mbps，并行连接不叠加）；而 `pickPreferredDashAudio` 按带宽打分总是选最大的音轨 `30280`（6.1 MB，3 条音轨分别是 30280=6.1 MB / 30232=3.1 MB / 30216=1.6 MB），整首下载需要 11 秒以上。
2. 手机上只要播放出错，`handlePlaybackFailure` 的两条回退（`canRetryWithoutPlaybackCache`、`canTryBufferedProxyFallback`）都用 `forceProxyMode: 'buffer'` 整文件下载，必须等整个文件下完才开始出声（~11 秒），且失败后还会自动切下一首重复这一过程。

### 服务端

- `server/providers/bilibili.js`：新增 `MIN_MOBILE_AUDIO_BANDWIDTH = 96000`；`pickPreferredDashAudio(audioList, options)` 增加 `preferLowBandwidth` 分支——先取 Safari 兼容候选（无则全部），再筛 `bandwidth >= 96000`（无则退回全部），取其中带宽最小的一条；桌面端保持原「带宽越大越好」评分。`getAudioUrl` 的缓存键增加第 4 段 `mobile|full`，避免移动端与桌面端互相命中。
- `server/routes/audio.js`：新增 `MOBILE_UA_PATTERN = /Android|iPhone|iPad|iPod|Mobile|HarmonyOS|OpenHarmony/i`，`/api/audio/url` 按 UA 或 `?mobile=1` 判定 `isMobileClient`，传给 provider。
- `server/routes/proxy.js`：`normalizeAudioContentType` 把 `video/mp4` 也归一为 `audio/mp4`（B 站 mcdn 常把音频流标成 video/mp4，iOS Safari `<audio>` 对其 Range 行为不稳）。

### 前端

- `src/api/bilibili.js`：`getAudioUrl(bvid)` 在移动端（`isMobileDevice() || isIOSDevice()`）时带 `mobile: 1` 参数。
- `src/stores/audio.js`：`handlePlaybackFailure` 的 `canRetryWithoutPlaybackCache` 与 `canTryBufferedProxyFallback` 两处回退把 `forceProxyMode: 'buffer'` 改为 `'stream'`（流式起播，不再整文件下载后才出声）。

### 测试与验证

- `tests/bilibiliProvider.test.js` 新增 2 项：移动端选到 `30232.m4s`（3.1 MB）而桌面端仍选 `30280.m4s`；移动端与桌面端音频 URL 缓存互相独立（共 7 项）。
- `npx prettier --write` → `npm run check` **139 tests pass**（lint 0 error 0 warning）→ `vite build` 通过（index-yj4anILd.js 158.50 kB gzip 53.69）。
- 清理了排查期间在仓库根目录产生的 21 个 `tmp-*` 临时文件。
