// 基础语法检查：对项目源码（src、server、scripts、public）跑 `node --check`
// 只检查 .js / .cjs / .mjs 文件，.vue 由 vite build 负责
import fs from 'node:fs'
import path from 'node:path'
import { execFileSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)
const ROOT = path.resolve(__dirname, '..')

const IGNORED_DIRS = new Set([
  'node_modules',
  'dist',
  '.git',
  '.vscode',
  'playback-cache',
  'downloads',
  'uploads',
  'temp',
  'user-data',
])
const TARGET_EXTENSIONS = new Set(['.js', '.cjs', '.mjs'])
const SCOPES = ['src', 'server', 'scripts', 'public']

const files = []

const collect = (directory) => {
  if (!fs.existsSync(directory)) return
  const entries = fs.readdirSync(directory, { withFileTypes: true })
  for (const entry of entries) {
    const fullPath = path.join(directory, entry.name)
    if (entry.isDirectory()) {
      if (!IGNORED_DIRS.has(entry.name)) collect(fullPath)
      continue
    }
    if (TARGET_EXTENSIONS.has(path.extname(entry.name))) {
      files.push(fullPath)
    }
  }
}

SCOPES.forEach((scope) => collect(path.join(ROOT, scope)))

let failed = 0
files.forEach((file) => {
  try {
    execFileSync(process.execPath, ['--check', file], { stdio: 'pipe' })
  } catch (error) {
    failed += 1
    const output = `${error.stdout || ''}${error.stderr || ''}`.trim()
    console.error(`✗ ${path.relative(ROOT, file)}`)
    if (output) console.error(output)
  }
})

if (failed > 0) {
  console.error(`语法检查失败：${failed}/${files.length} 个文件`)
  process.exit(1)
}

console.log(`语法检查通过：${files.length} 个文件`)
