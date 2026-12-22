const ENTITY_MAP = {
  '&amp;': '&',
  '&lt;': '<',
  '&gt;': '>',
  '&quot;': '"',
  '&#39;': "'",
  '&apos;': "'",
  '&nbsp;': ' ',
}

const stripHtmlTags = (value = '') => String(value).replace(/<[^>]*>/g, ' ')

const decodeHtmlEntities = (value = '') =>
  String(value).replace(
    /&(amp|lt|gt|quot|#39|apos|nbsp);/gi,
    (entity) => ENTITY_MAP[entity.toLowerCase()] || entity
  )

const normalizeText = (value = '', fallback = '') =>
  decodeHtmlEntities(stripHtmlTags(value)).replace(/\s+/g, ' ').trim() ||
  fallback

const cleanTrackTitle = (value = '', fallback = '未知标题') => {
  const normalized = normalizeText(value, fallback)

  return (
    normalized
      .replace(/【[^】]*】/g, '')
      .replace(/\[[^\]]*]/g, '')
      .replace(/\([^)]+\)/g, '')
      .replace(/（[^）]+）/g, '')
      .replace(/feat\..*$/gi, '')
      .replace(/ft\..*$/gi, '')
      .replace(/\s+/g, ' ')
      .trim() || fallback
  )
}

module.exports = {
  normalizeText,
  cleanTrackTitle,
}
