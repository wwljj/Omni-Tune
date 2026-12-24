import test from 'node:test'
import assert from 'node:assert/strict'
import { loadSrcModule, createTempDir } from './helpers.js'

const cacheDir = createTempDir()
const share = await loadSrcModule('src/utils/playlistShare.js', cacheDir)

test('buildPlaylistSharePayload 只保留轻量字段并带 app 标识', () => {
  const payload = share.buildPlaylistSharePayload({
    name: ' 我的歌单 ',
    tracks: [
      {
        id: 'bv1',
        title: '歌 1',
        artist: 'A',
        bvid: 'BV1',
        blobUrl: 'blob:xxx',
        lyricsCache: { big: true },
      },
      {},
    ],
  })

  assert.equal(payload.app, 'omni-tune-playlist')
  assert.equal(payload.playlist.name, '我的歌单')
  assert.equal(payload.playlist.tracks.length, 1)
  assert.equal(payload.playlist.tracks[0].blobUrl, undefined)
  assert.equal(payload.playlist.tracks[0].lyricsCache, undefined)
  assert.equal(payload.playlist.tracks[0].bvid, 'BV1')
  assert.ok(payload.exportedAt)
})

test('parsePlaylistShareText 拒绝无效文本并接受合法分享', () => {
  assert.equal(share.parsePlaylistShareText('').ok, false)
  assert.equal(share.parsePlaylistShareText('hello').ok, false)
  assert.equal(share.parsePlaylistShareText('{"app":"other"}').ok, false)
  assert.equal(share.parsePlaylistShareText('{"app":"omni-tune-playlist","playlist":{}}').ok, false)

  const serialized = share.serializePlaylistShare(
    share.buildPlaylistSharePayload({ name: 'P', tracks: [{ id: 'a', title: 'A' }] })
  )
  const parsed = share.parsePlaylistShareText(serialized)
  assert.equal(parsed.ok, true)
  assert.equal(share.summarizePlaylistSharePayload(parsed.payload).trackCount, 1)
})

test('createPlaylistFromSharePayload 处理重名与 id 冲突', () => {
  const existing = [{ id: '1', name: '我的歌单', tracks: [] }]
  const payload = share.buildPlaylistSharePayload({
    name: '我的歌单',
    tracks: [{ id: 'x', title: 'X' }],
  })
  const created = share.createPlaylistFromSharePayload(payload, existing)
  assert.equal(created.name, '我的歌单 (2)')
  assert.notEqual(created.id, '1')
  assert.equal(created.tracks.length, 1)
  assert.equal(created.tracks[0].id, 'x')
})

test('buildPlaylistSharePayload 携带歌单描述与封面', () => {
  const payload = share.buildPlaylistSharePayload({
    name: '跑步歌单',
    description: '适合夜跑的歌',
    cover: 'https://example.com/cover.jpg',
    tracks: [{ id: 'a', title: 'A' }],
  })
  assert.equal(payload.playlist.description, '适合夜跑的歌')
  assert.equal(payload.playlist.cover, 'https://example.com/cover.jpg')
  const summary = share.summarizePlaylistSharePayload(payload)
  assert.equal(summary.description, '适合夜跑的歌')
  assert.equal(summary.cover, 'https://example.com/cover.jpg')
  const created = share.createPlaylistFromSharePayload(payload, [])
  assert.equal(created.description, '适合夜跑的歌')
  assert.equal(created.cover, 'https://example.com/cover.jpg')
})

test('normalizePlaylistCover / normalizePlaylistDescription 校验与截断', () => {
  assert.equal(
    share.normalizePlaylistCover('https://example.com/a.jpg'),
    'https://example.com/a.jpg'
  )
  assert.equal(share.normalizePlaylistCover('http://example.com/a.jpg'), 'http://example.com/a.jpg')
  assert.equal(
    share.normalizePlaylistCover('data:image/png;base64,abc'),
    'data:image/png;base64,abc'
  )
  assert.equal(share.normalizePlaylistCover('javascript:alert(1)'), '')
  assert.equal(share.normalizePlaylistCover('   '), '')
  assert.equal(
    share.normalizePlaylistDescription('  第一行   第二行\n第三行 '),
    '第一行 第二行 第三行'
  )
  assert.equal(share.normalizePlaylistDescription('a'.repeat(400)).length, 300)
})
