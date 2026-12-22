import { computed, inject, ref } from 'vue'
import { splitTextByKeyword } from '../utils/track'

export function useSearchHighlight() {
  const searchKeyword = inject('searchKeyword', ref(''))

  const hasSearchKeyword = computed(() => !!searchKeyword.value?.trim())
  const getHighlightedSegments = (text) =>
    splitTextByKeyword(text, searchKeyword.value)

  return {
    searchKeyword,
    hasSearchKeyword,
    getHighlightedSegments,
  }
}
