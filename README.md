# Omni-Tune

一个基于 `Vue 3 + Vite + Pinia` 的 B 站音频播放器，带独立 `Express` 后端，支持搜索、在线播放、歌词、下载、本地音乐、收藏、歌单、播放历史和云端同步。

## 功能概览

- B 站音频搜索与播放
- 歌词搜索、解析、缓存；双语歌词（LRC `[译]` 标记）与歌词偏移微调（`Shift + ←/→`，步长 0.1 秒）
- 下载队列、重命名、删除、播放已下载音频；已缓存音频在搜索/列表显示离线徽标
- 本地音乐导入与 IndexedDB 持久化
- 收藏、歌单（分享导入/导出文本、拖拽排序、排序模式）、播放历史
- 播放队列面板、睡眠定时（30/60/90 分钟 / 播完本曲）
- 暗/亮主题、封面取色跟随、PWA（离线壳缓存、安装引导、manifest shortcuts）
- 键盘快捷键（空格、`←/→`、`↑/↓`、`?`；歌词页内 `Shift+←/→`），帮助面板
- 播放失败自动降级与一键重试、播放进度续播（5 秒阈值）
- 数据备份 JSON 导出/导入（支持「合并导入」与「覆盖恢复」）
- 账号登录：B 站扫码登录（推荐）与邮箱 + 密码账号登录
- 用户数据同步
- 移动端音频代理与 iOS 播放兼容（`audioSession.type='playback'`、Media Session、倍速保真、首播快退）
- 完整离线图标集（`@iconify/vue/offline` + 内置 mdi 图标）

## 技术栈

- 前端：`Vue 3`、`Vite 8`、`Pinia`、`Vue Router`、`axios`
- 后端：`Node.js`、`Express`
- 其他：`@iconify/vue`、`qrcode.vue`、`opencc-js`

## 目录结构

```text
.
├─ public/                静态资源与运行时配置模板
├─ scripts/               辅助脚本
├─ server/                后端服务
│  ├─ routes/             API 路由
│  ├─ providers/          B 站数据抓取逻辑
│  ├─ downloads/          下载文件目录
│  ├─ temp/               下载状态目录
│  └─ user-data/          用户同步数据目录
├─ src/
│  ├─ api/                前端 API 封装
│  ├─ components/         通用组件
│  ├─ composables/        组合式逻辑
│  ├─ config/             前端配置
│  ├─ stores/             Pinia 状态管理
│  ├─ utils/              工具函数
│  └─ views/              页面级组件
├─ .env.example           后端环境变量示例
├─ .env.development       前端开发环境变量
├─ .env.production        前端生产构建变量
├─ index.html             前端入口
├─ package.json           根脚本与依赖
└─ README.md              项目说明
```

## 环境要求

- `Node.js >= 20.19.0`
- 建议 `npm 10+`

## 安装与启动

安装依赖：

```bash
npm install
```

启动前端开发服务：

```bash
npm run dev
```

启动后端开发服务：

```bash
npm run dev:server
```

生产构建：

```bash
npm run build
```

生产启动：

```bash
npm start
```

健康检查：

```bash
curl http://127.0.0.1:3001/health
```

## 根目录脚本

```bash
npm run dev            # 前端开发服务（Vite）
npm run dev:server     # 后端开发服务（nodemon）
npm run build          # 生产构建
npm run preview        # 预览构建产物
npm start              # 启动后端并托管 dist
npm run check          # 编码检查 + 语法检查 + ESLint + Prettier check + 单元测试
npm run verify         # check 并额外执行生产构建
npm run lint           # ESLint
npm run lint:fix       # ESLint --fix
npm run format         # Prettier 写入格式化
npm run format:check   # Prettier 只检查
npm test               # node --test tests/
npm run check:encoding # 仅编码检查
npm run check:syntax   # 仅语法检查
npm run install:server # 安装后端依赖
```

## API 地址配置

当前前端统一以 `API_BASE_URL` 作为请求前缀，优先级如下：

1. `dist/runtime-config.js` 里的运行时配置
2. `VITE_API_BASE_URL`
3. 默认值 `/api`

### 开发环境

- 浏览器默认请求 `http://localhost:5173/api/*`
- Vite 会把 `/api/*` 代理到 `VITE_API_PROXY_TARGET`
- 默认代理目标是 `http://localhost:3001`

示例：

```env
# .env.development
VITE_API_BASE_URL=/api
VITE_API_PROXY_TARGET=http://localhost:3001
```

### 生产环境

单域部署时可直接保持相对路径：

```env
# .env.production
VITE_API_BASE_URL=/api
```

如果构建时就要固定到独立 API 域名：

```env
VITE_API_BASE_URL=https://api.example.com/api
```

### 运行时配置

如果你已经构建完成，想在服务器上直接切换 API 地址而不重新打包，修改：

```text
dist/runtime-config.js
```

示例：

```js
window.__OMNI_TUNE_CONFIG__ = {
  apiBaseUrl: 'https://api.example.com/api',
}
```

默认模板位于：

```text
public/runtime-config.js
```

## 后端环境变量

后端仅读取：

```text
server/.env
```

示例：

```env
PORT=3001
BILIBILI_COOKIE=
ALLOWED_ORIGINS=
```

完整变量列表与说明见根目录的 [`.env.example`](./.env.example)（复制为 `server/.env` 后按需修改，所有项都有默认值）。常用项：

- `PORT`：Express 服务端口，默认 `3001`
- `BILIBILI_COOKIE`：后端请求 B 站接口时使用的 Cookie
- `ALLOWED_ORIGINS`：允许跨域携带 Cookie 的来源列表（逗号分隔，例如 `https://music.jdyun.fun,https://www.jdyun.fun`）。未配置时，`*.jdyun.fun` 域名和本地开发地址（`localhost`/`127.0.0.1` 的 5173/4173/3001 端口，仅非生产环境）允许；同源请求与无 `Origin` 的请求始终允许。
- `ALLOWED_AUDIO_HOSTS`：音频代理额外允许的域名后缀（默认已内置 B 站 CDN 域名）
- `JSON_BODY_LIMIT` / `URLENCODED_BODY_LIMIT`：请求体上限，默认 `2mb` / `512kb`
- `RATE_LIMIT_MAX` / `RATE_LIMIT_WINDOW_MS`：通用限流，默认 `300` 次 / `60` 秒
- `SHUTDOWN_GRACE_MS`：优雅停机宽限，默认 `8000`
- `OMNITUNE_PLAYBACK_CACHE_MAX_ENTRIES` / `OMNITUNE_PLAYBACK_CACHE_MAX_BYTES` / `OMNITUNE_PLAYBACK_CACHE_GC_INTERVAL_MS`：服务端播放缓存（默认 500 条 / 2GB / 30 分钟 GC）
- `OMNITUNE_STREAM_TOKEN_SECRET`：播放流访问令牌密钥（不填则自动生成并保存到 `server/temp/`）
- `OMNITUNE_ACCOUNT_STORE_FILE`：邮箱账号存储文件（默认 `server/user-data/accounts.json`）

## 运行时文件与目录

后端运行过程中会读写这些位置：

- `server/.cookie`：保存导入或扫码登录后的 Cookie
- `server/downloads/`：下载的音频文件
- `server/temp/`：下载状态、会话记录与任务恢复信息
- `server/user-data/`：用户同步数据与邮箱账号（`accounts.json`）

部署前建议确保以下目录存在且有写权限：

```bash
mkdir -p server/downloads server/temp server/user-data
```

## 开发说明

### Vite 开发服务

- 监听地址：`0.0.0.0`
- 端口：`5173`
- 当前额外白名单：`qq781732825.gicp.net`、`muse.jdyun.fun`

如果你通过其他域名访问开发环境，需要把域名加到 `vite.config.js -> server.allowedHosts` 后再重启开发服务。

### 关键前端模块

- `src/views/Home.vue`：搜索、登录、同步、标签页切换
- `src/components/TopNavAccount.vue`、`src/components/SearchSection.vue`：顶部账号区/用户菜单、搜索框与搜索历史
- `src/components/PlayerBar.vue`、`src/components/MiniPlayer.vue`：播放控制（进度条拖动、失败重试条）
- `src/components/DownloadList.vue`：下载列表与管理
- `src/components/PlaylistManager.vue`：歌单管理（分享/导入）
- `src/components/LocalMusic.vue`、`src/components/PlayQueuePanel.vue`、`src/components/LyricsPage.vue`：本地音乐、队列面板、歌词页
- `src/components/CloudMusicPanel.vue`：云端音乐列表（虚拟化、排序）
- `src/composables/`：`useDragSort`（拖拽排序）、`useVirtualList`（长列表虚拟化）、`usePlaybackSortOrder`、`usePlaybackShortcuts`、`useSleepTimer`、`useQueuePanel`、`useAudioCacheBadge` 等
- `src/stores/audio.js`：播放、历史、收藏、队列、失败保护、离线预取
- `src/utils/iconifyIcons.js`：离线图标集合（配合 `@iconify/vue/offline`）

### 问题排查

- 需要临时关闭 `audioSession.type='playback'` 时，在 URL 加 `?audioSession=0` 或在 localStorage 写入 `omnitune_disable_audio_session=1`
- 无法出声时优先看浏览器控制台与后端日志；在线曲默认走代理流（`/api/proxy/stream`）

### 账号登录

- B 站扫码（推荐）：登录弹窗 → 「B 站扫码」→ 用 B 站 App 扫码，即可同步该 B 站账号的歌单、收藏、播放历史
- 邮箱 + 密码：登录弹窗 → 「邮箱密码」→ 填邮箱与密码（至少 8 位）→ 「注册新账号」创建账号，之后用「登录」进入
- 两台设备同步同一个邮箱账号：直接登录同一个邮箱即可；密码只保存在服务端（scrypt 哈希），不会明文存储

### 关键行为

- 自动同步间隔：`2 分钟`
- 音频 URL 缓存：`5 分钟`
- 下载最大并发：`3`
- 二维码有效期：`5 分钟`
- 搜索接口前端单次请求：`20` 条
- 搜索最多抓取：`3` 页

## 部署说明

### 推荐方案：单域部署

推荐结构：

- 前端构建到 `dist/`
- `server/server.js` 直接托管 `dist/`
- Nginx 或宝塔反代到 `127.0.0.1:3001`

优点：

- 前后端同域
- 默认直接走 `/api`
- 下载文件、页面资源、接口都由同一 Node 服务提供

部署步骤：

```bash
npm install
npm run build
npm start
```

如果使用 PM2：

```bash
pm2 start npm --name omni-tune -- start
pm2 save
```

Nginx 或宝塔反向代理目标：

```text
http://127.0.0.1:3001
```

### 分域部署

适用场景：

- 前端静态文件部署在一个域名
- 后端 API 部署在另一个域名或端口

建议流程：

1. 执行 `npm run build`
2. 部署 `dist/` 到前端站点
3. 启动后端 `npm start`
4. 编辑 `dist/runtime-config.js`
5. 将 `apiBaseUrl` 指向独立 API 地址

示例：

```js
window.__OMNI_TUNE_CONFIG__ = {
  apiBaseUrl: 'https://api.example.com/api',
}
```

### 宝塔部署

最简流程：

1. 上传整个项目到服务器
2. 执行 `npm install`
3. 配置 `server/.env`
4. 执行 `npm run build`
5. 使用 `npm start` 启动
6. 反向代理到 `127.0.0.1:3001`
7. 开启 HTTPS

## 发布流程

1. 确认工作区改动均可提交（`git status`），不要提交 `dist/`、`server/downloads/`、`server/temp/`、`server/user-data/`、`server/.cookie` 等运行时产物
2. 本地执行 `npm run verify`（编码检查 → 语法检查 → ESLint → Prettier check → 单元测试 → 生产构建）
3. 打标签并推送：

```bash
npm version patch   # 或 minor / major
npm run build
git push --follow-tags
```

4. 服务器拉取代码后执行 `npm install && npm run build && (pm2 restart omni-tune 或 npm start)`
5. 验证 `curl http://127.0.0.1:3001/health` 以及页面能否正常播放

说明：`package.json` 的 `version` 会通过 Vite `define` 注入为 `__APP_VERSION__`，设置页/页脚显示该版本号。

### CI

仓库内置 `.github/workflows/ci.yml`：每次 push/PR 执行 `npm ci`、`npm run check` 与 `npm run build`（Node 22）。

本地与 CI 使用同一套命令，差异只在于 CI 不写入缓存产物。

## 移动端访问

局域网调试时：

1. 保证手机和电脑在同一网络
2. 启动前端和后端
3. 使用电脑局域网 IP 访问 `http://你的IP:5173`

如果无法访问，优先检查：

- Vite 是否正常监听 `0.0.0.0`
- 后端是否正常运行
- 防火墙是否放行 `5173` 和 `3001`

## API 概览

- `GET /api/search`
- `GET /api/audio/url`
- `POST /api/cookie/set`
- `GET /api/cookie/get`
- `DELETE /api/cookie/clear`
- `GET /api/bilibili/user-info`
- `POST /api/bilibili/logout`
- `GET /api/bilibili/qrcode`
- `GET /api/bilibili/check-login`
- `GET /api/auth/me`
- `POST /api/auth/logout`
- `POST /api/auth/register`
- `POST /api/auth/login`
- `POST /api/download/add`
- `GET /api/download/status/:taskId`
- `GET /api/download/list`
- `DELETE /api/download/cancel/:taskId`
- `DELETE /api/download/clear`
- `GET /api/download/files`
- `PUT /api/download/title/:taskId`
- `DELETE /api/download/delete/:taskId`
- `GET /api/proxy/image`
- `GET /api/proxy/audio`
- `GET /api/lyrics/search`
- `GET /api/lyrics/get`
- `POST /api/lyrics/parse`
- `GET /api/user-data/sync`
- `POST /api/user-data/sync`
- `POST /api/user-data/play-history`
- `POST /api/user-data/playlists`
- `POST /api/user-data/favorites`
- `POST /api/user-data/downloads`
- `DELETE /api/user-data/play-history/:id`
- `DELETE /api/user-data/play-history`
- `DELETE /api/user-data/favorites/:id`
- `DELETE /api/user-data/favorites`
- `GET /health`

## 常见问题

### 页面能打开，但接口异常

优先检查：

- 后端 `3001` 是否正常监听
- 反向代理目标是否正确
- `runtime-config.js` 中的 API 地址是否填错
- 浏览器控制台与后端日志是否有报错

### 页面是 HTTPS，但下载音频失败

优先检查：

- 是否通过反向代理访问后端
- 反代是否指向 `127.0.0.1:3001`
- Node 服务是否已经更新到最新代码并重启

### 开发环境提示 host 不允许

处理方式：

- 把域名加入 `vite.config.js -> server.allowedHosts`
- 重启 `npm run dev`

### 旧下载记录地址仍然指向 localhost

这通常是历史本地缓存数据导致的。可尝试：

- 清理浏览器本地站点存储
- 重新同步下载列表

### 构建失败

建议顺序：

```bash
npm install
npm run build
```

### 手机无法访问或无法播放

优先检查：

- 手机和电脑是否在同一网络
- 防火墙是否拦截 `5173` 或 `3001`
- 后端服务是否正常
- 音频代理接口是否可访问
