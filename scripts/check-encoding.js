import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)
const ROOT = path.resolve(__dirname, '..')
const IGNORED_DIRS = new Set(['node_modules', 'dist', '.git', '.vscode'])
const TARGET_EXTENSIONS = new Set([
  '.js',
  '.vue',
  '.css',
  '.html',
  '.json',
  '.md',
  '.ts',
])

const issues = []

const scanDirectory = (directory) => {
  const entries = fs.readdirSync(directory, { withFileTypes: true })

  for (const entry of entries) {
    const fullPath = path.join(directory, entry.name)

    if (entry.isDirectory()) {
      if (!IGNORED_DIRS.has(entry.name)) {
        scanDirectory(fullPath)
      }
      continue
    }

    if (!TARGET_EXTENSIONS.has(path.extname(entry.name))) {
      continue
    }

    const content = fs.readFileSync(fullPath, 'utf8')

    if (content.includes('\uFFFD')) {
      issues.push(`${path.relative(ROOT, fullPath)} 包含替换字符 \\uFFFD`)
    }
  }
}

scanDirectory(ROOT)

if (issues.length > 0) {
  console.error('发现潜在编码问题:')
  issues.forEach((issue) => console.error(`- ${issue}`))
  process.exit(1)
}

console.log('编码检查通过')
