import test from 'node:test'
import assert from 'node:assert/strict'
import { loadSrcModule, createTempDir } from './helpers.js'

const installMemoryStorage = () => {
  const store = new Map()
  globalThis.localStorage = {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v)),
    removeItem: (k) => store.delete(k),
    key: (i) => [...store.keys()][i] ?? null,
    get length() {
      return store.size
    },
    clear: () => store.clear(),
  }
  return store
}

const store = installMemoryStorage()
const cacheDir = createTempDir()
const backup = await loadSrcModule('src/utils/dataPortability.js', cacheDir)

test('buildBackupPayload 生成合法备份并带 app 标识', () => {
  const payload = backup.buildBackupPayload()
  assert.equal(payload.app, 'omni-tune')
  assert.equal(payload.schemaVersion, 1)
  assert.ok(Array.isArray(payload.data.favorites))
  assert.ok(payload.exportedAt)
})

test('parseBackupText 拒绝无效内容', () => {
  assert.equal(backup.parseBackupText('').ok, false)
  assert.equal(backup.parseBackupText('not json').ok, false)
  assert.equal(backup.parseBackupText('{"app":"other"}').error, '不是 Omni-Tune 导出的备份文件')
  assert.equal(backup.parseBackupText('{"app":"omni-tune"}').ok, false)
})

test('serialize → parse 往返一致', () => {
  const payload = backup.buildBackupPayload()
  const parsed = backup.parseBackupText(backup.serializeBackupPayload(payload))
  assert.equal(parsed.ok, true)
  assert.deepEqual(parsed.payload.data, payload.data)
})

test('applyBackupPayload 恢复数据并写回 localStorage', () => {
  store.clear()
  const payload = {
    app: 'omni-tune',
    schemaVersion: 1,
    data: {
      favorites: [{ id: 'bv1', title: 'la vie', artist: 'a' }],
    },
    preferences: {
      'lyrics-offset-ms': 500,
      'bili-audio-play-queue': [{ id: 'q1', title: 'q' }],
    },
  }
  const result = backup.applyBackupPayload(payload, {})
  assert.equal(result.ok, true)
  assert.equal(result.summary.favorites, 1)
  assert.equal(result.summary.playQueue, 1)
  assert.equal(store.get('lyrics-offset-ms'), '500')
  assert.match(store.get('bili-audio-play-queue') || '', /q1/)
})

test('summarizeBackupPayload 统计各项数量与导出时间', () => {
  const summary = backup.summarizeBackupPayload({
    exportedAt: '2026-01-01T00:00:00.000Z',
    data: { playHistory: [{}, {}], playlists: [{}], favorites: [], downloads: [{}, {}, {}] },
    preferences: { 'bili-audio-play-queue': [{}, {}] },
  })
  assert.deepEqual(summary, {
    playHistory: 2,
    playlists: 1,
    favorites: 0,
    downloads: 3,
    searchHistory: 0,
    playQueue: 2,
    exportedAt: '2026-01-01T00:00:00.000Z',
  })
})

test('searchHistory 导出/恢复与合并去重', async () => {
  store.clear()
  await new Promise((resolve) => setTimeout(resolve, 260))
  store.set('search-history::guest', JSON.stringify(['周杰伦', '晴天']))

  const payload = backup.buildBackupPayload()
  assert.deepEqual(payload.data.searchHistory, ['周杰伦', '晴天'])
  assert.equal(backup.summarizeBackupPayload(payload).searchHistory, 2)

  // merge：本地在前去重，备份新增追加
  store.set('search-history::guest', JSON.stringify(['晴天', '稻香']))
  backup.applyBackupPayload(
    { app: 'omni-tune', schemaVersion: 1, data: { searchHistory: ['周杰伦', '晴天'] } },
    { mode: 'merge' }
  )
  assert.deepEqual(JSON.parse(store.get('search-history::guest')), ['晴天', '稻香', '周杰伦'])

  // replace：完全覆盖并截断至 20 条
  const many = Array.from({ length: 30 }, (_, i) => `kw-${i}`)
  backup.applyBackupPayload(
    { app: 'omni-tune', schemaVersion: 1, data: { searchHistory: many } },
    { mode: 'replace' }
  )
  const replaced = JSON.parse(store.get('search-history::guest'))
  assert.equal(replaced.length, 20)
  assert.equal(replaced[0], 'kw-0')
})

test('applyBackupPayload merge 模式保留本地已有数据并与备份合并', async () => {
  store.clear()
  await new Promise((resolve) => setTimeout(resolve, 260))
  // 先写入本地现有数据
  store.set(
    'bili-audio-favorites::guest',
    JSON.stringify([{ id: 'local1', title: '本地歌', favoriteTime: '2026-01-02T00:00:00.000Z' }])
  )
  const payload = {
    app: 'omni-tune',
    schemaVersion: 1,
    data: {
      favorites: [{ id: 'remote1', title: '备份歌', favoriteTime: '2026-01-01T00:00:00.000Z' }],
    },
  }
  const result = backup.applyBackupPayload(payload, { mode: 'merge' })
  assert.equal(result.ok, true)
  assert.equal(result.mode, 'merge')
  await new Promise((resolve) => setTimeout(resolve, 260))
  const stored = JSON.parse(store.get('bili-audio-favorites::guest') || '[]')
  const ids = stored.map((item) => item.id).sort()
  assert.deepEqual(ids, ['local1', 'remote1'])
})

test('applyBackupPayload replace 模式覆盖本地数据', async () => {
  store.clear()
  await new Promise((resolve) => setTimeout(resolve, 260))
  store.set(
    'bili-audio-favorites::guest',
    JSON.stringify([{ id: 'local1', title: '本地歌', favoriteTime: '2026-01-02T00:00:00.000Z' }])
  )
  const payload = {
    app: 'omni-tune',
    schemaVersion: 1,
    data: { favorites: [{ id: 'remote1', title: '备份歌' }] },
  }
  const result = backup.applyBackupPayload(payload, { mode: 'replace' })
  assert.equal(result.ok, true)
  await new Promise((resolve) => setTimeout(resolve, 260))
  const stored = JSON.parse(store.get('bili-audio-favorites::guest') || '[]')
  assert.deepEqual(
    stored.map((item) => item.id),
    ['remote1']
  )
})
