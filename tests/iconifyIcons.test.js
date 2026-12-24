// 图标完整性：src 里引用的每个 mdi:xxx 都必须在离线集合 iconifyIcons.js 里（含 alias），
// 否则 @iconify/vue/offline 无法渲染。同时检查动态图标清单。
import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { ROOT } from './helpers.js'

const readFiles = (dir, result = []) => {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name)
    if (entry.isDirectory()) {
      readFiles(full, result)
    } else if (/\.(vue|js)$/.test(entry.name)) {
      result.push(full)
    }
  }
  return result
}

const sourceText = readFiles(path.join(ROOT, 'src'))
  .filter((file) => !file.endsWith('iconifyIcons.js'))
  .map((file) => fs.readFileSync(file, 'utf8'))
  .join('\n')

const iconModule = await import(
  `file://${path.join(ROOT, 'src/utils/iconifyIcons.js').replace(/\\/g, '/')}`
)
const collection = iconModule.default

test('iconifyIcons 集合结构合法', () => {
  assert.equal(collection.prefix, 'mdi')
  assert.equal(typeof collection.icons, 'object')
  assert.ok(Object.keys(collection.icons).length > 50)
  Object.entries(collection.icons).forEach(([name, icon]) => {
    assert.ok(
      icon && typeof icon.body === 'string' && icon.body.length > 0,
      `icon ${name} body 缺失`
    )
  })
  assert.equal(collection.aliases.search.parent, 'magnify')
  assert.ok(collection.icons.magnify, 'alias 指向的 magnify 必须存在')
})

test('src 中静态引用的所有 mdi: 图标都在离线集合中', () => {
  const used = new Set()
  const regex = /mdi:([a-z0-9-]+)/g
  let match
  while ((match = regex.exec(sourceText)) !== null) {
    used.add(match[1])
  }
  assert.ok(used.size > 50, `只检测到 ${used.size} 个图标引用，扫描可能失效`)

  const missing = [...used].filter(
    (name) => !collection.icons[name] && !(collection.aliases && collection.aliases[name])
  )
  assert.deepEqual(missing, [], `离线图标集合缺少：${missing.join(', ')}`)
})

test('全部组件都从 @iconify/vue/offline 导入 Icon（不触发网络请求）', () => {
  const files = readFiles(path.join(ROOT, 'src'))
  const offenders = files.filter((file) => {
    const text = fs.readFileSync(file, 'utf8')
    return /from\s+['"]@iconify\/vue['"]/.test(text)
  })
  assert.deepEqual(
    offenders.map((file) => path.relative(ROOT, file)),
    []
  )
})
