// 测试辅助：把 src/ 下的相对扩展名导入在 node 里跑通（vite 省略 .js，node ESM 要求显式扩展名）
// 做法：读文件源码，把 `from './x'` 这类无扩展名相对导入补成 `./x.js`，写到临时目录后动态 import
import fs from 'node:fs'
import path from 'node:path'
import { pathToFileURL } from 'node:url'

const ROOT = path.resolve(
  path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')),
  '..'
)

const rewriteSpecifiers = (source) =>
  source.replace(/(from\s+['"])(\.{1,2}\/[^'"]+?)(['"])/g, (match, prefix, spec, suffix) => {
    if (/\.(js|mjs|cjs|json|css|vue)$/.test(spec)) return match
    return `${prefix}${spec}.js${suffix}`
  })

export const loadSrcModule = async (relativePath, cacheDir, copied = new Set()) => {
  const absolute = path.resolve(ROOT, relativePath)
  const target = path.join(cacheDir, relativePath)
  if (!copied.has(relativePath)) {
    copied.add(relativePath)
    fs.mkdirSync(path.dirname(target), { recursive: true })
    const source = fs.readFileSync(absolute, 'utf8')
    const rewritten = rewriteSpecifiers(source)
    fs.writeFileSync(target, rewritten)
    const importMatches = [...rewritten.matchAll(/from\s+['"](\.{1,2}\/[^'"]+)['"]/g)]
    for (const match of importMatches) {
      const spec = match[1]
      if (spec.endsWith('.js') || spec.endsWith('.json')) {
        const nextRelative = path.normalize(path.join(path.dirname(relativePath), spec))
        if (fs.existsSync(path.resolve(ROOT, nextRelative))) {
          await loadSrcModule(nextRelative, cacheDir, copied)
        }
      }
    }
  }
  return import(pathToFileURL(target).href)
}

// 临时目录放在项目根内，这样改写后的模块能解析到 node_modules（如 opencc-js）
export const createTempDir = () => {
  const dir = fs.mkdtempSync(path.join(ROOT, '.tmp-test-'))
  process.on('exit', () => {
    try {
      fs.rmSync(dir, { recursive: true, force: true })
    } catch {
      // ignore
    }
  })
  return dir
}

export { ROOT }
