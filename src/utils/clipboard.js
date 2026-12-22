export const copyTextToClipboard = async (text) => {
  const value = String(text || '').trim()
  if (!value) {
    throw new Error('没有可复制的内容')
  }

  const clipboard =
    typeof navigator !== 'undefined' ? navigator.clipboard : null
  const isSecureContext =
    typeof window !== 'undefined' ? window.isSecureContext : false

  if (clipboard?.writeText && isSecureContext) {
    try {
      await clipboard.writeText(value)
      return true
    } catch {
    }
  }

  if (typeof document === 'undefined') {
    throw new Error('当前环境不支持复制')
  }

  const textarea = document.createElement('textarea')
  const activeElement = document.activeElement

  textarea.value = value
  textarea.setAttribute('readonly', '')
  textarea.style.position = 'fixed'
  textarea.style.top = '0'
  textarea.style.left = '-9999px'
  textarea.style.opacity = '0'
  textarea.style.fontSize = '16px'

  document.body.appendChild(textarea)
  textarea.focus()
  textarea.select()
  textarea.setSelectionRange(0, value.length)

  let copied = false
  try {
    copied = document.execCommand('copy')
  } finally {
    document.body.removeChild(textarea)
    if (activeElement && typeof activeElement.focus === 'function') {
      activeElement.focus()
    }
  }

  if (!copied) {
    throw new Error('当前浏览器不允许自动复制，请手动复制')
  }

  return true
}
