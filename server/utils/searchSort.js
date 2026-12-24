// 搜索结果的排序规则（后端 /api/search?sort=... 与单页结果共用）
const VALID_SEARCH_SORTS = new Set(['default', 'title', 'artist', 'duration'])

const normalizeSearchSort = (sort) => (VALID_SEARCH_SORTS.has(sort) ? sort : 'default')

const compareText = (a, b) => {
  const left = String(a || '')
  const right = String(b || '')
  try {
    return left.localeCompare(right, 'zh-CN', { numeric: true })
  } catch (error) {
    return left < right ? -1 : left > right ? 1 : 0
  }
}

const sortSearchResults = (results, sort) => {
  const list = Array.isArray(results) ? results.slice() : []
  const normalized = normalizeSearchSort(sort)
  if (normalized === 'title') {
    list.sort((a, b) => compareText(a?.title, b?.title))
  } else if (normalized === 'artist') {
    list.sort((a, b) => compareText(a?.artist, b?.artist))
  } else if (normalized === 'duration') {
    list.sort((a, b) => (Number(a?.duration) || 0) - (Number(b?.duration) || 0))
  }
  return list
}

module.exports = {
  VALID_SEARCH_SORTS,
  normalizeSearchSort,
  sortSearchResults,
}
