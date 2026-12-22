export function cleanTitle(title) {
  if (!title) return ''

  let result = title

  result = result.replace(/<[^>]+>/g, '')

  const bookTitleMatch = result.match(/《([^》]+)》/)
  if (bookTitleMatch && bookTitleMatch[1]) {
    result = bookTitleMatch[1].replace(/<[^>]+>/g, '')
  }

  let underscoreIndex = result.indexOf('_')
  while (underscoreIndex > 0) {
    result = result.slice(0, underscoreIndex).trim()
    underscoreIndex = result.indexOf('_')
  }

  const patterns = [
    /【[^】]*】/g,
    /\[[^\]]*\]/g,
    /\([^\)]*\)/g,
    /（[^）]*）/g,
    /《[^》]*》/g,
    /「[^」]*」/g,
    /『[^』]*』/g,
    /&[^;]+;/g,
    /feat\..*$/gi,
    /ft\..*$/gi,
    /\s*-\s*主题歌/gi,
    /\s*-\s*片尾曲/gi,
    /\s*-\s*片头曲/gi,
    /\s*-\s*主题曲/gi,
    /\s*-\s*插曲/gi,
    /\s*-\s*ED/gi,
    /\s*-\s*OP/gi,
    /\s*-\s*纯音乐/gi,
    /\s*-\s*伴奏/gi,
    /\s*-\s*Instrumental/gi,
  ]

  for (const pattern of patterns) {
    result = result.replace(pattern, '')
  }

  result = result.replace(/[^\u4e00-\u9fa5a-zA-Z0-9\s\-_,\.!?':"]/g, '')
  result = result.trim()

  return result
}
