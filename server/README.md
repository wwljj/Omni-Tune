# B站音频播放器 - 后端服务

## 安装依赖

```bash
cd server
npm install
```

## 配置环境变量

创建 `.env` 文件并配置：

```env
PORT=3001
BILIBILI_COOKIE=your_cookie_here
```

## 启动服务

```bash
# 开发模式（自动重启）
npm run dev

# 生产模式
npm start
```

## API接口

### 搜索接口

```
GET /api/search?keyword=关键词&page=1&limit=20
```

### 获取音频URL

```
GET /api/audio/url?bvid=BV号
```

### Cookie管理

```
POST /api/cookie/set
GET /api/cookie/get
DELETE /api/cookie/clear
```

## 架构说明

- **前端 (Vue3)**: 只负责UI，请求Node.js后端接口
- **后端 (Node.js)**: 使用完美伪造的Headers发起真实请求到B站API
- **Headers伪造**: 完整复制浏览器的Headers，包括User-Agent、Referer、Cookie等
- **Cookie管理**: 支持用户导入Cookie，提高访问成功率
